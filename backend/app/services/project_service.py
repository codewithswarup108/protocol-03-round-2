from pathlib import Path
from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from app.models import Project, Zone
from app.schemas import ProjectCreate, ProjectUpdate
from app.services.floor_plan_service import cleanup_project_uploads


def list_projects_with_counts(db: Session) -> list[tuple[Project, int]]:
    rows = (
        db.query(Project, func.count(Zone.id).label("zone_count"))
        .options(selectinload(Project.floor_plan))
        .outerjoin(Zone, Zone.project_id == Project.id)
        .group_by(Project.id)
        .order_by(Project.created_at.asc(), Project.id.asc())
        .all()
    )
    return [(project, int(count)) for project, count in rows]


def get_project(db: Session, project_id: str, include_zones: bool = False) -> Project | None:
    query = db.query(Project).options(selectinload(Project.floor_plan)).filter(Project.id == project_id)
    if include_zones:
        query = query.options(selectinload(Project.zones))
    return query.first()


def create_project(db: Session, payload: ProjectCreate) -> Project:
    project = Project(**payload.model_dump())
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


def update_project(db: Session, project: Project, payload: ProjectUpdate) -> Project:
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(project, field, value)
    db.commit()
    db.refresh(project)
    return project


def delete_project(db: Session, project: Project, upload_root: Path | None = None) -> None:
    project_id = project.id
    db.delete(project)
    db.commit()
    # Safe cleanup of stored images only after DB deletion commits
    cleanup_project_uploads(project_id, upload_root)
