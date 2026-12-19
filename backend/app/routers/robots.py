from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import RobotProfileRead
from app.services import robot_service

router = APIRouter(prefix="/api/robots", tags=["Robot Profiles"])


@router.get("", response_model=list[RobotProfileRead])
def list_robots(db: Session = Depends(get_db)):
    return robot_service.list_robots(db)


@router.get("/{robot_id}", response_model=RobotProfileRead)
def get_robot(robot_id: str, db: Session = Depends(get_db)):
    robot = robot_service.get_robot(db, robot_id)
    if not robot:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Robot profile '{robot_id}' not found.",
        )
    return robot
