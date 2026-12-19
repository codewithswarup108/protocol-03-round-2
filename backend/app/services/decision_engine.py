"""Authoritative Backend Robot Deployment Decision Engine & Route Intelligence.

All evaluation results, deltas, readiness states, BFS route viability checks,
and prioritized retrofit recommendations are computed here on the server.

Core safety invariants:
1. Unverified properties are NEVER treated as PASS.
2. Missing measurements stay None / UNKNOWN (never converted to 0).
3. Wi-Fi not required by a robot yields N/A.
4. Alternate routes are evaluated independently via BFS over the facility graph
   and are marked viable ONLY when every constraint along the path is verified PASS.
5. Recommendations never invent construction costs or pretend estimates are quotations.
"""

from __future__ import annotations

from collections import deque
from datetime import datetime, timezone
from typing import Any

from app.models import FeatureType, Project, RobotProfile, WifiStatus, Zone

PASS = "PASS"
BLOCKER = "BLOCKER"
UNKNOWN = "UNKNOWN"
NA = "N/A"

READY = "READY"
BLOCKED = "BLOCKED"
NEEDS_VERIFICATION = "NEEDS VERIFICATION"

# Predefined architectural route graphs keyed by blueprint_template / project id.
# Each route defines ordered nodes and edges referencing zone codes along that segment.
FACILITY_ROUTE_GRAPHS: dict[str, list[dict[str, Any]]] = {
    "hospital-wing-b": [
        {
            "id": "route-primary",
            "name": "Primary Delivery Route",
            "type": "primary",
            "description": "Entrance E1 → Corridor C1 → Doorway D2 → Ramp R1 → Medicine storage (W1)",
            "start": "E1",
            "goal": "W1",
            "nodes": ["E1", "C1", "D2", "R1", "W1"],
            "edges": [
                {"from": "E1", "to": "C1", "zone_codes": ["E1", "C1"]},
                {"from": "C1", "to": "D2", "zone_codes": ["D2"]},
                {"from": "D2", "to": "R1", "zone_codes": ["R1"]},
                {"from": "R1", "to": "W1", "zone_codes": ["W1"]},
            ],
        },
        {
            "id": "route-alt",
            "name": "Alternate Corridor C3 (Bypass)",
            "type": "alternate",
            "description": "Entrance E1 → Corridor C1 → Bypass C3 → Medicine storage (W1), avoiding D2 and R1.",
            "start": "E1",
            "goal": "W1",
            "nodes": ["E1", "C1", "C3", "W1"],
            "edges": [
                {"from": "E1", "to": "C1", "zone_codes": ["E1", "C1"]},
                {"from": "C1", "to": "C3", "zone_codes": ["C3"]},
                {"from": "C3", "to": "W1", "zone_codes": ["W1"]},
            ],
        },
    ],
    "warehouse-zone-a": [
        {
            "id": "w-route-primary",
            "name": "Primary Logistics Spine",
            "type": "primary",
            "description": "Loading Entrance LE1 → Main Aisle A1 → Obstacle OBS1 → Ramp R2 → Door D4 → Cold Staging (W2)",
            "start": "LE1",
            "goal": "W2",
            "nodes": ["LE1", "A1", "OBS1", "R2", "D4", "W2"],
            "edges": [
                {"from": "LE1", "to": "A1", "zone_codes": ["LE1", "A1"]},
                {"from": "A1", "to": "OBS1", "zone_codes": ["OBS1"]},
                {"from": "OBS1", "to": "R2", "zone_codes": ["R2"]},
                {"from": "R2", "to": "D4", "zone_codes": ["D4"]},
                {"from": "D4", "to": "W2", "zone_codes": ["W2"]},
            ],
        },
        {
            "id": "w-route-alt",
            "name": "Alternate Route A2 (Forklift Bypass)",
            "type": "alternate",
            "description": "Loading Entrance LE1 → Flat Alternate Aisle A2 (165 cm), avoiding OBS1 and Ramp R2.",
            "start": "LE1",
            "goal": "A2",
            "nodes": ["LE1", "A2"],
            "edges": [
                {"from": "LE1", "to": "A2", "zone_codes": ["LE1", "A2"]},
            ],
        },
    ],
}


