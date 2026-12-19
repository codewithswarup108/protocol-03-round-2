"""Secure floor-plan upload storage and two-point spatial calibration service.

Security guarantees:
- Validates file non-empty, configurable max byte size, canonical extension, and real image bytes via Pillow.
- Explicitly rejects SVG uploads (safe rasterization/sanitization not enabled) with a clear 415 response.
- Stores each file under UPLOAD_DIR/{safe_project_id}/{uuid}{ext} and enforces .resolve().is_relative_to(UPLOAD_DIR).
- Safe replacement: writes new file & commits DB update before removing the previous stored file.
- Never exposes local filesystem paths in API responses.
"""

from __future__ import annotations

import hashlib
import io
import math
import re
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException, UploadFile, status
from PIL import Image, UnidentifiedImageError
from sqlalchemy.orm import Session

from app.config import settings
from app.models import FloorPlan, Project, VerificationStatus
from app.schemas import CalibrationPoint, CalibrationRead, CalibrationUpdate, UNIT_TO_CM

# Prevent oversized decompression bombs
Image.MAX_IMAGE_PIXELS = 40_000_000

SAFE_PROJECT_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
DEFAULT_CANVAS_WIDTH = 1000
DEFAULT_CANVAS_HEIGHT = 620


def _sanitize_project_dir(project_id: str, upload_root: Path | None = None) -> Path:
    root = (upload_root or settings.UPLOAD_DIR).resolve()
    if not SAFE_PROJECT_ID_RE.match(project_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid project identifier for file storage.",
        )
    project_dir = (root / project_id).resolve()
    if not project_dir.is_relative_to(root):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid storage path resolution.",
        )
    return project_dir


def resolve_floor_plan_file(floor_plan: FloorPlan, upload_root: Path | None = None) -> Path:
    """Safely resolve a stored floor-plan file path guaranteed to live inside its project folder."""
    root = (upload_root or settings.UPLOAD_DIR).resolve()
    project_dir = _sanitize_project_dir(floor_plan.project_id, root)
    stored_name = Path(floor_plan.stored_filename).name
    target = (project_dir / stored_name).resolve()
    if not target.is_relative_to(project_dir) or not target.is_relative_to(root):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden file access path.",
        )
    return target


def _safe_original_name(raw_name: str | None) -> str:
    base = Path(raw_name or "floor-plan.png").name
    cleaned = re.sub(r"[^\w.\- ()]", "_", base).strip()
    return (cleaned or "floor-plan.png")[:255]


def _validate_and_inspect_image(data: bytes, original_filename: str) -> tuple[str, str, int, int]:
    """Validate uploaded bytes and return (canonical_ext, canonical_mime, width, height)."""
    if not data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if len(data) > settings.MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds the maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    ext = Path(original_filename).suffix.lower()

    if ext == ".svg" or data.lstrip().startswith((b"<svg", b"<?xml")):
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=(
                "SVG uploads are rejected for security because server-side SVG sanitization is not enabled. "
                "Please export your floor plan as PNG, JPG, or JPEG."
            ),
        )

    if ext not in settings.ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported file format. Accepted formats: PNG, JPG, JPEG.",
        )

    try:
        with Image.open(io.BytesIO(data)) as img:
            img.verify()
        with Image.open(io.BytesIO(data)) as img:
            pil_format = (img.format or "").upper()
            width, height = img.size
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File content is not a valid PNG or JPEG image.",
        )

    if pil_format not in settings.ALLOWED_PIL_FORMATS:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported image encoding. Only valid PNG and JPEG images are accepted.",
        )

    if width <= 0 or height <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image has invalid dimensions.",
        )

    canonical_ext, canonical_mime = settings.ALLOWED_PIL_FORMATS[pil_format]
    return canonical_ext, canonical_mime, int(width), int(height)


def _delete_file_quietly(path: Path | None) -> None:
    if path and path.exists() and path.is_file():
        try:
            path.unlink()
        except OSError:
            pass


