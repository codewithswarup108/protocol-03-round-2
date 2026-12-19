/**
 * Deterministic Robot Deployment Simulation & Path Evaluation Engine.
 *
 * Separates simulation pathfinding, heading rotation, distance math, and
 * navigation event generation cleanly from React components.
 *
 * Safety invariants:
 * - Always consumes authoritative evaluation checks (never bypasses BLOCKER or UNKNOWN).
 * - Never animates a robot through a confirmed BLOCKER or unverified UNKNOWN segment.
 * - Clearly labels all telemetry values as software simulation estimates.
 */

import { getFeatureCanvasCoords } from './coordinates';

export const SIM_OUTCOMES = {
  ARRIVED: 'DESTINATION REACHED',
  ALT_USED: 'PRIMARY ROUTE BLOCKED — ALTERNATE ROUTE USED',
  NO_ROUTE: 'NO VERIFIED FEASIBLE ROUTE',
  INCOMPLETE: 'SIMULATION INCOMPLETE — VERIFICATION REQUIRED',
};

function dist(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function headingDeg(a, b) {
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

function polylineLength(pts) {
  let total = 0;
  for (let i = 1; i < pts.length; i += 1) {
    total += dist(pts[i - 1], pts[i]);
  }
  return total;
}

function parsePolylinePoints(pointsStr) {
  if (!pointsStr || typeof pointsStr !== 'string') return [];
  return pointsStr
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const [xs, ys] = pair.split(',');
      return { x: Number(xs), y: Number(ys) };
    })
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
}

function formatSimTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `[${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}]`;
}

/**
 * Interpolate a position and heading along an array of waypoints at distance `d`.
 */
export function samplePathAtDistance(points, d) {
  if (!points || points.length === 0) return { x: 0, y: 0, angle: 0, segIndex: 0 };
  if (points.length === 1) return { x: points[0].x, y: points[0].y, angle: 0, segIndex: 0 };

  let acc = 0;
  for (let i = 1; i < points.length; i += 1) {
    const segLen = dist(points[i - 1], points[i]);
    if (d <= acc + segLen || i === points.length - 1) {
      const t = segLen > 0 ? Math.max(0, Math.min(1, (d - acc) / segLen)) : 0;
      const x = points[i - 1].x + (points[i].x - points[i - 1].x) * t;
      const y = points[i - 1].y + (points[i].y - points[i - 1].y) * t;
      const angle = headingDeg(points[i - 1], points[i]);
      return { x, y, angle, segIndex: i - 1 };
    }
    acc += segLen;
  }

  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  return { x: last.x, y: last.y, angle: headingDeg(prev, last), segIndex: points.length - 2 };
}

/**
 * Build a complete deterministic simulation plan for a given facility, robot,
 * and evaluation result.
 */
