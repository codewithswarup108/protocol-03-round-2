from sqlalchemy.orm import Session

from app.models import Assessment, AssessmentStatus, Project, RobotProfile
from app.schemas import AssessmentCreate


def list_assessments_for_project(db: Session, project_id: str) -> list[Assessment]:
    return (
        db.query(Assessment)
        .filter(Assessment.project_id == project_id)
        .order_by(Assessment.created_at.desc(), Assessment.id.desc())
        .all()
    )


def create_pending_assessment(
    db: Session,
    project: Project,
    robot: RobotProfile,
    payload: AssessmentCreate,
) -> Assessment:
    """Create an assessment record strictly in PENDING status (no final evaluation performed in Phase 2)."""
    assessment = Assessment(
        project_id=project.id,
        robot_id=robot.id,
        status=AssessmentStatus.PENDING,
        result_data={
            "note": "Pending evaluation. Final matching engine is scheduled for a subsequent phase.",
            **(payload.result_data or {}),
        },
    )
    db.add(assessment)
    db.commit()
    db.refresh(assessment)
    return assessment