def cleanup_project_uploads(project_id: str, upload_root: Path | None = None) -> None:
    """Safely remove a project's dedicated upload folder after DB deletion commits."""
    try:
        project_dir = _sanitize_project_dir(project_id, upload_root)
    except HTTPException:
        return
    if project_dir.exists() and project_dir.is_dir():
        shutil.rmtree(project_dir, ignore_errors=True)


async def save_project_floor_plan(
    db: Session,
    project: Project,
    upload: UploadFile,
    upload_root: Path | None = None,
) -> FloorPlan:
    """Validate, persist, and atomically replace a project's floor-plan image."""
    original_filename = _safe_original_name(upload.filename)

    # Read up to limit + 1 byte so oversized uploads are rejected quickly without unbounded memory usage
    data = await upload.read(settings.MAX_UPLOAD_BYTES + 1)
    canonical_ext, canonical_mime, width, height = _validate_and_inspect_image(data, original_filename)

    digest = hashlib.sha256(data).hexdigest()
    project_dir = _sanitize_project_dir(project.id, upload_root)
    project_dir.mkdir(parents=True, exist_ok=True)

    stored_filename = f"{uuid.uuid4().hex}{canonical_ext}"
    relative_path = f"{project.id}/{stored_filename}"
    new_file_path = (project_dir / stored_filename).resolve()
    if not new_file_path.is_relative_to(project_dir):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid target storage path.",
        )

    existing = db.query(FloorPlan).filter(FloorPlan.project_id == project.id).first()
    old_file_path: Path | None = None
    prev_dims: tuple[int, int] | None = None
    prev_digest = None
    if existing:
        prev_dims = (existing.image_width, existing.image_height)
        prev_digest = existing.sha256
        try:
            old_file_path = resolve_floor_plan_file(existing, upload_root)
        except HTTPException:
            old_file_path = None

    # Step 1: Write new image safely to disk first
    try:
        new_file_path.write_bytes(data)
    except OSError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to store uploaded file: {exc}",
        )

    # Step 2: Update database transactionally (do NOT delete old file until commit succeeds)
    try:
        if existing:
            existing.original_filename = original_filename
            existing.stored_filename = stored_filename
            existing.relative_path = relative_path
            existing.mime_type = canonical_mime
            existing.file_size_bytes = len(data)
            existing.image_width = width
            existing.image_height = height
            existing.sha256 = digest
            existing.updated_at = datetime.now(timezone.utc)
            record = existing
        else:
            record = FloorPlan(
                project_id=project.id,
                original_filename=original_filename,
                stored_filename=stored_filename,
                relative_path=relative_path,
                mime_type=canonical_mime,
                file_size_bytes=len(data),
                image_width=width,
                image_height=height,
                sha256=digest,
            )
            db.add(record)

        # Keep display label synced while storing NO raw OS path
        project.floor_plan_path = original_filename

        # When replacing the floor plan with a new image of different dimensions, reset calibration
        # so stale scale ratios are never misapplied.
        if prev_digest != digest or (prev_dims and prev_dims != (width, height)):
            project.is_calibrated = False
            project.calibration_p1_x = None
            project.calibration_p1_y = None
            project.calibration_p2_x = None
            project.calibration_p2_y = None
            project.calibration_distance_cm = None
            project.calibration_input_value = None
            project.calibration_input_unit = None
            project.calibration_px_per_cm = None
            project.calibration_updated_at = None
            # Keep the feature records, while requiring verification against the new image.
            for zone in project.zones:
                zone.measurement_verified = False
                zone.slope_verified = False
                zone.wifi_verified = False
                zone.verification_status = VerificationStatus.UNVERIFIED

        db.commit()
        db.refresh(record)
    except Exception:
        db.rollback()
        _delete_file_quietly(new_file_path)
        raise

    # Step 3: Commit succeeded — safe to clean up previous file
    if old_file_path and old_file_path != new_file_path:
        _delete_file_quietly(old_file_path)

    return record