def evaluate_zone_for_robot(zone: Zone, robot: RobotProfile) -> dict[str, Any]:
    """Deterministically evaluate a single persisted Zone against a RobotProfile."""
    ft = zone.feature_type
    base = {
        "feature_id": zone.id,
        "feature_code": zone.code or zone.name[:3].upper(),
        "feature_name": zone.name,
        "feature_type": ft.value if hasattr(ft, "value") else str(ft),
        "zone_label": zone.zone_label or "",
        "robot_id": robot.id,
        "robot_name": robot.name,
        "ai_confidence": zone.ai_confidence,
    }

    # 1. Wi-Fi Zone evaluation
    if ft == FeatureType.WIFI_ZONE:
        if not robot.wifi_required:
            return {
                **base,
                "rule_type": "wifi",
                "status": NA,
                "measured": zone.wifi_status.value if hasattr(zone.wifi_status, "value") else str(zone.wifi_status),
                "estimated": None,
                "required": "Not required",
                "delta": None,
                "diff_label": "N/A",
                "unit": "signal",
                "human_verified": bool(zone.wifi_verified),
                "reason": f"{robot.name} operates offline without active Wi-Fi.",
                "corrective_action": None,
            }

        status_val = zone.wifi_status.value if hasattr(zone.wifi_status, "value") else str(zone.wifi_status)
        if not zone.wifi_verified or status_val == WifiStatus.UNKNOWN.value:
            return {
                **base,
                "rule_type": "wifi",
                "status": UNKNOWN,
                "measured": status_val,
                "estimated": None,
                "required": "Available",
                "delta": None,
                "diff_label": "Unverified",
                "unit": "signal",
                "human_verified": bool(zone.wifi_verified),
                "reason": (
                    "Wi-Fi coverage is marked unknown or unverified — excluded from PASS until confirmed."
                ),
                "corrective_action": f"Perform an RF walk-test at {zone.name} and verify Available or Missing status.",
            }

        if status_val == WifiStatus.AVAILABLE.value:
            return {
                **base,
                "rule_type": "wifi",
                "status": PASS,
                "measured": "available",
                "estimated": None,
                "required": "Available",
                "delta": 0,
                "diff_label": "Verified OK",
                "unit": "signal",
                "human_verified": True,
                "reason": f"Verified active Wi-Fi signal satisfies {robot.name} telemetry requirement.",
                "corrective_action": None,
            }

        return {
            **base,
            "rule_type": "wifi",
            "status": BLOCKER,
            "measured": "missing",
            "estimated": None,
            "required": "Available",
            "delta": -1,
            "diff_label": "Signal Gap",
            "unit": "signal",
            "human_verified": True,
            "reason": f"{robot.name} requires continuous Wi-Fi, and coverage is confirmed missing.",
            "corrective_action": f"Install or extend wireless access point coverage at {zone.name} before deployment.",
        }

    # 2. Ramp / Slope evaluation (degrees)
    if ft == FeatureType.RAMP:
        required = float(robot.maximum_slope_degrees)
        if not zone.slope_verified or zone.verified_slope is None:
            return {
                **base,
                "rule_type": "slope",
                "status": UNKNOWN,
                "measured": zone.verified_slope,
                "estimated": zone.estimated_slope,
                "required": required,
                "delta": None,
                "diff_label": "Unverified",
                "unit": "°",
                "human_verified": False,
                "reason": "Slope angle is missing or unverified — excluded from PASS until human confirmed.",
                "corrective_action": f"Measure incline angle at {zone.name} with a digital inclinometer and mark verified.",
            }

        measured = float(zone.verified_slope)
        margin = round(required - measured, 2)
        if measured <= required:
            return {
                **base,
                "rule_type": "slope",
                "status": PASS,
                "measured": measured,
                "estimated": zone.estimated_slope,
                "required": required,
                "delta": margin,
                "diff_label": f"{margin:.1f}° margin",
                "unit": "°",
                "human_verified": True,
                "reason": f"{measured}° ≤ {required}° max allowed slope ({margin:.1f}° margin).",
                "corrective_action": None,
            }

        over = round(abs(margin), 2)
        return {
            **base,
            "rule_type": "slope",
            "status": BLOCKER,
            "measured": measured,
            "estimated": zone.estimated_slope,
            "required": required,
            "delta": margin,
            "diff_label": f"+{over:.1f}° over",
            "unit": "°",
            "human_verified": True,
            "reason": f"{measured}° > {required}° max allowed slope (+{over:.1f}° exceeds limit).",
            "corrective_action": (
                f"Re-grade {zone.name} to ≤ {required:.1f}° or assign a robot rated for {measured}° incline."
            ),
        }

    # 3. Clearance / Obstacle / Doorway / Corridor / Entrance / Intersection / Destination (cm)
    required = float(robot.required_clearance_cm)
    if not zone.measurement_verified or zone.verified_measurement is None or (zone.measurement_unit or '').lower() != 'cm':
        return {
            **base,
            "rule_type": "obstacle" if ft == FeatureType.OBSTACLE else "clearance",
            "status": UNKNOWN,
            "measured": zone.verified_measurement,
            "estimated": zone.estimated_measurement,
            "required": required,
            "delta": None,
            "diff_label": "Unverified",
            "unit": zone.measurement_unit or "cm",
            "human_verified": False,
            "reason": (
                "Obstacle clearance is unverified or lacks a centimetre unit — cannot confirm passage."
                if ft == FeatureType.OBSTACLE
                else "Clearance measurement is missing, unverified, or not recorded in centimetres."
            ),
            "corrective_action": (
                f"Confirm whether {zone.name} blocks the route and record remaining passable width in cm."
                if ft == FeatureType.OBSTACLE
                else f"Measure clear opening width at {zone.name} in cm and mark Human Verified."
            ),
        }

    measured = float(zone.verified_measurement)
    diff = round(measured - required, 2)
    diff_label = f"{'+' if diff > 0 else ''}{diff:g} cm"

    if measured >= required:
        return {
            **base,
            "rule_type": "obstacle" if ft == FeatureType.OBSTACLE else "clearance",
            "status": PASS,
            "measured": measured,
            "estimated": zone.estimated_measurement,
            "required": required,
            "delta": diff,
            "diff_label": diff_label,
            "unit": zone.measurement_unit or "cm",
            "human_verified": True,
            "reason": f"{measured:g} cm ≥ {required:g} cm required clearance ({diff_label} margin).",
            "corrective_action": None,
        }

    deficit = round(abs(diff), 2)
    action = (
        f"Relocate obstacle at {zone.name} to restore at least {required:g} cm passable width for {robot.name}."
        if ft == FeatureType.OBSTACLE
        else f"Widen {zone.name} from {measured:g} cm to at least {required:g} cm for {robot.name}, or use a verified alternate route."
    )
    return {
        **base,
        "rule_type": "obstacle" if ft == FeatureType.OBSTACLE else "clearance",
        "status": BLOCKER,
        "measured": measured,
        "estimated": zone.estimated_measurement,
        "required": required,
        "delta": diff,
        "diff_label": diff_label,
        "unit": zone.measurement_unit or "cm",
        "human_verified": True,
        "reason": f"{measured:g} cm < {required:g} cm required clearance ({deficit:g} cm deficit).",
        "corrective_action": action,
    }


