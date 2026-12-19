from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import ZoneCreate, ZoneRead, ZoneUpdate
from app.services import project_service, zone_service

router = APIRouter(tags=["Spatial Features / Zones"])


@router.get("/api/projects/{project_id}/zones", response_model=list[ZoneRead])
def list_project_zones(project_id: str, db: Session = Depends(get_db)):
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )
    return zone_service.list_zones_for_project(db, project_id)


@router.post(
    "/api/projects/{project_id}/zones",
    response_model=ZoneRead,
    status_code=status.HTTP_201_CREATED,
)
def create_project_zone(
    project_id: str,
    payload: ZoneCreate,
    db: Session = Depends(get_db),
):
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )
    return zone_service.create_zone(db, project, payload)


@router.get("/api/zones/{zone_id}", response_model=ZoneRead)
def get_zone(zone_id: str, db: Session = Depends(get_db)):
    zone = zone_service.get_zone(db, zone_id)
    if not zone:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Zone '{zone_id}' not found.",
        )
    return zone


@router.patch("/api/zones/{zone_id}", response_model=ZoneRead)
def update_zone(zone_id: str, payload: ZoneUpdate, db: Session = Depends(get_db)):
    zone = zone_service.get_zone(db, zone_id)
    if not zone:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Zone '{zone_id}' not found.",
        )
    return zone_service.update_zone(db, zone, payload)


@router.delete("/api/zones/{zone_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_zone(zone_id: str, db: Session = Depends(get_db)):
    zone = zone_service.get_zone(db, zone_id)
    if not zone:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Zone '{zone_id}' not found.",
        )
    zone_service.delete_zone(db, zone)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
