import { apiRequest } from './api';

export async function listAssessments(projectId) {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/assessments`);
}

export async function createPendingAssessment(projectId, robotId, resultData = {}) {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/assessments`, {
    method: 'POST',
    body: JSON.stringify({
      robot_id: robotId,
      result_data: resultData,
    }),
  });
}

export async function runBackendEvaluation(projectId, robotIds) {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/evaluate`, {
    method: 'POST',
    body: JSON.stringify({ robot_ids: robotIds }),
  });
}

export async function requestSimulationPlan(projectId, robotId, wifiScenario, endpoints = {}) {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/simulation/plan`, {
    method: 'POST',
    body: JSON.stringify({ robot_id: robotId, wifi_scenario: wifiScenario, ...endpoints }),
  });
}

export function getNavigationGraph(projectId) {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/navigation-graph`);
}

export function saveNavigationGraph(projectId, graph) {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/navigation-graph`, {
    method: 'PUT', body: JSON.stringify(graph),
  });
}

export function requestNavigationScene(projectId, robotId, wifiScenario = 'project') {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/simulation/scene`, {
    method: 'POST', body: JSON.stringify({ robot_id: robotId, wifi_scenario: wifiScenario }),
  });
}

export async function getLatestBackendReport(projectId) {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/report`);
}

/**
 * Adapt authoritative backend evaluation response into the shape consumed by
 * Sidebar, FloorPlanCanvas, MatchScreen, and ReportScreen.
 */
export function adaptBackendEvaluation(raw, facility, robots) {
  if (!raw) return null;

  const mapCheck = (c) => ({
    featureId: c.feature_id,
    featureCode: c.feature_code,
    featureName: c.feature_name,
    featureType: c.feature_type,
    zone: c.zone_label || '',
    robotId: c.robot_id,
    robotName: c.robot_name,
    status: c.status,
    measured: c.measured,
    estimated: c.estimated,
    required: c.required,
    diff: c.delta,
    diffLabel: c.diff_label,
    unit: c.unit,
    humanVerified: c.human_verified,
    ruleType: c.rule_type,
    reason: c.reason,
    correctiveAction: c.corrective_action,
  });

  const checks = (raw.checks || []).map(mapCheck);
  const byRobot = {};
  Object.entries(raw.by_robot || {}).forEach(([rid, rData]) => {
    const robotObj = robots.find((r) => r.id === rid) || {
      id: rid,
      name: rData.robot_name,
      clearanceCm: rData.required_clearance_cm,
      maxSlopeDeg: rData.maximum_slope_degrees,
      wifiRequired: rData.wifi_required,
    };
    byRobot[rid] = {
      robot: robotObj,
      overallStatus: ({ READY: 'PASS', BLOCKED: 'BLOCKER', 'NEEDS VERIFICATION': 'UNKNOWN' })[rData.overall_status] || 'UNKNOWN',
      passPercentage: rData.pass_percentage,
      calculationNote: rData.calculation_note,
      counts: rData.counts,
      checks: (rData.checks || []).map(mapCheck),
    };
  });

  const byFeature = {};
  Object.entries(raw.by_feature || {}).forEach(([fid, fData]) => {
    byFeature[fid] = {
      feature: facility?.features?.find((f) => f.id === fid) || null,
      worstStatus: fData.worst_status,
      checks: (fData.checks || []).map(mapCheck),
    };
  });

  const suggestions = (raw.recommendations || []).map((rec) => ({
    id: rec.id,
    priority: rec.priority,
    category: rec.priority === 'HIGH' ? 'Compatibility Action' : 'Field Verification',
    featureCode: rec.feature_code,
    featureName: rec.feature_name,
    affectedRobots: rec.robot_name,
    estimatedCost: 'Quote pending site survey',
    effort: rec.priority === 'HIGH' ? 'Retrofit / Bypass' : 'Verification check',
    action: rec.recommended_action,
    rationale: rec.expected_improvement,
  }));

  const routeFindings = (raw.route_findings || []).map((rf) => ({
    route: {
      id: rf.route_id,
      name: rf.route_name,
      type: rf.route_type,
      description: rf.description,
    },
    perRobot: (rf.per_robot || []).map((pr) => ({
      robot: robots.find((r) => r.id === pr.robot_id) || { id: pr.robot_id, name: pr.robot_name },
      status: pr.status,
      viable: pr.viable,
      explanation: pr.explanation,
      blockers: (pr.blocker_codes || []).map((code) => ({ featureCode: code })),
      unknowns: (pr.unknown_codes || []).map((code) => ({ featureCode: code })),
      checkedCount: (pr.reachable_path || []).length,
    })),
  }));

  return {
    source: 'backend',
    evaluatedAt: raw.evaluated_at,
    assessmentIds: raw.assessment_ids || (raw.assessment_id ? [raw.assessment_id] : []),
    overallReadiness: raw.overall_readiness,
    totals: { ...raw.totals, totalChecks: raw.totals?.total_checks },
    byRobot,
    byFeature,
    checks,
    routeFindings,
    suggestions,
    raw,
  };
}
