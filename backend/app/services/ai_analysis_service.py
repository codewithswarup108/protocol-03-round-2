"""Gemini AI-assisted floor-plan feature extraction service.

Uses the official `google-genai` SDK (`from google import genai`) when `GEMINI_API_KEY` is configured.

CRITICAL TRUST RULES:
1. AI estimates are NEVER treated as verified measurements.
2. Every newly extracted feature begins as UNVERIFIED / UNKNOWN.
3. Never invent physical dimensions that are not reasonably supported by the source image.
4. Never infer Wi-Fi availability from an ordinary floor-plan image (`wifi_status="unknown"`).
5. Never claim slope measurements from an image unless explicitly annotated in the source.
6. If Gemini is unavailable, return an honest fallback response allowing manual feature placement.
7. Never expose `GEMINI_API_KEY` to the frontend.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.config import settings
from app.models import FeatureType, Project, VerificationStatus, WifiStatus, Zone
from app.services.floor_plan_service import resolve_floor_plan_file

VALID_FEATURE_TYPES = {ft.value for ft in FeatureType}

EXTRACTION_PROMPT = """
You are an architectural spatial analysis assistant for autonomous robot deployment readiness.
Analyze this floor-plan image and identify visible candidate spatial features:
- doorway
- corridor
- ramp
- obstacle
- wifi_zone (ONLY if explicitly labeled in the image text; NEVER guess Wi-Fi coverage)
- entrance
- intersection
- destination

Return ONLY a JSON object with a single key "features" containing an array of objects:
{
  "features": [
    {
      "feature_type": "doorway | corridor | ramp | obstacle | wifi_zone | entrance | intersection | destination",
      "label": "Short descriptive label (e.g. 'North Ward Doorway')",
      "norm_x": 0.45,
      "norm_y": 0.32,
      "estimated_measurement": null,
      "estimated_slope": null,
      "ai_confidence": 0.65,
      "description": "Brief explanation of what is visually visible in the plan"
    }
  ]
}

