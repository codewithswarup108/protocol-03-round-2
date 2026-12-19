from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import AssessmentCreate, AssessmentRead
from app.services import assessment_service, project_service, robot_service

router = APIRouter(prefix="/api/projects/{project_id}/assessments", tags=["Assessments"])


@router.get("", response_model=list[AssessmentRead])
def list_project_assessments(project_id: str, db: Session = Depends(get_db)):
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )
    return assessment_service.list_assessments_for_project(db, project_id)


@router.post("", response_model=AssessmentRead, status_code=status.HTTP_201_CREATED)
def create_project_assessment(
    project_id: str,
    payload: AssessmentCreate,
    db: Session = Depends(get_db),
):
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )
    robot = robot_service.get_robot(db, payload.robot_id)
    if not robot:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Robot profile '{payload.robot_id}' not found.",
        )
    return assessment_service.create_pending_assessment(db, project, robot, payload)
