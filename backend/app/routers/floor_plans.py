from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import CalibrationRead, CalibrationUpdate, FloorPlanRead, ZoneRead
from app.services import ai_analysis_service, floor_plan_service, project_service

router = APIRouter(prefix="/api/projects/{project_id}", tags=["Floor Plans & Calibration"])


@router.post("/upload", response_model=FloorPlanRead, status_code=status.HTTP_201_CREATED)
async def upload_floor_plan(
    project_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )
    return await floor_plan_service.save_project_floor_plan(db, project, file)


@router.get("/floor-plan")
def get_floor_plan_image(project_id: str, db: Session = Depends(get_db)):
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )
    if not project.floor_plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No uploaded floor plan found for project '{project_id}'.",
        )

    # Enforce strict project ownership & sandboxed path resolution
    if project.floor_plan.project_id != project.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden floor plan reference.",
        )

    file_path = floor_plan_service.resolve_floor_plan_file(project.floor_plan)
    if not file_path.exists() or not file_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Stored floor-plan image file is missing from server storage.",
        )

    return FileResponse(
        path=str(file_path),
        media_type=project.floor_plan.mime_type,
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
            "Content-Disposition": f'inline; filename="{project.floor_plan.stored_filename}"',
        },
    )


@router.get("/floor-plan/metadata", response_model=FloorPlanRead)
def get_floor_plan_metadata(project_id: str, db: Session = Depends(get_db)):
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )
    if not project.floor_plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No uploaded floor plan found for project '{project_id}'.",
        )
    return project.floor_plan


@router.delete("/floor-plan", status_code=status.HTTP_204_NO_CONTENT)
def delete_floor_plan(project_id: str, db: Session = Depends(get_db)):
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )
    removed = floor_plan_service.delete_project_floor_plan(db, project)
    if not removed:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No uploaded floor plan found for project '{project_id}'.",
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/calibration", response_model=CalibrationRead)
def get_calibration(project_id: str, db: Session = Depends(get_db)):
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )
    return floor_plan_service.build_calibration_read(project)


@router.put("/calibration", response_model=CalibrationRead)
def save_calibration(
    project_id: str,
    payload: CalibrationUpdate,
    db: Session = Depends(get_db),
):
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )
    return floor_plan_service.save_project_calibration(db, project, payload)


@router.delete("/calibration", response_model=CalibrationRead)
def reset_calibration(project_id: str, db: Session = Depends(get_db)):
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )
    return floor_plan_service.clear_project_calibration(db, project)


@router.post("/analyze")
def analyze_floor_plan(project_id: str, db: Session = Depends(get_db)):
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )
    result = ai_analysis_service.analyze_project_floor_plan(db, project, persist=True)
    result["features"] = [ZoneRead.model_validate(z).model_dump(mode="json") for z in result["features"]]
    return result