STRICT SAFETY & TRUST RULES:
- Use normalized coordinates between 0.0 and 1.0 relative to the image width/height.
- Do NOT invent dimensions. Leave estimated_measurement null unless a dimension label is clearly visible or reasonably supported in cm.
- Do NOT claim slope degrees unless explicitly annotated on the drawing. Leave estimated_slope null otherwise.
- Do NOT infer Wi-Fi availability from ordinary rooms or walls.
- Keep labels concise and unique.
""".strip()


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    text = (raw_text or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    return json.loads(text)


def _clamp01(value: Any, default: float = 0.5) -> float:
    try:
        num = float(value)
    except (TypeError, ValueError):
        return default
    return max(0.0, min(1.0, round(num, 6)))


def _safe_confidence(value: Any) -> float | None:
    if value is None:
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    return max(0.0, min(1.0, round(num, 3)))


def _safe_positive_float(value: Any, max_val: float) -> float | None:
    if value is None:
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    if num <= 0 or num > max_val:
        return None
    return round(num, 2)


def _generate_with_gemini(image_bytes: bytes, mime_type: str) -> str:
    """Invoke the official google-genai SDK. Isolated for clean unit-test mocking."""
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=settings.GEMINI_API_KEY)
    response = client.models.generate_content(
        model=settings.GEMINI_MODEL,
        contents=[
            types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
            EXTRACTION_PROMPT,
        ],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            temperature=0.1,
        ),
    )
    return response.text or ""


def analyze_project_floor_plan(
    db: Session,
    project: Project,
    persist: bool = True,
) -> dict[str, Any]:
    """Run Gemini AI extraction on the project's uploaded floor plan with honest fallbacks."""
    if not project.floor_plan:
        return {
            "status": "fallback",
            "source": "none",
            "fallback": True,
            "model": None,
            "message": (
                "No uploaded floor plan image is attached to this project. "
                "Upload a PNG/JPG floor plan to run Gemini Vision analysis, or place features manually on the canvas."
            ),
            "extracted_count": 0,
            "features": [],
        }

    if not settings.GEMINI_API_KEY:
        return {
            "status": "fallback",
            "source": "fallback",
            "fallback": True,
            "model": None,
            "message": (
                "GEMINI_API_KEY is not configured on the backend server. "
                "Use Add Feature mode on the canvas to place and verify spatial markers manually."
            ),
            "extracted_count": 0,
            "features": [],
        }

    file_path: Path = resolve_floor_plan_file(project.floor_plan)
    if not file_path.exists() or not file_path.is_file():
        return {
            "status": "fallback",
            "source": "fallback",
            "fallback": True,
            "model": None,
            "message": (
                "The stored floor-plan image file could not be read from server storage. "
                "Re-upload the floor plan or add features manually."
            ),
            "extracted_count": 0,
            "features": [],
        }

    try:
        image_bytes = file_path.read_bytes()
        raw_text = _generate_with_gemini(image_bytes, project.floor_plan.mime_type)
        parsed = _extract_json_object(raw_text)
        raw_features = parsed.get("features", [])
        if not isinstance(raw_features, list):
            raw_features = []
    except Exception as exc:
        return {
            "status": "fallback",
            "source": "fallback",
            "fallback": True,
            "model": settings.GEMINI_MODEL,
            "message": (
                f"Gemini AI extraction is temporarily unavailable ({type(exc).__name__}). "
                "You can continue immediately by placing spatial features manually on the canvas."
            ),
            "extracted_count": 0,
            "features": [],
        }

    existing_count = db.query(Zone).filter(Zone.project_id == project.id).count()
    img_w = float(project.floor_plan.image_width or 1000)
    img_h = float(project.floor_plan.image_height or 620)

    created_zones: list[Zone] = []
    for idx, item in enumerate(raw_features[:25], start=1):
        if not isinstance(item, dict):
            continue

        raw_type = str(item.get("feature_type", "doorway")).strip().lower()
        if raw_type not in VALID_FEATURE_TYPES:
            raw_type = "doorway"
        feature_type = FeatureType(raw_type)

        label = str(item.get("label") or f"AI {raw_type.replace('_', ' ').title()} {idx}").strip()[:200]
        norm_x = _clamp01(item.get("norm_x"), 0.5)
        norm_y = _clamp01(item.get("norm_y"), 0.5)
        x_coord = round(norm_x * img_w, 2)
        y_coord = round(norm_y * img_h, 2)
        confidence = _safe_confidence(item.get("ai_confidence"))
        description = str(item.get("description") or "AI-extracted candidate zone requiring human verification.").strip()

        # STRICT TRUST RULES:
        # - Never invent or verify measurements.
        # - Never infer Wi-Fi availability from ordinary floor plans.
        # - Never mark slope as verified.
        est_measurement = None
        est_slope = None
        unit = "cm"

        if feature_type == FeatureType.RAMP:
            unit = "°"
            est_slope = _safe_positive_float(item.get("estimated_slope"), 45.0)
        elif feature_type == FeatureType.WIFI_ZONE:
            unit = "state"
        else:
            est_measurement = _safe_positive_float(item.get("estimated_measurement"), 10000.0)

        code = f"AI{existing_count + idx}"

        zone = Zone(
            project_id=project.id,
            code=code,
            name=label,
            feature_type=feature_type,
            description=description,
            zone_label="AI Candidate · Unverified",
            x_coordinate=x_coord,
            y_coordinate=y_coord,
            norm_x=norm_x,
            norm_y=norm_y,
            estimated_measurement=est_measurement,
            verified_measurement=None,
            measurement_unit=unit,
            estimated_slope=est_slope,
            verified_slope=None,
            wifi_status=WifiStatus.UNKNOWN,
            measurement_verified=False,
            slope_verified=False,
            wifi_verified=False,
            ai_confidence=confidence,
            verification_status=VerificationStatus.UNVERIFIED,
            extra_properties={},
        )
        if persist:
            db.add(zone)
        created_zones.append(zone)

    if persist and created_zones:
        db.commit()
        for z in created_zones:
            db.refresh(z)

    return {
        "status": "ok",
        "source": "gemini",
        "fallback": False,
        "model": settings.GEMINI_MODEL,
        "message": (
            f"Extracted {len(created_zones)} candidate zone(s) using {settings.GEMINI_MODEL}. "
            "All items are marked UNVERIFIED / UNKNOWN and require human verification."
        ),
        "extracted_count": len(created_zones),
        "features": created_zones,
    }
