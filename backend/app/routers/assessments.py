from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from typing import Literal
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Assessment, AssessmentStatus, RobotProfile
from app.schemas import AssessmentCreate, AssessmentRead
from app.services import assessment_service, decision_engine, project_service, robot_service, zone_service, simulation_planner, uploaded_navigation, navigation_scene, warehouse_navigation

router = APIRouter(prefix="/api/projects/{project_id}", tags=["Assessments & Evaluation"])


class EvaluateRequest(BaseModel):
    robot_ids: list[str] = Field(min_length=1)


class SimulationRequest(BaseModel):
    robot_id: str
    wifi_scenario: Literal['project', 'available', 'unknown'] = 'project'
    start_id: str | None = None
    goal_id: str | None = None


def navigation_template(project):
    """Match the blueprint geometry used by the workspace for every project."""
    templates = ('hospital-wing-b', 'warehouse-zone-a')
    if project.blueprint_template in templates:
        return project.blueprint_template
    if project.id in templates:
        return project.id
    # The workspace displays the hospital blueprint when no template is recognized.
    # Missing or mismatched project measurements remain UNKNOWN in the planner.
    return 'hospital-wing-b'


@router.post('/simulation/scene')
def get_navigation_scene(project_id: str, payload: SimulationRequest, db: Session = Depends(get_db)):
    project = project_service.get_project(db, project_id)
    robot = robot_service.get_robot(db, payload.robot_id)
    if not project or not robot:
        raise HTTPException(404, 'Project or robot not found.')
    zones = zone_service.list_zones_for_project(db, project_id)
    if project.floor_plan:
        return navigation_scene.uploaded_scene(project, zones, robot)
    if navigation_template(project) == 'warehouse-zone-a':
        return warehouse_navigation.snapshot(project, zones, robot, payload.wifi_scenario)[0]
    return navigation_scene.demo_scene(zones, robot, payload.wifi_scenario)


@router.get('/navigation-graph')
def get_navigation_graph(project_id: str, db: Session = Depends(get_db)):
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(404, 'Project not found.')
    return project.navigation_graph or uploaded_navigation.NavigationGraph().model_dump()


@router.put('/navigation-graph')
def save_navigation_graph(project_id: str, graph: uploaded_navigation.NavigationGraph, db: Session = Depends(get_db)):
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(404, 'Project not found.')
    if not project.floor_plan:
        raise HTTPException(422, 'Upload a floor plan first.')
    uploaded_navigation.validate_zone_links(graph, zone_service.list_zones_for_project(db, project_id))
    graph.floor_plan_sha256 = project.floor_plan.sha256
    project.navigation_graph = graph.model_dump()
    db.commit()
    return project.navigation_graph


@router.post('/simulation/plan')
def plan_simulation(project_id: str, payload: SimulationRequest, db: Session = Depends(get_db)):
    """Plan the connected demo schematic without changing project measurements."""
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(status_code=404, detail='Project not found.')
    if project.floor_plan:
        robot = robot_service.get_robot(db, payload.robot_id)
        if not robot:
            raise HTTPException(404, 'Robot profile not found.')
        zones = zone_service.list_zones_for_project(db, project_id)
        return uploaded_navigation.plan_uploaded(project, zones, robot, payload.start_id, payload.goal_id)
    robot = robot_service.get_robot(db, payload.robot_id)
    if not robot:
        raise HTTPException(status_code=404, detail='Robot profile not found.')
    zones = zone_service.list_zones_for_project(db, project_id)
    if navigation_template(project) == 'warehouse-zone-a':
        return warehouse_navigation.snapshot(project, zones, robot, payload.wifi_scenario)[1]
    return simulation_planner.build_plan(zones, robot, payload.wifi_scenario)


@router.get("/assessments", response_model=list[AssessmentRead])
def list_project_assessments(project_id: str, db: Session = Depends(get_db)):
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )
    return assessment_service.list_assessments_for_project(db, project_id)


@router.post("/assessments", response_model=AssessmentRead, status_code=status.HTTP_201_CREATED)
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


@router.post("/evaluate")
def evaluate_project(
    project_id: str,
    payload: EvaluateRequest,
    db: Session = Depends(get_db),
):
    """Run the authoritative backend robot compatibility & BFS route intelligence engine.

    Persists completed Assessment records in SQLite so reports are always backed by saved evaluations.
    """
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )

    robots: list[RobotProfile] = []
    for rid in payload.robot_ids:
        r = robot_service.get_robot(db, rid)
        if not r:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Robot profile '{rid}' not found.",
            )
        if all(existing.id != r.id for existing in robots):
            robots.append(r)

    zones = zone_service.list_zones_for_project(db, project_id)
    result = decision_engine.evaluate_project_for_robots(project, zones, robots)

    saved_ids: list[str] = []
    for robot in robots:
        record = Assessment(
            project_id=project.id,
            robot_id=robot.id,
            status=AssessmentStatus.COMPLETED,
            result_data={
                "source": "backend_decision_engine",
                "overall_readiness": result["overall_readiness"],
                "robot_summary": result["by_robot"][robot.id],
                "report_snapshot": result,
            },
        )
        db.add(record)
        db.flush()
        saved_ids.append(record.id)

    db.commit()
    result["assessment_ids"] = saved_ids
    return result


@router.get("/report")
def get_latest_project_report(project_id: str, db: Session = Depends(get_db)):
    """Return the latest saved backend assessment report for this project."""
    project = project_service.get_project(db, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )

    latest = (
        db.query(Assessment)
        .filter(
            Assessment.project_id == project_id,
            Assessment.status == AssessmentStatus.COMPLETED,
        )
        .order_by(Assessment.created_at.desc(), Assessment.id.desc())
        .first()
    )
    if not latest or not latest.result_data or "report_snapshot" not in latest.result_data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No completed backend assessment report found. Run compatibility evaluation first.",
        )

    snapshot = dict(latest.result_data["report_snapshot"])
    snapshot["assessment_id"] = latest.id
    snapshot["saved_at"] = latest.created_at.isoformat()
    return snapshot
