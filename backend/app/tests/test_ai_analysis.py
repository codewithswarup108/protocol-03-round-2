import io
import json
from PIL import Image

from app.config import settings
from app.services import ai_analysis_service


def _png_bytes(size=(600, 400)):
    buf = io.BytesIO()
    Image.new("RGB", size, color=(250, 250, 252)).save(buf, format="PNG")
    return buf.getvalue()


def test_analyze_fallback_without_uploaded_floor_plan(client):
    resp = client.post("/api/projects/hospital-wing-b/analyze")
    assert resp.status_code == 200
    body = resp.json()
    assert body["fallback"] is True
    assert body["status"] == "fallback"
    assert body["extracted_count"] == 0
    assert body["features"] == []
    assert "upload" in body["message"].lower()


def test_analyze_fallback_without_gemini_api_key(client, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "UPLOAD_DIR", (tmp_path / "uploads").resolve())
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)

    up = client.post(
        "/api/projects/hospital-wing-b/upload",
        files={"file": ("plan.png", _png_bytes(), "image/png")},
    )
    assert up.status_code == 201

    resp = client.post("/api/projects/hospital-wing-b/analyze")
    assert resp.status_code == 200
    body = resp.json()
    assert body["fallback"] is True
    assert body["extracted_count"] == 0
    assert "GEMINI_API_KEY" in body["message"]


def test_analyze_fallback_on_gemini_exception(client, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "UPLOAD_DIR", (tmp_path / "uploads").resolve())
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-fake-key")

    up = client.post(
        "/api/projects/hospital-wing-b/upload",
        files={"file": ("plan.png", _png_bytes(), "image/png")},
    )
    assert up.status_code == 201

    def _boom(_bytes, _mime):
        raise RuntimeError("API quota exceeded")

    monkeypatch.setattr(ai_analysis_service, "_generate_with_gemini", _boom)

    resp = client.post("/api/projects/hospital-wing-b/analyze")
    assert resp.status_code == 200
    body = resp.json()
    assert body["fallback"] is True
    assert body["extracted_count"] == 0
    assert "manually" in body["message"].lower()


def test_analyze_structured_extraction_enforces_trust_rules(client, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "UPLOAD_DIR", (tmp_path / "uploads").resolve())
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-fake-key")

    up = client.post(
        "/api/projects/hospital-wing-b/upload",
        files={"file": ("plan.png", _png_bytes((1000, 600)), "image/png")},
    )
    assert up.status_code == 201

    fake_payload = {
        "features": [
            {
                "feature_type": "doorway",
                "label": "Candidate Ward Door",
                "norm_x": 0.42,
                "norm_y": 0.35,
                "estimated_measurement": 88,
                "ai_confidence": 0.78,
                "description": "Single-leaf door opening between corridor and room.",
            },
            {
                "feature_type": "wifi_zone",
                "label": "Annotated AP Label",
                "norm_x": 0.85,
                "norm_y": 0.25,
                "ai_confidence": 0.52,
                "description": "Text label appears near ceiling icon.",
            },
            {
                "feature_type": "ramp",
                "label": "Possible Connector Slope",
                "norm_x": 0.65,
                "norm_y": 0.5,
                "estimated_slope": 2.4,
                "ai_confidence": 0.61,
                "description": "Diagonal hatch pattern suggests ramp.",
            },
        ]
    }

    monkeypatch.setattr(
        ai_analysis_service,
        "_generate_with_gemini",
        lambda _b, _m: json.dumps(fake_payload),
    )

    resp = client.post("/api/projects/hospital-wing-b/analyze")
    assert resp.status_code == 200
    body = resp.json()
    assert body["fallback"] is False
    assert body["source"] == "gemini"
    assert body["extracted_count"] == 3

    for feat in body["features"]:
        assert feat["measurement_verified"] is False
        assert feat["slope_verified"] is False
        assert feat["wifi_verified"] is False
        assert feat["wifi_status"] == "unknown"
        assert feat["verification_status"] == "unverified"
        assert 0.0 <= feat["norm_x"] <= 1.0
        assert 0.0 <= feat["norm_y"] <= 1.0

    # Verify unknown project returns 404
    assert client.post("/api/projects/missing-id/analyze").status_code == 404
