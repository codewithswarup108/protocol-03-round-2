"""Connected, illustrative Hospital Wing B map and deterministic route planner.

The schematic is a demo map, not a surveyed representation of an uploaded plan.
Zone measurements come from the project. The optional Wi-Fi scenario is hypothetical.
"""
from heapq import heappop, heappush
from math import hypot
from copy import copy
import re

from app.models import FeatureType, WifiStatus
from app.services.decision_engine import BLOCKER, NA, PASS, UNKNOWN, evaluate_zone_for_robot

CM_PER_UNIT = 2.0
NODES = {
    'E': (110, 280), 'J': (340, 280), 'D': (550, 280),
    'K': (760, 280), 'L': (890, 280), 'G': (890, 100), 'S': (340, 470), 'T': (760, 470),
}
CORRIDORS = [(60, 220, 880, 120), (280, 280, 120, 240),
             (340, 410, 420, 120), (700, 280, 120, 240), (830, 60, 120, 220)]
OBSTACLES = [(440, 330, 38, 10)]
FEATURES = {'E1': [110, 280], 'C1': [240, 280], 'D2': [550, 280],
            'C3': [550, 470], 'R1': [680, 280], 'W1': [890, 210]}
# Each edge has explicit connectivity and a list of project measurements.
EDGES = [('E', 'J', ['E1', 'C1']), ('J', 'D', ['D2']),
         ('D', 'K', ['R1']), ('K', 'L', []), ('L', 'G', ['W1']), ('J', 'S', []),
         ('S', 'T', ['C3']), ('T', 'K', [])]
PRIMARY = ['E', 'J', 'D', 'K', 'L', 'G']
ALTERNATE = ['E', 'J', 'S', 'T', 'K', 'L', 'G']


def _covered(box, rectangles):
    """Exact rectangle-union coverage for the swept axis-aligned footprint."""
    x0, y0, x1, y1 = box
    xs = sorted({x0, x1, *(max(x0, min(x1, x)) for x, _, _, _ in rectangles),
                 *(max(x0, min(x1, x+w)) for x, _, w, _ in rectangles)})
    ys = sorted({y0, y1, *(max(y0, min(y1, y)) for _, y, _, _ in rectangles),
                 *(max(y0, min(y1, y+h)) for _, y, _, h in rectangles)})
    return all(any(x <= (a+b)/2 <= x+w and y <= (c+d)/2 <= y+h
                   for x, y, w, h in rectangles)
               for a, b in zip(xs, xs[1:]) for c, d in zip(ys, ys[1:]))


def _intersection(a, b, rect, radius):
    """First intersection with a rectangle expanded by the footprint bound."""
    x, y, w, h = rect
    lo, hi = 0.0, 1.0
    for start, end, low, high in ((a[0], b[0], x-radius, x+w+radius),
                                  (a[1], b[1], y-radius, y+h+radius)):
        delta = end-start
        if delta == 0:
            if start < low or start > high:
                return None
        else:
            t0, t1 = sorted(((low-start)/delta, (high-start)/delta))
            lo, hi = max(lo, t0), min(hi, t1)
            if lo > hi:
                return None
    return lo


def footprint_radius(robot):
    # A bounding circle covers every orientation, including in-place turns.
    dims = re.fullmatch(r'\s*(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)\s*cm\s*', robot.footprint or '')
    if not dims or not robot.physical_width_cm or robot.physical_width_cm <= 0:
        return None
    width, length = map(float, dims.groups())
    if min(width, length) <= 0 or abs(width-robot.physical_width_cm) > 0.01:
        return None
    return hypot(width, length) / (2 * CM_PER_UNIT)


