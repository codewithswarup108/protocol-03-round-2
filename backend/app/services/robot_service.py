from sqlalchemy.orm import Session

from app.models import RobotProfile


def list_robots(db: Session) -> list[RobotProfile]:
    return (
        db.query(RobotProfile)
        .order_by(RobotProfile.required_clearance_cm.asc(), RobotProfile.name.asc())
        .all()
    )


def get_robot(db: Session, robot_id: str) -> RobotProfile | None:
    return db.get(RobotProfile, robot_id)
