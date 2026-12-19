"""User-mapped navigation for calibrated uploaded floor plans."""
from heapq import heappop, heappush
from math import hypot, sqrt
import re

from fastapi import HTTPException
from pydantic import BaseModel, Field, model_validator

from app.models import FeatureType, RobotProfile, WifiStatus
from app.services.decision_engine import evaluate_zone_for_robot
from app.services.simulation_planner import _intersection


class MapNode(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    label: str = Field(min_length=1, max_length=120)
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    kind: str = Field(default="waypoint", pattern="^(start|waypoint|goal)$")


class MapEdge(BaseModel):
    id: str
    start: str
    end: str
    width_cm: float | None = Field(default=None, gt=0, le=10000)
    slope_deg: float | None = Field(default=None, ge=0, le=45)
    verified: bool = False
    wifi_zone_id: str | None = None
    zone_ids: list[str] = Field(default_factory=list)


class MapObstacle(BaseModel):
    id: str
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    w: float = Field(gt=0, le=1)
    h: float = Field(gt=0, le=1)

    @model_validator(mode="after")
    def inside(self):
        if self.x + self.w > 1.000001 or self.y + self.h > 1.000001:
            raise ValueError("Obstacle must fit inside the image.")
        return self


class NavigationGraph(BaseModel):
    nodes: list[MapNode] = Field(default_factory=list, max_length=300)
    edges: list[MapEdge] = Field(default_factory=list, max_length=600)
    obstacles: list[MapObstacle] = Field(default_factory=list, max_length=300)
    obstacle_survey_verified: bool = False
    floor_plan_sha256: str | None = None

    @model_validator(mode="after")
    def references(self):
        ids = {n.id for n in self.nodes}
        if len(ids) != len(self.nodes) or len({e.id for e in self.edges}) != len(self.edges):
            raise ValueError("Node and edge IDs must be unique.")
        for edge in self.edges:
            if edge.start not in ids or edge.end not in ids or edge.start == edge.end:
                raise ValueError("Every edge must connect two distinct mapped nodes.")
        return self


def validate_zone_links(graph, zones):
    by_id = {z.id: z for z in zones}
    for edge in graph.edges:
        if any(zid not in by_id for zid in edge.zone_ids):
            raise HTTPException(422, "An edge references a feature outside this project.")
        if edge.wifi_zone_id and (edge.wifi_zone_id not in by_id or
                                  by_id[edge.wifi_zone_id].feature_type != FeatureType.WIFI_ZONE):
            raise HTTPException(422, "Select a Wi-Fi zone from this project.")


def robot_radius_cm(robot):
    match = re.fullmatch(r"\s*(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)\s*cm\s*", robot.footprint or "")
    if not match or not robot.physical_width_cm:
        return None
    width, length = map(float, match.groups())
    if min(width, length) <= 0 or abs(width - robot.physical_width_cm) > 0.01:
        return None
    return hypot(width, length) / 2


def plan_uploaded(project, zones, robot, start_id, goal_id, *, require_wifi_on_all_edges=True, checks=None):
    graph = NavigationGraph.model_validate(project.navigation_graph or {})
    validate_zone_links(graph, zones)
    floor = project.floor_plan
    if not floor:
        raise HTTPException(422, "Upload a floor plan first.")
    width, height = floor.image_width, floor.image_height
    nodes = {n.id: (n.x * width, n.y * height) for n in graph.nodes}
    if start_id not in nodes or goal_id not in nodes or start_id == goal_id:
        raise HTTPException(422, "Select distinct mapped start and destination nodes.")
    scale = project.calibration_px_per_cm if project.is_calibrated else None
    radius_cm = robot_radius_cm(robot)
    global_issues = []
    if graph.floor_plan_sha256 != floor.sha256:
        global_issues.append("The map changed. Review and save the navigation graph.")
    if not scale or scale <= 0:
        global_issues.append("Calibrate the floor plan before planning.")
    if radius_cm is None:
        global_issues.append("Robot footprint dimensions are unavailable.")
    if not graph.obstacle_survey_verified:
        global_issues.append("Confirm the obstacle and wall survey for this map.")
    by_id = {z.id: z for z in zones}
    results = []
    adjacency = {n: [] for n in nodes}
    for edge in graph.edges:
        issues = list(global_issues)
        blocked = False
        if not edge.verified or edge.width_cm is None or edge.slope_deg is None:
            issues.append("Connectivity, clear width and slope require verification.")
        else:
            if edge.width_cm < max(robot.required_clearance_cm, robot.physical_width_cm or 0):
                blocked = True
                issues.append("Clear width is below the robot requirement.")
            if edge.slope_deg > robot.maximum_slope_degrees:
                blocked = True
                issues.append("Slope exceeds the robot limit.")
        ids = list(edge.zone_ids)
        if robot.wifi_required and require_wifi_on_all_edges:
            if not edge.wifi_zone_id:
                issues.append("Verified Wi-Fi coverage is required for this edge.")
            else:
                ids.append(edge.wifi_zone_id)
        for zid in dict.fromkeys(ids):
            check = (checks or {}).get(by_id[zid].code) or evaluate_zone_for_robot(by_id[zid], robot)
            if check["status"] == "BLOCKER":
                blocked = True
                issues.append(check["reason"])
            elif check["status"] == "UNKNOWN":
                issues.append(check["reason"])
        a, b = nodes[edge.start], nodes[edge.end]
        length = hypot(b[0]-a[0], b[1]-a[1])
        if length <= 0:
            issues.append("Edge endpoints overlap.")
        if scale and radius_cm is not None:
            radius = radius_cm * scale
            if any(_intersection(a, b, (o.x*width, o.y*height, o.w*width, o.h*height), radius) is not None
                   for o in graph.obstacles):
                blocked = True
                issues.append("Robot footprint intersects a mapped obstacle.")
            if any(x-radius < 0 or y-radius < 0 or x+radius > width or y+radius > height for x, y in (a, b)):
                blocked = True
                issues.append("Robot footprint extends outside the image.")
        status = "BLOCKER" if blocked else "UNKNOWN" if issues else "PASS"
        results.append({"id": edge.id, "status": status, "issues": issues})
        if status == "PASS":
            adjacency[edge.start].append((edge.end, length))
            adjacency[edge.end].append((edge.start, length))
    # Arrival direction matters at junctions. A turn requires room for the
    # conservative rotating operating envelope in an incident corridor.
    turn_diameter = None
    if radius_cm is not None:
        length_cm = sqrt(max(0, (2 * radius_cm) ** 2 - robot.physical_width_cm ** 2))
        turn_diameter = hypot(length_cm, max(robot.physical_width_cm, robot.required_clearance_cm))
    edge_widths = {}
    for e in graph.edges:
        if any(r["id"] == e.id and r["status"] == "PASS" for r in results):
            pair = frozenset((e.start, e.end))
            edge_widths[pair] = max(edge_widths.get(pair, 0), e.width_cm or 0)
    queue = [(0, "", start_id, [start_id])]
    seen = set()
    path = []
    turn_rejected = False
    while queue:
        distance, previous, node, current = heappop(queue)
        if (previous, node) in seen:
            continue
        seen.add((previous, node))
        if node == goal_id:
            path = current
            break
        for nxt, length in adjacency[node]:
            if nxt == previous:
                continue
            if previous:
                u = (nodes[node][0]-nodes[previous][0], nodes[node][1]-nodes[previous][1])
                v = (nodes[nxt][0]-nodes[node][0], nodes[nxt][1]-nodes[node][1])
                aligned = (u[0]*v[0]+u[1]*v[1]) / (hypot(*u)*hypot(*v)) > 1-1e-8
                room = max(edge_widths.get(frozenset((previous, node))) or 0,
                           edge_widths.get(frozenset((node, nxt))) or 0)
                if not aligned and (turn_diameter is None or room + 1e-6 < turn_diameter):
                    turn_rejected = True
                    continue
            if (node, nxt) not in seen:
                heappush(queue, (distance+length, node, nxt, current+[nxt]))
    if not path and turn_rejected:
        global_issues.append("A junction lacks verified space for the robot's turning envelope.")
    actions = [{"kind": "move", "from": nodes[a], "to": nodes[b], "message": "Following a verified mapped connection."}
               for a, b in zip(path, path[1:])]
    actions.append({"kind": "arrived" if path else "no_route", "at": nodes[path[-1] if path else start_id]})
    length_px = sum(hypot(nodes[a][0]-nodes[b][0], nodes[a][1]-nodes[b][1]) for a, b in zip(path, path[1:]))
    return {"map": {"width": width, "height": height, "nodes": {"E": nodes[start_id]},
                    "primary": [nodes[n] for n in path], "alternate": []},
            "actions": actions, "arrived": bool(path), "used_alternate": False,
            "distance_m": round(length_px / scale / 100, 2) if scale else None,
            "footprint_radius": radius_cm * scale if radius_cm and scale else None,
            "footprint": None, "edges": results, "path": path, "issues": global_issues}
