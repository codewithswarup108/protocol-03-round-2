"""Spatial snapshot used by the interactive navigator and route playback."""
from app.services import simulation_planner as demo, uploaded_navigation as uploaded


def _robot_geometry(robot, px_per_cm):
    radius = uploaded.robot_radius_cm(robot)
    if radius is None:
        return None
    # Profile footprint is width × length in centimetres.
    import re
    length = float(re.split(r"[×xX]", robot.footprint)[1].lower().replace("cm", "").strip())
    return {"width_cm": robot.physical_width_cm, "length_cm": length,
            "clearance_cm": robot.required_clearance_cm, "radius_cm": radius,
            "radius_px": radius * px_per_cm if px_per_cm else None}


def demo_scene(zones, robot, wifi):
    plan = demo.build_plan(zones, robot, wifi)
    checks = plan["checks"]
    # Rectangles are in the schematic's coordinate system.
    regions = {"E1": (70, 220, 85, 120), "C1": (155, 220, 155, 120),
               "D2": (548, 220, 4, 120), "R1": (645, 246, 75, 68),
               "C3": (400, 410, 300, 120), "W1": (830, 60, 120, 160)}
    return {
        "width": 1000, "height": 560, "px_per_cm": .5, "sample": True,
        "robot": _robot_geometry(robot, .5),
        "corridors": [{"rect": list(r)} for r in demo.CORRIDORS],
        "obstacles": [list(r) for r in demo.OBSTACLES],
        "constraints": [{"id": code, "rect": list(rect), "heading_deg": 0, **checks[code]}
                        for code, rect in regions.items()],
        "nodes": [{"id": k, "label": {"E": "Entrance E1", "G": "Medicine storage"}.get(k, "Junction " + k),
                   "point": list(v), "kind": "start" if k == "E" else "goal" if k == "G" else "waypoint"}
                  for k, v in demo.NODES.items()],
        "edges": [{"id": a + b, "start": a, "end": b, "a": list(demo.NODES[a]), "b": list(demo.NODES[b]),
                   "status": demo.evaluate_edge(a, b, codes, checks, demo.footprint_radius(robot))["status"]}
                  for a, b, codes in demo.EDGES],
        "issues": [] if plan["footprint"] else ["Robot footprint is unavailable."],
    }


def uploaded_scene(project, zones, robot):
    floor = project.floor_plan
    graph = uploaded.NavigationGraph.model_validate(project.navigation_graph or {})
    uploaded.validate_zone_links(graph, zones)
    w, h = floor.image_width, floor.image_height
    scale = project.calibration_px_per_cm if project.is_calibrated else None
    issues = []
    if graph.floor_plan_sha256 != floor.sha256:
        issues.append("Review and save the map for this image.")
    if not scale:
        issues.append("Floor plan is uncalibrated.")
    if not graph.obstacle_survey_verified:
        issues.append("Wall and obstacle survey is unverified.")
    if not uploaded.robot_radius_cm(robot):
        issues.append("Robot footprint is unavailable.")
    nodes = [{"id": n.id, "label": n.label, "kind": n.kind, "point": [n.x*w, n.y*h]} for n in graph.nodes]
    points = {n["id"]: n["point"] for n in nodes}
    results = {}
    if len(nodes) >= 2:
        plan = uploaded.plan_uploaded(project, zones, robot, nodes[0]["id"], nodes[1]["id"])
        results = {e["id"]: e for e in plan["edges"]}
    corridors = [{"id": e.id, "start": e.start, "end": e.end, "a": points[e.start], "b": points[e.end],
                  "width_cm": e.width_cm, "slope_deg": e.slope_deg,
                  "status": results.get(e.id, {}).get("status", "UNKNOWN"),
                  "issues": results.get(e.id, {}).get("issues", issues)}
                 for e in graph.edges]
    return {"width": w, "height": h, "px_per_cm": scale, "sample": False,
            "robot": _robot_geometry(robot, scale), "nodes": nodes,
            "corridors": corridors, "constraints": [],
            "obstacles": [[o.x*w, o.y*h, o.w*w, o.h*h] for o in graph.obstacles],
            "edges": corridors, "issues": issues}
