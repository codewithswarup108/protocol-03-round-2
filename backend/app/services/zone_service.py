from sqlalchemy.orm import Session

from app.models import FeatureType, Project, VerificationStatus, Zone
from app.schemas import ZoneCreate, ZoneUpdate

DEFAULT_CANVAS_WIDTH = 1000.0
DEFAULT_CANVAS_HEIGHT = 620.0


def _clamp01(value: float) -> float:
    return max(0.0, min(1.0, round(float(value), 6)))


def _sync_coordinates(zone: Zone, project: Project | None = None) -> None:
    """Keep normalized (0..1) coordinates and canvas coordinates synchronized."""
    ref_w = float(project.floor_plan.image_width) if project and project.floor_plan else DEFAULT_CANVAS_WIDTH
    ref_h = float(project.floor_plan.image_height) if project and project.floor_plan else DEFAULT_CANVAS_HEIGHT

    if zone.norm_x is None:
        zone.norm_x = _clamp01(zone.x_coordinate / ref_w)
    else:
        zone.norm_x = _clamp01(zone.norm_x)

    if zone.norm_y is None:
        zone.norm_y = _clamp01(zone.y_coordinate / ref_h)
    else:
        zone.norm_y = _clamp01(zone.norm_y)


def compute_verification_status(zone: Zone) -> VerificationStatus:
    """Derive explicit verification status strictly from independent property flags.

    Never treats missing verification or unverified properties as verified.
    """
    relevant_flags: list[bool] = []

    if zone.feature_type == FeatureType.RAMP:
        relevant_flags.append(bool(zone.slope_verified))
    elif zone.feature_type == FeatureType.WIFI_ZONE:
        relevant_flags.append(bool(zone.wifi_verified))
    else:
        relevant_flags.append(bool(zone.measurement_verified))

    if zone.feature_type != FeatureType.RAMP and (
        zone.estimated_slope is not None or zone.verified_slope is not None
    ):
        relevant_flags.append(bool(zone.slope_verified))
    if zone.feature_type != FeatureType.WIFI_ZONE and zone.wifi_verified:
        relevant_flags.append(True)

    if all(relevant_flags):
        return VerificationStatus.VERIFIED
    if any(relevant_flags):
        return VerificationStatus.PARTIAL
    return VerificationStatus.UNVERIFIED


def list_zones_for_project(db: Session, project_id: str) -> list[Zone]:
    return (
        db.query(Zone)
        .filter(Zone.project_id == project_id)
        .order_by(Zone.created_at.asc(), Zone.id.asc())
        .all()
    )


def get_zone(db: Session, zone_id: str) -> Zone | None:
    return db.get(Zone, zone_id)


def create_zone(db: Session, project: Project, payload: ZoneCreate) -> Zone:
    data = payload.model_dump()
    if data.get("measurement_unit") is None:
        if payload.feature_type == FeatureType.RAMP:
            data["measurement_unit"] = "°"
        elif payload.feature_type == FeatureType.WIFI_ZONE:
            data["measurement_unit"] = "state"
        else:
            data["measurement_unit"] = "cm"

    zone = Zone(project_id=project.id, **data)
    _sync_coordinates(zone, project)
    zone.verification_status = compute_verification_status(zone)
    db.add(zone)
    db.commit()
    db.refresh(zone)
    return zone


def update_zone(db: Session, zone: Zone, payload: ZoneUpdate) -> Zone:
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(zone, field, value)

    # Recompute normalized coordinates if legacy x/y changed without explicit norm_x/norm_y
    ref_w = float(zone.project.floor_plan.image_width) if zone.project and zone.project.floor_plan else DEFAULT_CANVAS_WIDTH
    ref_h = float(zone.project.floor_plan.image_height) if zone.project and zone.project.floor_plan else DEFAULT_CANVAS_HEIGHT
    if "norm_x" in updates and updates["norm_x"] is not None:
        zone.norm_x = _clamp01(updates["norm_x"])
    elif "x_coordinate" in updates and updates["x_coordinate"] is not None:
        zone.norm_x = _clamp01(updates["x_coordinate"] / ref_w)

    if "norm_y" in updates and updates["norm_y"] is not None:
        zone.norm_y = _clamp01(updates["norm_y"])
    elif "y_coordinate" in updates and updates["y_coordinate"] is not None:
        zone.norm_y = _clamp01(updates["y_coordinate"] / ref_h)

    zone.verification_status = compute_verification_status(zone)
    db.commit()
    db.refresh(zone)
    return zone


def delete_zone(db: Session, zone: Zone) -> None:
    db.delete(zone)
    db.commit()
