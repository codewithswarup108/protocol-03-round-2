from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import FloorPlanRead, ProjectCreate, ProjectDetailRead, ProjectSummaryRead, ProjectUpdate
from app.services import project_service
from app.services.floor_plan_service import build_calibration_read

router = APIRouter(prefix="/api/projects", tags=["Projects"])


def _to_summary(project, zone_count: int) -> ProjectSummaryRead:
    data = {c.name: getattr(project, c.name) for c in project.__table__.columns}
    data["zone_count"] = zone_count
    data["floor_plan"] = FloorPlanRead.model_validate(project.floor_plan) if project.floor_plan else None
    data["calibration"] = build_calibration_read(project)
    return ProjectSummaryRead(**data)


def _to_detail(project) -> ProjectDetailRead:
    data = {c.name: getattr(project, c.name) for c in project.__table__.columns}
    data["zone_count"] = len(project.zones)
    data["zones"] = project.zones
    data["floor_plan"] = FloorPlanRead.model_validate(project.floor_plan) if project.floor_plan else None
    data["calibration"] = build_calibration_read(project)
    return ProjectDetailRead(**data)


@router.get("", response_model=list[ProjectSummaryRead])
def list_projects(db: Session = Depends(get_db)):
    rows = project_service.list_projects_with_counts(db)
    return [_to_summary(project, count) for project, count in rows]


@router.post("", response_model=ProjectDetailRead, status_code=status.HTTP_201_CREATED)
def create_project(payload: ProjectCreate, db: Session = Depends(get_db)):
    project = project_service.create_project(db, payload)
    refreshed = project_service.get_project(db, project.id, include_zones=True)
    return _to_detail(refreshed)


@router.get("/{project_id}", response_model=ProjectDetailRead)
def get_project(project_id: str, db: Session = Depends(get_db)):
    project = project_service.get_project(db, project_id, include_zones=True)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )
    return _to_detail(project)


@router.patch("/{project_id}", response_model=ProjectDetailRead)
def update_project(project_id: str, payload: ProjectUpdate, db: Session = Depends(get_db)):
    project = project_service.get_project(db, project_id, include_zones=True)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )
    updated = project_service.update_project(db, project, payload)
    refreshed = project_service.get_project(db, updated.id, include_zones=True)
    return _to_detail(refreshed)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: str, db: Session = Depends(get_db)):
    project = project_service.get_project(db, project_id, include_zones=False)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )
    project_service.delete_project(db, project)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