def _evaluate_route_bfs(
    route_def: dict[str, Any],
    checks_by_code: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """Traverse a route graph from start to goal using BFS.

    An edge is traversable ONLY when every referenced zone check exists and is PASS or N/A.
    BLOCKER or UNKNOWN stops traversal so unknown segments are NEVER treated as passable.
    """
    start = route_def["start"]
    goal = route_def["goal"]
    edges = route_def.get("edges", [])

    adj: dict[str, list[dict[str, Any]]] = {}
    for edge in edges:
        adj.setdefault(edge["from"], []).append(edge)

    queue: deque[tuple[str, list[str]]] = deque([(start, [start])])
    visited: set[str] = {start}
    reachable = False
    reachable_path: list[str] = []

    while queue:
        node, path = queue.popleft()
        if node == goal:
            reachable = True
            reachable_path = path
            break
        for edge in adj.get(node, []):
            nxt = edge["to"]
            zone_codes = edge.get("zone_codes", [])
            traversable = all(
                (checks_by_code.get(code) is not None)
                and (checks_by_code[code]["status"] in (PASS, NA))
                for code in zone_codes
            )
            if traversable and nxt not in visited:
                visited.add(nxt)
                queue.append((nxt, path + [nxt]))

    # Collect all blockers & unknowns referenced on the route for transparent diagnostics
    all_codes: list[str] = []
    for edge in edges:
        for c in edge.get("zone_codes", []):
            if c not in all_codes:
                all_codes.append(c)

    blockers = [
        checks_by_code[c]
        for c in all_codes
        if c in checks_by_code and checks_by_code[c]["status"] == BLOCKER
    ]
    unknowns = [
        checks_by_code[c]
        for c in all_codes
        if c in checks_by_code and checks_by_code[c]["status"] == UNKNOWN
    ]

    if reachable and not blockers and not unknowns:
        status = PASS
        viable = True
        explanation = f"All constraints along {' → '.join(reachable_path)} are verified PASS/N/A."
    elif blockers:
        status = BLOCKER
        viable = False
        b_codes = ", ".join(b["feature_code"] for b in blockers)
        explanation = f"Route blocked at confirmed bottleneck(s): {b_codes}."
    else:
        status = UNKNOWN
        viable = False
        u_codes = ", ".join(u["feature_code"] for u in unknowns) or "unmapped segment"
        explanation = f"Route cannot be cleared until unverified segment(s) are confirmed: {u_codes}."

    return {
        "route_id": route_def["id"],
        "route_name": route_def["name"],
        "route_type": route_def["type"],
        "description": route_def["description"],
        "status": status,
        "viable": viable,
        "reachable_path": reachable_path if reachable else [],
        "blocker_codes": [b["feature_code"] for b in blockers],
        "unknown_codes": [u["feature_code"] for u in unknowns],
        "explanation": explanation,
    }


def compute_overall_readiness(passed: int, blockers: int, unknowns: int) -> dict[str, Any]:
    applicable_total = passed + blockers + unknowns
    if blockers > 0:
        state = BLOCKED
    elif unknowns > 0:
        state = NEEDS_VERIFICATION
    else:
        state = READY

    pass_pct = round((passed / applicable_total) * 100, 1) if applicable_total > 0 else 0.0
    return {
        "state": state,
        "pass_percentage": pass_pct,
        "calculation_note": (
            f"{passed} PASS ÷ {applicable_total} applicable checks (PASS + BLOCKER + UNKNOWN; N/A excluded)."
        ),
    }


def build_recommendations(
    checks: list[dict[str, Any]],
    route_findings: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Generate prioritized retrofit and verification recommendations directly from evaluation results.

    Never invents construction cost estimates or vendor quotations.
    """
    recs: list[dict[str, Any]] = []
    has_viable_alt = any(
        rf["route_type"] == "alternate" and any(pr["viable"] for pr in rf["per_robot"])
        for rf in route_findings
    )

    for c in checks:
        if c["status"] == BLOCKER:
            extra = (
                " An independently verified alternate route exists for eligible robots."
                if has_viable_alt and c["feature_type"] == "doorway"
                else ""
            )
            recs.append(
                {
                    "id": f"rec-{c['robot_id']}-{c['feature_id']}",
                    "priority": "HIGH",
                    "feature_id": c["feature_id"],
                    "feature_code": c["feature_code"],
                    "feature_name": c["feature_name"],
                    "robot_id": c["robot_id"],
                    "robot_name": c["robot_name"],
                    "current_condition": f"{c['measured']}{c['unit'] if c['unit'] != 'signal' else ''}",
                    "required_condition": f"{c['required']}{c['unit'] if isinstance(c['required'], (int, float)) else ''}",
                    "recommended_action": f"{c['corrective_action']}{extra}",
                    "expected_improvement": f"Resolves confirmed BLOCKER for {c['robot_name']} ({c['diff_label']}).",
                }
            )
        elif c["status"] == UNKNOWN:
            recs.append(
                {
                    "id": f"rec-{c['robot_id']}-{c['feature_id']}",
                    "priority": "MEDIUM",
                    "feature_id": c["feature_id"],
                    "feature_code": c["feature_code"],
                    "feature_name": c["feature_name"],
                    "robot_id": c["robot_id"],
                    "robot_name": c["robot_name"],
                    "current_condition": "Unverified / UNKNOWN",
                    "required_condition": f"{c['required']}{c['unit'] if isinstance(c['required'], (int, float)) else ''}",
                    "recommended_action": c["corrective_action"] or f"Verify {c['feature_name']} on site.",
                    "expected_improvement": f"Removes UNKNOWN status and unlocks final PASS/BLOCKER verdict for {c['robot_name']}.",
                }
            )

    recs.sort(key=lambda r: (0 if r["priority"] == "HIGH" else 1, r["feature_code"], r["robot_name"]))
    return recs


def evaluate_project_for_robots(
    project: Project,
    zones: list[Zone],
    robots: list[RobotProfile],
) -> dict[str, Any]:
    """Run the complete authoritative backend evaluation across selected robots and project zones."""
    all_checks: list[dict[str, Any]] = []
    by_robot: dict[str, dict[str, Any]] = {}
    by_feature: dict[str, dict[str, Any]] = {}

    route_defs = FACILITY_ROUTE_GRAPHS.get(project.blueprint_template) or FACILITY_ROUTE_GRAPHS.get(project.id)
    if not route_defs:
        # Custom projects without predefined graph edges: build a linear fallback only from present zones
        codes = [z.code or z.name[:3].upper() for z in zones]
        route_defs = (
            [
                {
                    "id": "route-custom-seq",
                    "name": "Project Spatial Check Sequence",
                    "type": "primary",
                    "description": "Sequential evaluation of all mapped project features.",
                    "start": codes[0],
                    "goal": codes[-1],
                    "nodes": codes,
                    "edges": [
                        {"from": codes[i], "to": codes[i + 1], "zone_codes": [codes[i], codes[i + 1]]}
                        for i in range(len(codes) - 1)
                    ] if len(codes) > 1 else [],
                }
            ]
            if codes
            else []
        )

    for robot in robots:
        r_checks = [evaluate_zone_for_robot(z, robot) for z in zones]
        passed = sum(1 for c in r_checks if c["status"] == PASS)
        blockers = sum(1 for c in r_checks if c["status"] == BLOCKER)
        unknowns = sum(1 for c in r_checks if c["status"] == UNKNOWN)
        na = sum(1 for c in r_checks if c["status"] == NA)

        readiness = compute_overall_readiness(passed, blockers, unknowns)
        by_robot[robot.id] = {
            "robot_id": robot.id,
            "robot_name": robot.name,
            "required_clearance_cm": robot.required_clearance_cm,
            "physical_width_cm": robot.physical_width_cm,
            "maximum_slope_degrees": robot.maximum_slope_degrees,
            "wifi_required": robot.wifi_required,
            "overall_status": readiness["state"],
            "pass_percentage": readiness["pass_percentage"],
            "calculation_note": readiness["calculation_note"],
            "counts": {
                "passed": passed,
                "blockers": blockers,
                "unknowns": unknowns,
                "na": na,
                "applicable_total": passed + blockers + unknowns,
                "total": len(r_checks),
            },
            "checks": r_checks,
        }
        all_checks.extend(r_checks)

    for z in zones:
        f_checks = [c for c in all_checks if c["feature_id"] == z.id]
        if any(c["status"] == BLOCKER for c in f_checks):
            worst = BLOCKER
        elif any(c["status"] == UNKNOWN for c in f_checks):
            worst = UNKNOWN
        elif f_checks and all(c["status"] == NA for c in f_checks):
            worst = NA
        elif f_checks:
            worst = PASS
        else:
            worst = UNKNOWN
        by_feature[z.id] = {
            "feature_id": z.id,
            "feature_code": z.code or z.name[:3].upper(),
            "worst_status": worst,
            "checks": f_checks,
        }

    # Route intelligence via BFS
    route_findings: list[dict[str, Any]] = []
    for rdef in route_defs:
        per_robot = []
        for robot in robots:
            checks_by_code = {c["feature_code"]: c for c in by_robot[robot.id]["checks"]}
            rf = _evaluate_route_bfs(rdef, checks_by_code)
            per_robot.append({"robot_id": robot.id, "robot_name": robot.name, **rf})
        route_findings.append(
            {
                "route_id": rdef["id"],
                "route_name": rdef["name"],
                "route_type": rdef["type"],
                "description": rdef["description"],
                "per_robot": per_robot,
            }
        )

    total_passed = sum(1 for c in all_checks if c["status"] == PASS)
    total_blockers = sum(1 for c in all_checks if c["status"] == BLOCKER)
    total_unknowns = sum(1 for c in all_checks if c["status"] == UNKNOWN)
    total_na = sum(1 for c in all_checks if c["status"] == NA)
    overall = compute_overall_readiness(total_passed, total_blockers, total_unknowns)

    recommendations = build_recommendations(all_checks, route_findings)

    return {
        "evaluated_at": datetime.now(timezone.utc).isoformat(),
        "project_id": project.id,
        "project_name": project.name,
        "disclaimer": (
            "Authoritative backend demonstration rules engine. "
            "Robot specifications are illustrative demo profiles; this is not formal safety certification."
        ),
        "overall_readiness": overall,
        "totals": {
            "passed": total_passed,
            "blockers": total_blockers,
            "unknowns": total_unknowns,
            "na": total_na,
            "applicable_total": total_passed + total_blockers + total_unknowns,
            "total_checks": len(all_checks),
        },
        "by_robot": by_robot,
        "by_feature": by_feature,
        "checks": all_checks,
        "route_findings": route_findings,
        "recommendations": recommendations,
    }
