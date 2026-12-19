import enum
import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def generate_uuid() -> str:
    return str(uuid.uuid4())


class FeatureType(str, enum.Enum):
    DOORWAY = "doorway"
    CORRIDOR = "corridor"
    RAMP = "ramp"
    OBSTACLE = "obstacle"
    WIFI_ZONE = "wifi_zone"
    ENTRANCE = "entrance"
    INTERSECTION = "intersection"
    DESTINATION = "destination"


class WifiStatus(str, enum.Enum):
    AVAILABLE = "available"
    MISSING = "missing"
    UNKNOWN = "unknown"


class VerificationStatus(str, enum.Enum):
    UNVERIFIED = "unverified"
    PARTIAL = "partial"
    VERIFIED = "verified"


class AssessmentStatus(str, enum.Enum):
    PENDING = "pending"
    COMPLETED = "completed"
    FAILED = "failed"


class Project(Base):
    __tablename__ = "projects"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    name = Column(String(200), nullable=False, index=True)
    subtitle = Column(String(200), nullable=True)
    facility_type = Column(String(120), nullable=False, index=True)
    description = Column(Text, nullable=False, default="")
    location = Column(String(255), nullable=True)
    floor_label = Column(String(160), nullable=True)
    area_sqm = Column(Float, nullable=True)
    ceiling_height_cm = Column(Float, nullable=True)
    assessment_code = Column(String(64), nullable=True, index=True)
    owner = Column(String(160), nullable=True)
    scale = Column(String(64), nullable=True)
    blueprint_template = Column(String(64), nullable=False, default="hospital-wing-b")
    floor_plan_path = Column(String(512), nullable=True)
    navigation_graph = Column(JSON, nullable=True)

    # Phase 3: User-provided two-point spatial scale calibration (normalized 0..1 coordinates)
    is_calibrated = Column(Boolean, nullable=False, default=False)
    calibration_p1_x = Column(Float, nullable=True)
    calibration_p1_y = Column(Float, nullable=True)
    calibration_p2_x = Column(Float, nullable=True)
    calibration_p2_y = Column(Float, nullable=True)
    calibration_distance_cm = Column(Float, nullable=True)
    calibration_input_value = Column(Float, nullable=True)
    calibration_input_unit = Column(String(16), nullable=True)
    calibration_px_per_cm = Column(Float, nullable=True)
    calibration_updated_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    floor_plan = relationship(
        "FloorPlan",
        back_populates="project",
        uselist=False,
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    zones = relationship(
        "Zone",
        back_populates="project",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="Zone.created_at.asc()",
    )
    assessments = relationship(
        "Assessment",
        back_populates="project",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="Assessment.created_at.desc()",
    )


class Zone(Base):
    __tablename__ = "zones"
    __table_args__ = (
        Index("ix_zones_project_feature_type", "project_id", "feature_type"),
        Index("ix_zones_project_code", "project_id", "code"),
    )

    id = Column(String(64), primary_key=True, default=generate_uuid)
    project_id = Column(
        String(64),
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    code = Column(String(32), nullable=True)
    name = Column(String(200), nullable=False)
    feature_type = Column(Enum(FeatureType, values_callable=lambda e: [m.value for m in e]), nullable=False)
    description = Column(Text, nullable=True)
    zone_label = Column(String(200), nullable=True)

    x_coordinate = Column(Float, nullable=False, default=0.0)
    y_coordinate = Column(Float, nullable=False, default=0.0)
    # Normalized image/sheet coordinates (0..1) independent of viewport size
    norm_x = Column(Float, nullable=True)
    norm_y = Column(Float, nullable=True)
    width = Column(Float, nullable=True)
    height = Column(Float, nullable=True)

    # Clear width / opening measurements in centimetres (None = missing/unknown, never coerced to 0)
    estimated_measurement = Column(Float, nullable=True)
    verified_measurement = Column(Float, nullable=True)
    measurement_unit = Column(String(16), nullable=True, default="cm")

    # Slope incline measurements in degrees
    estimated_slope = Column(Float, nullable=True)
    verified_slope = Column(Float, nullable=True)

    # Categorical Wi-Fi status
    wifi_status = Column(
        Enum(WifiStatus, values_callable=lambda e: [m.value for m in e]),
        nullable=False,
        default=WifiStatus.UNKNOWN,
    )

    # Independent per-property verification flags
    measurement_verified = Column(Boolean, nullable=False, default=False)
    slope_verified = Column(Boolean, nullable=False, default=False)
    wifi_verified = Column(Boolean, nullable=False, default=False)

    ai_confidence = Column(Float, nullable=True)
    verification_status = Column(
        Enum(VerificationStatus, values_callable=lambda e: [m.value for m in e]),
        nullable=False,
        default=VerificationStatus.UNVERIFIED,
        index=True,
    )

    # Secondary informational properties (e.g., frame height, threshold lip, RSSI estimate)
    extra_properties = Column(JSON, nullable=True, default=dict)

    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    project = relationship("Project", back_populates="zones")


class FloorPlan(Base):
    """Persistent uploaded floor-plan image metadata, strictly scoped to a single Project."""

    __tablename__ = "floor_plans"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    project_id = Column(
        String(64),
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    original_filename = Column(String(255), nullable=False)
    stored_filename = Column(String(255), nullable=False, unique=True)
    relative_path = Column(String(512), nullable=False)
    mime_type = Column(String(64), nullable=False)
    file_size_bytes = Column(Integer, nullable=False)
    image_width = Column(Integer, nullable=False)
    image_height = Column(Integer, nullable=False)
    sha256 = Column(String(64), nullable=False)
    uploaded_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    project = relationship("Project", back_populates="floor_plan")


class RobotProfile(Base):
    __tablename__ = "robot_profiles"

    id = Column(String(64), primary_key=True, default=generate_uuid)
    name = Column(String(160), nullable=False, unique=True, index=True)
    vendor = Column(String(160), nullable=True)
    category = Column(String(120), nullable=True)
    description = Column(Text, nullable=False, default="")

    # Required operating clearance kept strictly distinct from physical width
    required_clearance_cm = Column(Float, nullable=False)
    physical_width_cm = Column(Float, nullable=True)
    maximum_slope_degrees = Column(Float, nullable=False)
    wifi_required = Column(Boolean, nullable=False, default=True)

    footprint = Column(String(64), nullable=True)
    payload = Column(String(120), nullable=True)
    speed = Column(String(64), nullable=True)
    turn_radius_cm = Column(Float, nullable=True)
    accent = Column(String(32), nullable=True, default="#2563EB")
    use_cases = Column(JSON, nullable=True, default=list)

    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    assessments = relationship(
        "Assessment",
        back_populates="robot",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class Assessment(Base):
    __tablename__ = "assessments"
    __table_args__ = (
        Index("ix_assessments_project_robot", "project_id", "robot_id"),
    )

    id = Column(String(64), primary_key=True, default=generate_uuid)
    project_id = Column(
        String(64),
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    robot_id = Column(
        String(64),
        ForeignKey("robot_profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status = Column(
        Enum(AssessmentStatus, values_callable=lambda e: [m.value for m in e]),
        nullable=False,
        default=AssessmentStatus.PENDING,
        index=True,
    )
    result_data = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    project = relationship("Project", back_populates="assessments")
    robot = relationship("RobotProfile", back_populates="assessments")
