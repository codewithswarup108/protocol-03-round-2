from app.models import RobotProfile, Zone
from app.seed import DEMO_PROJECTS, DEMO_ROBOTS
from app.services.simulation_planner import build_plan, evaluate_edge, footprint_radius


def sample(robot_id='cargomax-amr'):
    zones = [Zone(**data) for data in DEMO_PROJECTS[0]['zones']]
    robot = RobotProfile(**next(r for r in DEMO_ROBOTS if r['id'] == robot_id))
    return zones, robot


def test_clearance_slope_and_alternate():
    zones, robot = sample()
    plan = build_plan(zones, robot, 'available')
    assert plan['checks']['D2']['status'] == 'BLOCKER'
    assert plan['checks']['D2']['delta'] == -15
    assert plan['checks']['R1']['status'] == 'BLOCKER'
    assert plan['primary']['status'] == 'BLOCKER'
    assert plan['alternate']['status'] == 'PASS'
    assert plan['used_alternate'] and plan['arrived']
    kinds = [a['kind'] for a in plan['actions']]
    assert kinds.index('blocked') < kinds.index('search') < kinds.index('reroute') < kinds.index('arrived')
    stop = next(a['at'] for a in plan['actions'] if a['kind'] == 'blocked')
    assert stop[0] + plan['footprint_radius'] < 550


def test_different_robot_and_unknown_wifi():
    zones, robot = sample('carebot-lite')
    plan = build_plan(zones, robot, 'available')
    assert plan['checks']['D2']['status'] == 'PASS'
    assert plan['primary']['status'] == 'PASS'
    assert plan['arrived'] and not plan['used_alternate']
    zones, robot = sample()
    for scenario in ('project', 'unknown'):
        plan = build_plan(zones, robot, scenario)
        assert plan['alternate']['status'] == 'UNKNOWN'
        assert not plan['arrived']
        assert plan['actions'][-1]['kind'] == 'no_route'


def test_blocked_alternate_and_unverified_corridor():
    zones, robot = sample()
    corridor = next(z for z in zones if z.code == 'C3')
    corridor.verified_measurement = 60
    plan = build_plan(zones, robot, 'available')
    assert plan['alternate']['status'] == 'BLOCKER'
    assert not plan['arrived']
    corridor.measurement_verified = False
    plan = build_plan(zones, robot, 'available')
    assert plan['alternate']['status'] == 'UNKNOWN'
    assert not plan['arrived']


def test_footprint_and_obstacle_collision():
    _, robot = sample()
    radius = footprint_radius(robot)
    assert radius > robot.physical_width_cm / 4
    result = evaluate_edge('J', 'D', [], {}, radius, [(450, 270, 20, 20)])
    assert result['status'] == 'BLOCKER'
    assert 0 < result['stop_t'] < 1
    assert evaluate_edge('J', 'D', [], {}, radius, [(450, 330, 20, 10)])['status'] == 'PASS'
    assert evaluate_edge('J', 'D', [], {}, None)['status'] == 'UNKNOWN'
    robot.footprint = 'unknown'
    assert footprint_radius(robot) is None


def test_offline_robot_and_missing_measurement():
    zones, robot = sample('cleansweep-pro')
    plan = build_plan(zones, robot, 'unknown')
    assert plan['checks']['W1']['status'] == 'N/A'
    assert plan['arrived']
    zones = [z for z in zones if z.code != 'D2']
    plan = build_plan(zones, robot, 'unknown')
    assert plan['primary']['status'] == 'UNKNOWN'
    assert plan['used_alternate']


def test_duplicate_and_wrong_unit_measurements_remain_unknown():
    zones, robot = sample()
    door = next(z for z in zones if z.code == 'D2')
    door.measurement_unit = 'm'
    assert build_plan(zones, robot, 'available')['checks']['D2']['status'] == 'UNKNOWN'
    zones.append(door)
    assert build_plan(zones, robot, 'available')['checks']['D2']['status'] == 'UNKNOWN'


def test_simulation_endpoint_uses_project_data_and_validates_inputs(client):
    url = '/api/projects/hospital-wing-b/simulation/plan'
    response = client.post(url, json={'robot_id': 'cargomax-amr', 'wifi_scenario': 'available'})
    assert response.status_code == 200
    plan = response.json()
    assert plan['arrived'] and plan['used_alternate']
    assert plan['checks']['W1']['human_verified'] is False
    original = client.post(url, json={'robot_id': 'cargomax-amr', 'wifi_scenario': 'project'}).json()
    assert original['checks']['W1']['status'] == 'UNKNOWN'
    assert not original['arrived']
    assert client.post(url, json={'robot_id': 'missing'}).status_code == 404
    assert client.post(url, json={'robot_id': 'cargomax-amr', 'wifi_scenario': 'invalid'}).status_code == 422