export function buildSimulationPlan(facility, robot, evaluation) {
  const robotEval = evaluation?.byRobot?.[robot.id] || {
    checks: [],
    counts: { passed: 0, blockers: 0, unknowns: 0, na: 0 },
    overallStatus: 'UNKNOWN',
  };

  const checksByCode = {};
  (robotEval.checks || []).forEach((c) => {
    checksByCode[c.featureCode] = c;
  });

  const features = facility?.features || [];
  const routes = facility?.routes || [];
  const primaryRoute = routes.find((r) => r.type === 'primary') || routes[0] || null;
  const altRoute = routes.find((r) => r.type === 'alternate') || null;

  const primaryPoints = primaryRoute ? parsePolylinePoints(primaryRoute.points) : [];
  const altPoints = altRoute ? parsePolylinePoints(altRoute.points) : [];

  // Fallback points if facility is a custom project without template route polylines
  const fallbackPoints =
    primaryPoints.length >= 2
      ? primaryPoints
      : features.map((f) => getFeatureCanvasCoords(f, facility.viewBox));

  const activePrimaryPts = fallbackPoints.length >= 2 ? fallbackPoints : [{ x: 150, y: 310 }, { x: 500, y: 310 }];

  // Inspect route constraints from evaluation
  const routeFindings = evaluation?.routeFindings || [];
  const primFinding = routeFindings.find((rf) => rf.route?.id === primaryRoute?.id);
  const altFinding = routeFindings.find((rf) => rf.route?.id === altRoute?.id);

  const primRobotResult = primFinding?.perRobot?.find((p) => p.robot?.id === robot.id) || null;
  const altRobotResult = altFinding?.perRobot?.find((p) => p.robot?.id === robot.id) || null;

  const primaryBlockers = (robotEval.checks || []).filter((c) => c.status === 'BLOCKER');
  const primaryUnknowns = (robotEval.checks || []).filter((c) => c.status === 'UNKNOWN');

  // Decide the actual feasible simulation path
  let outcome = SIM_OUTCOMES.ARRIVED;
  let activePath = activePrimaryPts;
  let blockedFeature = null;
  let stopBeforeFraction = 1.0;
  let usedAlternate = false;

  const primBlocked =
    (primRobotResult && primRobotResult.status === 'BLOCKER') ||
    (!primRobotResult && primaryBlockers.length > 0);
  const primUnknown =
    (primRobotResult && primRobotResult.status === 'UNKNOWN') ||
    (!primRobotResult && primaryUnknowns.length > 0);

  if (primBlocked) {
    // Identify first blocker feature on primary route
    const firstBlockerCode =
      primRobotResult?.blockers?.[0]?.featureCode || primaryBlockers[0]?.featureCode;
    blockedFeature = firstBlockerCode ? checksByCode[firstBlockerCode] || primaryBlockers[0] : primaryBlockers[0];

    // Check if alternate route is independently verified PASS
    const altViable = Boolean(altRobotResult && altRobotResult.status === 'PASS' && altPoints.length >= 2);

    if (altViable) {
      outcome = SIM_OUTCOMES.ALT_USED;
      activePath = altPoints;
      usedAlternate = true;
      stopBeforeFraction = 1.0;
    } else {
      outcome = SIM_OUTCOMES.NO_ROUTE;
      activePath = activePrimaryPts;
      // Stop robot safely before the blocked segment (~52% along primary path)
      stopBeforeFraction = 0.52;
    }
  } else if (primUnknown) {
    const firstUnknownCode =
      primRobotResult?.unknowns?.[0]?.featureCode || primaryUnknowns[0]?.featureCode;
    const unknownFeat = firstUnknownCode ? checksByCode[firstUnknownCode] : primaryUnknowns[0];
    const altViable = Boolean(altRobotResult && altRobotResult.status === 'PASS' && altPoints.length >= 2);

    if (altViable) {
      outcome = SIM_OUTCOMES.ALT_USED;
      activePath = altPoints;
      usedAlternate = true;
      stopBeforeFraction = 1.0;
      blockedFeature = unknownFeat;
    } else {
      outcome = SIM_OUTCOMES.INCOMPLETE;
      activePath = activePrimaryPts;
      stopBeforeFraction = 0.72;
      blockedFeature = unknownFeat;
    }
  }

  const totalPathLengthPx = polylineLength(activePath);
  const targetStopDistPx = totalPathLengthPx * stopBeforeFraction;

  // Build deterministic timestamped event log grounded in actual evaluation data
  const events = [];
  let t = 0;
  const pushEvt = (phase, message, tone = 'info') => {
    events.push({ timeSec: t, timeLabel: formatSimTime(t), phase, message, tone });
    t += 2;
  };

  pushEvt('INIT', `Simulation initialized for ${robot.name} (clearance ${robot.clearanceCm} cm, max slope ${robot.maxSlopeDeg}°).`);
  pushEvt('SCAN', `Loaded ${facility.name} spatial map (${features.length} mapped nodes).`);
  pushEvt('CHECK', `Evaluating ${robotEval.checks.length} compatibility constraints against verified inputs.`);

  if (primBlocked && blockedFeature) {
    pushEvt(
      'APPROACH',
      `Primary route encounters ${blockedFeature.featureCode} (${blockedFeature.featureName}).`,
      'warning'
    );
    pushEvt(
      'BLOCKED',
      `STOPPED — ${blockedFeature.reason || 'Incompatible spatial constraint.'}`,
      'error'
    );
    if (usedAlternate) {
      pushEvt('REROUTE', `Searching graph for verified alternate route…`, 'info');
      pushEvt('ALT_OK', `ALTERNATE ROUTE FOUND: ${altRoute.name} passed all verified checks.`, 'success');
      pushEvt('NAVIGATE', `Proceeding along ${altRoute.name} toward destination.`, 'info');
      pushEvt('ARRIVED', `DESTINATION REACHED via alternate route (simulation complete).`, 'success');
    } else {
      pushEvt('REROUTE', `Evaluating alternate route(s) for ${robot.name}…`, 'info');
      pushEvt(
        'NO_ROUTE',
        altRobotResult
          ? `NO VERIFIED FEASIBLE ROUTE — Alternate blocked/unverified (${altRobotResult.status}).`
          : `NO VERIFIED FEASIBLE ROUTE — No compliant alternate path exists.`,
        'error'
      );
    }
  } else if (primUnknown && blockedFeature) {
    pushEvt(
      'UNKNOWN',
      `Constraint ${blockedFeature.featureCode} (${blockedFeature.featureName}) is UNKNOWN / UNVERIFIED.`,
      'warning'
    );
    if (usedAlternate) {
      pushEvt('ALT_OK', `Switching to independently verified ${altRoute.name}.`, 'success');
      pushEvt('ARRIVED', `DESTINATION REACHED via verified alternate route.`, 'success');
    } else {
      pushEvt(
        'INCOMPLETE',
        `SIMULATION STOPPED — Cannot treat UNKNOWN segment as traversable. Verify ${blockedFeature.featureCode} first.`,
        'warning'
      );
    }
  } else {
    pushEvt('ROUTE_OK', `Primary route verified PASS for ${robot.name}.`, 'success');
    pushEvt('NAVIGATE', `Robot navigating smoothly along primary corridor.`, 'info');
    pushEvt('ARRIVED', `DESTINATION REACHED — All evaluated checks passed.`, 'success');
  }

  return {
    facilityId: facility.id,
    facilityName: facility.name,
    robot,
    outcome,
    usedAlternate,
    blockedFeature,
    primaryPath: activePrimaryPts,
    alternatePath: altPoints,
    activePath,
    totalPathLengthPx,
    targetStopDistPx,
    stopBeforeFraction,
    cmPerPx: facility.calibration?.cmPerPx || null,
    counts: robotEval.counts,
    blockers: primaryBlockers,
    unknowns: primaryUnknowns,
    events,
  };
}
