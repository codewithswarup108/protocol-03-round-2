from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models import AssessmentStatus, FeatureType, VerificationStatus, WifiStatus

CalibrationUnit = Literal["cm", "m", "ft", "in"]

UNIT_TO_CM: dict[str, float] = {
    "cm": 1.0,
    "m": 100.0,
    "ft": 30.48,
    "in": 2.54,
}


def _reject_blank(value: str, field_name: str) -> str:
    trimmed = value.strip()
    if not trimmed:
        raise ValueError(f"{field_name} cannot be empty.")
    return trimmed


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------

class HealthResponse(BaseModel):
    status: str
    app_name: str
    version: str
    database: str
    database_connected: bool


# ---------------------------------------------------------------------------
# Floor Plan Metadata
# ---------------------------------------------------------------------------

class FloorPlanRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    project_id: str
    original_filename: str
    stored_filename: str
    mime_type: str
    file_size_bytes: int
    image_width: int
    image_height: int
    sha256: str
    uploaded_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# Spatial Scale Calibration
# ---------------------------------------------------------------------------

class CalibrationPoint(BaseModel):
    x: float = Field(ge=0.0, le=1.0)
    y: float = Field(ge=0.0, le=1.0)


class CalibrationUpdate(BaseModel):
    point1: CalibrationPoint
    point2: CalibrationPoint
    distance: float = Field(gt=0.0, le=100000.0)
    unit: CalibrationUnit = "m"

    @model_validator(mode="after")
    def validate_distinct_points(self):
        dx = self.point2.x - self.point1.x
        dy = self.point2.y - self.point1.y
        if (dx * dx + dy * dy) < 1e-6:
            raise ValueError("Calibration points must be distinct and sufficiently far apart.")
        return self


class CalibrationRead(BaseModel):
    is_calibrated: bool = False
    status: Literal["CALIBRATED", "UNCALIBRATED"] = "UNCALIBRATED"
    point1: CalibrationPoint | None = None
    point2: CalibrationPoint | None = None
    distance_cm: float | None = None
    input_value: float | None = None
    input_unit: CalibrationUnit | None = None
    px_per_cm: float | None = None
    cm_per_px: float | None = None
    updated_at: datetime | None = None
    notice: str = (
        "Calibration is a user-provided reference only; it never automatically marks any spatial feature as human verified."
    )


# ---------------------------------------------------------------------------
# Spatial Features / Zones
# ---------------------------------------------------------------------------

class ZoneBase(BaseModel):
    code: str | None = Field(default=None, max_length=32)
    name: str = Field(min_length=1, max_length=200)
    feature_type: FeatureType
    description: str | None = None
    zone_label: str | None = Field(default=None, max_length=200)

    x_coordinate: float = Field(ge=-10000, le=100000)
    y_coordinate: float = Field(ge=-10000, le=100000)
    norm_x: float | None = Field(default=None, ge=0.0, le=1.0)
    norm_y: float | None = Field(default=None, ge=0.0, le=1.0)
    width: float | None = Field(default=None, gt=0)
    height: float | None = Field(default=None, gt=0)

    # Clear opening / width measurements in centimetres
    estimated_measurement: float | None = Field(default=None, gt=0, le=10000)
    verified_measurement: float | None = Field(default=None, gt=0, le=10000)
    measurement_unit: str | None = Field(default="cm", max_length=16)

    # Ramp/slope angle in degrees (physically meaningful range 0° to 45°)
    estimated_slope: float | None = Field(default=None, ge=0, le=45)
    verified_slope: float | None = Field(default=None, ge=0, le=45)

    wifi_status: WifiStatus = WifiStatus.UNKNOWN

    measurement_verified: bool = False
    slope_verified: bool = False
    wifi_verified: bool = False

    ai_confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    extra_properties: dict[str, Any] = Field(default_factory=dict)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        return _reject_blank(v, "Zone name")


class ZoneCreate(ZoneBase):
    pass


class ZoneUpdate(BaseModel):
    code: str | None = Field(default=None, max_length=32)
    name: str | None = Field(default=None, min_length=1, max_length=200)
    feature_type: FeatureType | None = None
    description: str | None = None
    zone_label: str | None = Field(default=None, max_length=200)

    x_coordinate: float | None = Field(default=None, ge=-10000, le=100000)
    y_coordinate: float | None = Field(default=None, ge=-10000, le=100000)
    norm_x: float | None = Field(default=None, ge=0.0, le=1.0)
    norm_y: float | None = Field(default=None, ge=0.0, le=1.0)
    width: float | None = Field(default=None, gt=0)
    height: float | None = Field(default=None, gt=0)

    estimated_measurement: float | None = Field(default=None, gt=0, le=10000)
    verified_measurement: float | None = Field(default=None, gt=0, le=10000)
    measurement_unit: str | None = Field(default=None, max_length=16)

    estimated_slope: float | None = Field(default=None, ge=0, le=45)
    verified_slope: float | None = Field(default=None, ge=0, le=45)

    wifi_status: WifiStatus | None = None

    measurement_verified: bool | None = None
    slope_verified: bool | None = None
    wifi_verified: bool | None = None

    ai_confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    extra_properties: dict[str, Any] | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return _reject_blank(v, "Zone name")

    @model_validator(mode="after")
    def validate_verification_units(self):
        if self.measurement_unit is not None and not self.measurement_unit.strip():
            raise ValueError("measurement_unit cannot be empty.")
        return self


class ZoneRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    project_id: str
    code: str | None
    name: str
    feature_type: FeatureType
    description: str | None
    zone_label: str | None
    x_coordinate: float
    y_coordinate: float
    norm_x: float | None
    norm_y: float | None
    width: float | None
    height: float | None
    estimated_measurement: float | None
    verified_measurement: float | None
    measurement_unit: str | None
    estimated_slope: float | None
    verified_slope: float | None
    wifi_status: WifiStatus
    measurement_verified: bool
    slope_verified: bool
    wifi_verified: bool
    ai_confidence: float | None
    verification_status: VerificationStatus
    extra_properties: dict[str, Any] | None
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# Projects
# ---------------------------------------------------------------------------

class ProjectBase(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    subtitle: str | None = Field(default=None, max_length=200)
    facility_type: str = Field(min_length=1, max_length=120)
    description: str = Field(default="")
    location: str | None = Field(default=None, max_length=255)
    floor_label: str | None = Field(default=None, max_length=160)
    area_sqm: float | None = Field(default=None, gt=0)
    ceiling_height_cm: float | None = Field(default=None, gt=0)
    assessment_code: str | None = Field(default=None, max_length=64)
    owner: str | None = Field(default=None, max_length=160)
    scale: str | None = Field(default=None, max_length=64)
    blueprint_template: str = Field(default="hospital-wing-b", max_length=64)
    floor_plan_path: str | None = Field(default=None, max_length=512)

    @field_validator("name")
    @classmethod
    def validate_project_name(cls, v: str) -> str:
        return _reject_blank(v, "Project name")

    @field_validator("facility_type")
    @classmethod
    def validate_facility_type(cls, v: str) -> str:
        return _reject_blank(v, "Facility type")


class ProjectCreate(ProjectBase):
    pass


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    subtitle: str | None = Field(default=None, max_length=200)
    facility_type: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = None
    location: str | None = Field(default=None, max_length=255)
    floor_label: str | None = Field(default=None, max_length=160)
    area_sqm: float | None = Field(default=None, gt=0)
    ceiling_height_cm: float | None = Field(default=None, gt=0)
    assessment_code: str | None = Field(default=None, max_length=64)
    owner: str | None = Field(default=None, max_length=160)
    scale: str | None = Field(default=None, max_length=64)
    blueprint_template: str | None = Field(default=None, max_length=64)
    floor_plan_path: str | None = Field(default=None, max_length=512)

    @field_validator("name")
    @classmethod
    def validate_project_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return _reject_blank(v, "Project name")

    @field_validator("facility_type")
    @classmethod
    def validate_facility_type(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return _reject_blank(v, "Facility type")


class ProjectSummaryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    subtitle: str | None
    facility_type: str
    description: str
    location: str | None
    floor_label: str | None
    area_sqm: float | None
    ceiling_height_cm: float | None
    assessment_code: str | None
    owner: str | None
    scale: str | None
    blueprint_template: str
    floor_plan_path: str | None
    floor_plan: FloorPlanRead | None = None
    calibration: CalibrationRead = Field(default_factory=CalibrationRead)
    zone_count: int = 0
    created_at: datetime
    updated_at: datetime


class ProjectDetailRead(ProjectSummaryRead):
    zones: list[ZoneRead] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Robots
# ---------------------------------------------------------------------------

class RobotProfileRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    vendor: str | None
    category: str | None
    description: str
    required_clearance_cm: float = Field(gt=0)
    physical_width_cm: float | None = Field(default=None, gt=0)
    maximum_slope_degrees: float = Field(ge=0, le=45)
    wifi_required: bool
    footprint: str | None
    payload: str | None
    speed: str | None
    turn_radius_cm: float | None
    accent: str | None
    use_cases: list[str] | None
    created_at: datetime


# ---------------------------------------------------------------------------
# Assessments (storage model only — matching rules belong to a later phase)
# ---------------------------------------------------------------------------

class AssessmentCreate(BaseModel):
    robot_id: str = Field(min_length=1, max_length=64)
    result_data: dict[str, Any] = Field(default_factory=dict)

    @field_validator("robot_id")
    @classmethod
    def validate_robot_id(cls, v: str) -> str:
        return _reject_blank(v, "robot_id")


class AssessmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    project_id: str
    robot_id: str
    status: AssessmentStatus
    result_data: dict[str, Any]
    created_at: datetime