def evaluate_edge(a, b, codes, checks, radius, obstacles=OBSTACLES):
    if radius is None:
        return {'status': UNKNOWN, 'reason': 'Robot footprint dimensions are unavailable.', 'stop_t': 0}
    p, q = NODES[a], NODES[b]
    box = (min(p[0], q[0])-radius, min(p[1], q[1])-radius,
           max(p[0], q[0])+radius, max(p[1], q[1])+radius)
    if not _covered(box, CORRIDORS):
        return {'status': BLOCKER, 'reason': 'Footprint extends outside the mapped corridor.', 'stop_t': 0}
    hits = [t for rect in obstacles if (t := _intersection(p, q, rect, radius)) is not None]
    issues = []
    if hits:
        issues.append({'status': BLOCKER, 'reason': 'Footprint intersects a mapped obstacle.',
                       'stop_t': max(0, min(hits)-0.02)})
    for code in codes:
        check = checks.get(code)
        if not check or check['status'] not in (PASS, NA):
            length = hypot(q[0]-p[0], q[1]-p[1])
            # Corridor and coverage constraints apply from the edge entrance.
            stop = 0
            if code in ('D2', 'R1') and length:
                location = FEATURES[code] if code == 'D2' else [645, 280]
                projection = ((location[0]-p[0])*(q[0]-p[0]) +
                              (location[1]-p[1])*(q[1]-p[1])) / length**2
                stop = max(0, min(1, projection)-(radius+5)/length)
            issues.append({'status': check['status'] if check else UNKNOWN, 'code': code,
                           'reason': check['reason'] if check else f'{code} has no verified measurement.', 'stop_t': stop})
    if issues:
        return min(issues, key=lambda issue: issue['stop_t'])
    return {'status': PASS, 'reason': 'All mapped constraints passed.', 'stop_t': 1}


def shortest_path(start, goal, edges):
    """Dijkstra over independently evaluated, bidirectional edges."""
    queue = [(0, start, [start])]
    seen = set()
    while queue:
        cost, node, path = heappop(queue)
        if node in seen:
            continue
        seen.add(node)
        if node == goal:
            return path
        for (a, b), result in edges.items():
            if result['status'] != PASS or node not in (a, b):
                continue
            nxt = b if node == a else a
            if nxt not in seen:
                heappush(queue, (cost + hypot(NODES[nxt][0]-NODES[node][0], NODES[nxt][1]-NODES[node][1]), nxt, path+[nxt]))
    return []