def delete_project_floor_plan(
    db: Session,
    project: Project,
    upload_root: Path | None = None,
) -> bool:
    existing = db.query(FloorPlan).filter(FloorPlan.project_id == project.id).first()
    if not existing:
        return False

    try:
        file_path = resolve_floor_plan_file(existing, upload_root)
    except HTTPException:
        file_path = None

    db.delete(existing)
    project.floor_plan_path = None
    db.commit()

    _delete_file_quietly(file_path)
    return True


def build_calibration_read(project: Project) -> CalibrationRead:
    if not project.is_calibrated or not project.calibration_px_per_cm:
        return CalibrationRead(is_calibrated=False, status="UNCALIBRATED")

    cm_per_px = round(1.0 / project.calibration_px_per_cm, 4) if project.calibration_px_per_cm > 0 else None
    return CalibrationRead(
        is_calibrated=True,
        status="CALIBRATED",
        point1=(
            CalibrationPoint(x=project.calibration_p1_x, y=project.calibration_p1_y)
            if project.calibration_p1_x is not None and project.calibration_p1_y is not None
            else None
        ),
        point2=(
            CalibrationPoint(x=project.calibration_p2_x, y=project.calibration_p2_y)
            if project.calibration_p2_x is not None and project.calibration_p2_y is not None
            else None
        ),
        distance_cm=project.calibration_distance_cm,
        input_value=project.calibration_input_value,
        input_unit=project.calibration_input_unit,
        px_per_cm=project.calibration_px_per_cm,
        cm_per_px=cm_per_px,
        updated_at=project.calibration_updated_at,
    )


def save_project_calibration(db: Session, project: Project, payload: CalibrationUpdate) -> CalibrationRead:
    """Compute and store scale ratio from two normalized points and a user-provided distance.

    CRITICAL: Never modifies any zone's measurement_verified / slope_verified / wifi_verified flag.
    """
    distance_cm = round(payload.distance * UNIT_TO_CM[payload.unit], 4)

    ref_w = project.floor_plan.image_width if project.floor_plan else DEFAULT_CANVAS_WIDTH
    ref_h = project.floor_plan.image_height if project.floor_plan else DEFAULT_CANVAS_HEIGHT

    dx_px = (payload.point2.x - payload.point1.x) * ref_w
    dy_px = (payload.point2.y - payload.point1.y) * ref_h
    pixel_distance = math.hypot(dx_px, dy_px)

    if pixel_distance < 2.0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Calibration points are too close together. Select points further apart.",
        )

    px_per_cm = round(pixel_distance / distance_cm, 6)
    cm_per_px = round(distance_cm / pixel_distance, 3)

    project.is_calibrated = True
    project.calibration_p1_x = payload.point1.x
    project.calibration_p1_y = payload.point1.y
    project.calibration_p2_x = payload.point2.x
    project.calibration_p2_y = payload.point2.y
    project.calibration_distance_cm = distance_cm
    project.calibration_input_value = payload.distance
    project.calibration_input_unit = payload.unit
    project.calibration_px_per_cm = px_per_cm
    project.calibration_updated_at = datetime.now(timezone.utc)
    project.scale = f"1 px ≈ {cm_per_px} cm"

    db.commit()
    db.refresh(project)
    return build_calibration_read(project)


def clear_project_calibration(db: Session, project: Project) -> CalibrationRead:
    project.is_calibrated = False
    project.calibration_p1_x = None
    project.calibration_p1_y = None
    project.calibration_p2_x = None
    project.calibration_p2_y = None
    project.calibration_distance_cm = None
    project.calibration_input_value = None
    project.calibration_input_unit = None
    project.calibration_px_per_cm = None
    project.calibration_updated_at = None
    project.scale = None
    db.commit()
    db.refresh(project)
    return build_calibration_read(project)
