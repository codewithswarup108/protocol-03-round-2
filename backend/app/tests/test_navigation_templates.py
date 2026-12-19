from types import SimpleNamespace

from app.routers.assessments import navigation_template
from app.services import simulation_planner, warehouse_navigation
from app.models import RobotProfile, Zone
from app.seed import DEMO_PROJECTS, DEMO_ROBOTS


def test_template_resolution_for_all_projects():
    assert navigation_template(SimpleNamespace(id='hotel', blueprint_template='warehouse-zone-a')) == 'warehouse-zone-a'
    assert navigation_template(SimpleNamespace(id='warehouse-zone-a', blueprint_template='legacy')) == 'warehouse-zone-a'
    assert navigation_template(SimpleNamespace(id='custom', blueprint_template='legacy')) == 'hospital-wing-b'


def test_every_robot_can_open_both_templates_without_assuming_measurements():
    for robot_data in DEMO_ROBOTS:
        robot = RobotProfile(**robot_data)
        hospital = simulation_planner.build_plan([], robot)
        _, warehouse = warehouse_navigation.snapshot(SimpleNamespace(id='custom'), [], robot)
        assert not hospital['arrived']
        assert not warehouse['arrived']