def build_plan(zones, robot, wifi_scenario='project'):
    expected = {'E1': FeatureType.ENTRANCE, 'C1': FeatureType.CORRIDOR,
                'D2': FeatureType.DOORWAY, 'C3': FeatureType.CORRIDOR,
                'R1': FeatureType.RAMP, 'W1': FeatureType.WIFI_ZONE}
    checks = {}
    for code, feature_type in expected.items():
        matches = [z for z in zones if z.code == code]
        if len(matches) != 1 or matches[0].feature_type != feature_type:
            checks[code] = {'status': UNKNOWN, 'human_verified': False,
                            'reason': f'{code} is missing, duplicated, or has an unexpected feature type.'}
        else:
            checks[code] = evaluate_zone_for_robot(matches[0], robot)
    wifi_valid = len([z for z in zones if z.code == 'W1' and z.feature_type == FeatureType.WIFI_ZONE]) == 1 and len([z for z in zones if z.code == 'W1']) == 1
    if wifi_scenario == 'available' and wifi_valid:
        # Evaluate a separate, explicitly simulated verification record.
        # The persisted project measurement remains unchanged.
        wifi_zone = copy(next(z for z in zones if z.code == 'W1'))
        wifi_zone.wifi_status = WifiStatus.AVAILABLE
        wifi_zone.wifi_verified = True
        checks['W1'] = {**evaluate_zone_for_robot(wifi_zone, robot), 'human_verified': False,
                        'reason': 'Simulated verification records Wi-Fi as available in this demo scenario.'}
    elif wifi_scenario == 'unknown' and wifi_valid and robot.wifi_required:
        checks['W1'] = {**checks['W1'], 'status': UNKNOWN, 'human_verified': False,
                        'reason': 'Wi-Fi verification is withheld in this hypothetical scenario.'}
    radius = footprint_radius(robot)
    edges = {(a, b): evaluate_edge(a, b, codes, checks, radius) for a, b, codes in EDGES}
    lookup = {frozenset((a, b)): result for (a, b), result in edges.items()}

    def result_for(path):
        results = [lookup[frozenset((a, b))] for a, b in zip(path, path[1:])]
        status = BLOCKER if any(r['status'] == BLOCKER for r in results) else UNKNOWN if any(r['status'] == UNKNOWN for r in results) else PASS
        return {'status': status, 'issues': [r for r in results if r['status'] != PASS]}

    primary, alternate = result_for(PRIMARY), result_for(ALTERNATE)
    actions = []
    point = lambda n: list(NODES[n])
    labels = {frozenset(pair): label for pair, label in [
        (('E', 'J'), 'Main corridor C1'), (('J', 'D'), 'Doorway D2 approach'),
        (('D', 'K'), 'Ramp R1'), (('J', 'S'), 'South junction'),
        (('S', 'T'), 'Bypass corridor C3'), (('T', 'K'), 'East junction'),
        (('K', 'L'), 'East corridor'), (('L', 'G'), 'Medicine storage approach')]}

    def move(a, b, message='Returning to the junction.'):
        if a != b:
            actions.append({'kind': 'move', 'from': a, 'to': b, 'message': message})

    def move_edge(a, b):
        label = labels.get(frozenset((a, b)), 'Mapped corridor')
        move(point(a), point(b), f'Moving through {label}.')

    for a, b in zip(PRIMARY, PRIMARY[1:]):
        edge = lookup[frozenset((a, b))]
        if edge['status'] == PASS:
            move_edge(a, b)
            continue
        p, q = NODES[a], NODES[b]
        t = edge['stop_t']
        stop = [p[0]+(q[0]-p[0])*t, p[1]+(q[1]-p[1])*t]
        move(point(a), stop, f"Approaching {edge.get('code') or 'mapped constraint'}.")
        actions.append({'kind': 'blocked', 'status': edge['status'], 'reason': edge['reason'], 'code': edge.get('code'), 'at': stop})
        actions.append({'kind': 'search', 'at': stop})
        path = shortest_path(a, 'G', edges)
        if path:
            actions.append({'kind': 'reroute', 'at': stop, 'path': path})
            move(stop, point(a))
            for u, v in zip(path, path[1:]):
                move_edge(u, v)
        break
    else:
        path = PRIMARY
    arrived = bool(path)
    actions.append({'kind': 'arrived' if arrived else 'no_route', 'at': point('G') if arrived else stop})
    distance = sum(hypot(a['to'][0]-a['from'][0], a['to'][1]-a['from'][1]) for a in actions if a['kind'] == 'move')
    footprint = None
    if radius is not None:
        width, length = map(float, re.fullmatch(
            r'\s*(\d+(?:\.\d+)?)\s*[×xX]\s*(\d+(?:\.\d+)?)\s*cm\s*', robot.footprint).groups())
        footprint = {'width': width / CM_PER_UNIT, 'length': length / CM_PER_UNIT}
    return {'map': {'width': 1000, 'height': 560, 'cm_per_unit': CM_PER_UNIT,
                    'nodes': NODES, 'corridors': CORRIDORS, 'obstacles': OBSTACLES,
                    'features': FEATURES,
                    'primary': [point(n) for n in PRIMARY], 'alternate': [point(n) for n in ALTERNATE]},
            'primary': primary, 'alternate': alternate, 'checks': checks, 'actions': actions,
            'arrived': arrived, 'used_alternate': arrived and primary['status'] != PASS,
            'distance_m': round(distance * CM_PER_UNIT / 100, 2), 'footprint_radius': radius,
            'footprint': footprint,
            'wifi_scenario': wifi_scenario, 'robot': robot.name,
            'limitations': 'Illustrative connected schematic. Footprint uses a conservative rotating bounding circle. Wi-Fi scenario overrides are hypothetical.'}
