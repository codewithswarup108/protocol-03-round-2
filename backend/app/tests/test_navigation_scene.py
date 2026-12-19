import json
from pathlib import Path
import shutil
import subprocess
from types import SimpleNamespace

import pytest
from app.models import RobotProfile, Zone
from app.seed import DEMO_PROJECTS, DEMO_ROBOTS
from app.services import navigation_scene, simulation_planner, uploaded_navigation


def test_scene_and_plans_agree_with_shared_playback_validator():
    if not shutil.which("node"):
        pytest.skip("Node.js is required for the cross-language playback check.")
    zones = [Zone(**z) for z in DEMO_PROJECTS[0]["zones"]]
    fixtures = []
    for profile in DEMO_ROBOTS:
        robot = RobotProfile(**profile)
        for wifi in ("available", "project", "unknown"):
            fixtures.append({"scene": navigation_scene.demo_scene(zones, robot, wifi),
                             "plan": simulation_planner.build_plan(zones, robot, wifi)})
    robot = RobotProfile(**next(r for r in DEMO_ROBOTS if r["id"] == "cleansweep-pro"))
    graph = {
        "floor_plan_sha256": "test", "obstacle_survey_verified": True,
        "nodes": [{"id": "a", "label": "Start", "x": .2, "y": .5, "kind": "start"},
                  {"id": "b", "label": "Junction", "x": .5, "y": .5},
                  {"id": "c", "label": "Goal", "x": .5, "y": .8, "kind": "goal"}],
        "edges": [{"id": "ab", "start": "a", "end": "b", "width_cm": 200, "slope_deg": 0, "verified": True},
                  {"id": "bc", "start": "b", "end": "c", "width_cm": 200, "slope_deg": 0, "verified": True}],
    }
    project = SimpleNamespace(floor_plan=SimpleNamespace(image_width=1000, image_height=600, sha256="test"),
                              navigation_graph=graph, is_calibrated=True, calibration_px_per_cm=1)
    plan = uploaded_navigation.plan_uploaded(project, [], robot, "a", "c")
    assert plan["arrived"]
    fixtures.append({"scene": navigation_scene.uploaded_scene(project, [], robot), "plan": plan})
    for edge in graph["edges"]:
        edge["width_cm"] = 110
    narrow = uploaded_navigation.plan_uploaded(project, [], robot, "a", "c")
    assert not narrow["arrived"]
    assert any("turning" in issue for issue in narrow["issues"])
    script = """
      import { validatePlayback, navigationGuidance } from './src/utils/spatialNavigation.js';
      let input = '';
      for await (const chunk of process.stdin) input += chunk;
      for (const [i, f] of JSON.parse(input).entries()) {
        const result = validatePlayback(f.scene, f.plan);
        if (result.status !== 'VALID') throw Error('Fixture ' + i + ': ' + result.reason);
        if (f.scene.sample && f.plan.arrived) {
          const start=f.scene.nodes.find(n=>n.kind==='start');
          const goal=f.scene.nodes.find(n=>n.kind==='goal');
          if (!navigationGuidance(f.scene,{point:start.point,angle:0},goal.id))
            throw Error('Missing verified guide for fixture ' + i);
        }
      }
    """
    subprocess.run(["node", "--input-type=module", "-e", script], input=json.dumps(fixtures),
                   text=True, check=True, cwd=Path(__file__).resolve().parents[3])
