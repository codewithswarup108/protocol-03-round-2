/**
 * Deterministic Frontend Demonstration Rules Engine.
 * IMPORTANT: Phase 1 UI/UX demonstration only — no backend or real AI integration.
 *
 * Core safety invariants:
 * 1. Unverified properties (!prop.humanVerified) are NEVER treated as PASS.
 * 2. Unknown Wi-Fi coverage yields UNKNOWN for Wi-Fi-dependent robots and N/A for offline robots.
 * 3. Every result derives dynamically from the live React state.
 */

export const STATUS = {
  PASS: 'PASS',
  BLOCKER: 'BLOCKER',
  UNKNOWN: 'UNKNOWN',
  NA: 'N/A',
};

/**
 * Returns the primary rule-bearing property key for a feature.
 */
export function getPrimaryPropertyKey(feature) {
  if (!feature?.properties) return null;
  const entries = Object.entries(feature.properties);
  const ruleEntry = entries.find(([, prop]) => prop.ruleKey && prop.ruleKey !== 'informational');
  return ruleEntry ? ruleEntry[0] : entries[0]?.[0] || null;
}

/**
 * Checks verification progress across all features & individual properties.
 */
export function getVerificationStats(features = []) {
  let totalProperties = 0;
  let verifiedProperties = 0;
  let totalRuleProperties = 0;
  let verifiedRuleProperties = 0;
  let fullyVerifiedFeatures = 0;

  features.forEach((f) => {
    const props = Object.values(f.properties || {});
    const ruleProps = props.filter((p) => p.ruleKey && p.ruleKey !== 'informational');
    totalProperties += props.length;
    verifiedProperties += props.filter((p) => p.humanVerified).length;
    totalRuleProperties += ruleProps.length;
    verifiedRuleProperties += ruleProps.filter((p) => p.humanVerified).length;
    const allRuleVerified = ruleProps.length > 0 && ruleProps.every((p) => p.humanVerified);
    if (allRuleVerified) fullyVerifiedFeatures += 1;
  });

  const remainingFeatures = Math.max(0, features.length - fullyVerifiedFeatures);
  const progressPct =
    totalRuleProperties === 0 ? 0 : Math.round((verifiedRuleProperties / totalRuleProperties) * 100);

  return {
    totalFeatures: features.length,
    verifiedFeatures: fullyVerifiedFeatures,
    remainingFeatures,
    totalProperties,
    verifiedProperties,
    totalRuleProperties,
    verifiedRuleProperties,
    remainingProperties: Math.max(0, totalProperties - verifiedProperties),
    progressPct,
  };
}

/**
 * Evaluate a single spatial feature against a single robot profile.
 */
export function evaluateFeatureForRobot(feature, robot) {
  const primaryKey = getPrimaryPropertyKey(feature);
  const prop = primaryKey ? feature.properties[primaryKey] : null;

  if (!prop) {
    return {
      featureId: feature.id,
      featureCode: feature.code,
      featureName: feature.name,
      featureType: feature.type,
      zone: feature.zone,
      robotId: robot.id,
      robotName: robot.name,
      status: STATUS.UNKNOWN,
      measured: null,
      estimated: null,
      required: null,
      diff: null,
      diffLabel: '—',
      unit: feature.unit || '',
      humanVerified: false,
      ruleType: 'none',
      reason: 'No measurable property defined.',
    };
  }

  // Case 1: Wi-Fi / Connectivity Rule
  if (prop.ruleKey === 'wifiRequired') {
    if (!robot.wifiRequired) {
      return {
        featureId: feature.id,
        featureCode: feature.code,
        featureName: feature.name,
        featureType: feature.type,
        zone: feature.zone,
        robotId: robot.id,
        robotName: robot.name,
        status: STATUS.NA,
        measured: prop.humanVerified ? prop.verified : prop.estimated,
        estimated: prop.estimated,
        required: 'Not required',
        diff: null,
        diffLabel: 'N/A',
        unit: 'signal',
        humanVerified: prop.humanVerified,
        ruleType: 'wifi',
        reason: `${robot.name} operates offline without active Wi-Fi.`,
      };
    }

    const value = prop.humanVerified ? prop.verified : 'unknown';
    if (!prop.humanVerified || !value || value === 'unknown') {
      return {
        featureId: feature.id,
        featureCode: feature.code,
        featureName: feature.name,
        featureType: feature.type,
        zone: feature.zone,
        robotId: robot.id,
        robotName: robot.name,
        status: STATUS.UNKNOWN,
        measured: value || 'unknown',
        estimated: prop.estimated,
        required: 'Available',
        diff: null,
        diffLabel: 'Unverified',
        unit: 'signal',
        humanVerified: prop.humanVerified,
        ruleType: 'wifi',
        reason: prop.humanVerified
          ? 'Coverage marked Unknown during field check — cannot pass.'
          : 'Unverified Wi-Fi status — excluded from PASS until confirmed.',
      };
    }

    if (value === 'available') {
      return {
        featureId: feature.id,
        featureCode: feature.code,
        featureName: feature.name,
        featureType: feature.type,
        zone: feature.zone,
        robotId: robot.id,
        robotName: robot.name,
        status: STATUS.PASS,
        measured: 'available',
        estimated: prop.estimated,
        required: 'Available',
        diff: 0,
        diffLabel: 'Verified OK',
        unit: 'signal',
        humanVerified: true,
        ruleType: 'wifi',
        reason: 'Verified active Wi-Fi signal meets telemetry requirement.',
      };
    }

    return {
      featureId: feature.id,
      featureCode: feature.code,
      featureName: feature.name,
      featureType: feature.type,
      zone: feature.zone,
      robotId: robot.id,
      robotName: robot.name,
      status: STATUS.BLOCKER,
      measured: 'missing',
      estimated: prop.estimated,
      required: 'Available',
      diff: -1,
      diffLabel: 'Signal Gap',
      unit: 'signal',
      humanVerified: true,
      ruleType: 'wifi',
      reason: `${robot.name} requires continuous Wi-Fi; coverage confirmed missing.`,
    };
  }

  // Case 2: Clearance / Width Rule (cm)
  if (prop.ruleKey === 'clearanceCm') {
    const required = robot.clearanceCm;
    const rawVal = prop.humanVerified ? prop.verified : prop.estimated;
    const measured = rawVal !== null && rawVal !== undefined && rawVal !== '' ? Number(rawVal) : null;

    if (!prop.humanVerified || measured === null || Number.isNaN(measured)) {
      return {
        featureId: feature.id,
        featureCode: feature.code,
        featureName: feature.name,
        featureType: feature.type,
        zone: feature.zone,
        robotId: robot.id,
        robotName: robot.name,
        status: STATUS.UNKNOWN,
        measured: prop.verified !== null && prop.verified !== undefined ? Number(prop.verified) : null,
        estimated: prop.estimated !== null && prop.estimated !== undefined ? Number(prop.estimated) : null,
        required,
        diff: measured !== null ? measured - required : null,
        diffLabel: 'Unverified',
        unit: 'cm',
        humanVerified: false,
        ruleType: 'clearance',
        reason: 'AI estimate only — excluded from PASS until human confirmed.',
      };
    }

    const diff = Number((measured - required).toFixed(1));
    const passed = diff >= 0;
    const diffLabel = `${diff > 0 ? '+' : ''}${diff} cm`;

    return {
      featureId: feature.id,
      featureCode: feature.code,
      featureName: feature.name,
      featureType: feature.type,
      zone: feature.zone,
      robotId: robot.id,
      robotName: robot.name,
      status: passed ? STATUS.PASS : STATUS.BLOCKER,
      measured,
      estimated: prop.estimated,
      required,
      diff,
      diffLabel,
      unit: 'cm',
      humanVerified: true,
      ruleType: 'clearance',
      reason: passed
        ? `${measured} cm ≥ ${required} cm required (${diffLabel} margin).`
        : `${measured} cm < ${required} cm required (${diffLabel} deficit).`,
    };
  }

  // Case 3: Slope / Ramp Rule (°)
  if (prop.ruleKey === 'maxSlopeDeg') {
    const required = robot.maxSlopeDeg;
    const rawVal = prop.humanVerified ? prop.verified : prop.estimated;
    const measured = rawVal !== null && rawVal !== undefined && rawVal !== '' ? Number(rawVal) : null;

    if (!prop.humanVerified || measured === null || Number.isNaN(measured)) {
      return {
        featureId: feature.id,
        featureCode: feature.code,
        featureName: feature.name,
        featureType: feature.type,
        zone: feature.zone,
        robotId: robot.id,
        robotName: robot.name,
        status: STATUS.UNKNOWN,
        measured: prop.verified !== null && prop.verified !== undefined ? Number(prop.verified) : null,
        estimated: prop.estimated !== null && prop.estimated !== undefined ? Number(prop.estimated) : null,
        required,
        diff: measured !== null ? Number((required - measured).toFixed(1)) : null,
        diffLabel: 'Unverified',
        unit: '°',
        humanVerified: false,
        ruleType: 'slope',
        reason: 'AI estimate only — slope angle excluded from PASS until verified.',
      };
    }

    // Positive headroom if measured <= required; negative if steeper than max
    const margin = Number((required - measured).toFixed(1));
    const passed = measured <= required;
    const diffLabel = passed
      ? `${margin.toFixed(1)}° margin`
      : `+${Math.abs(margin).toFixed(1)}° over`;

    return {
      featureId: feature.id,
      featureCode: feature.code,
      featureName: feature.name,
      featureType: feature.type,
      zone: feature.zone,
      robotId: robot.id,
      robotName: robot.name,
      status: passed ? STATUS.PASS : STATUS.BLOCKER,
      measured,
      estimated: prop.estimated,
      required,
      diff: margin,
      diffLabel,
      unit: '°',
      humanVerified: true,
      ruleType: 'slope',
      reason: passed
        ? `${measured}° ≤ ${required}° max incline (${margin.toFixed(1)}° margin).`
        : `${measured}° > ${required}° max incline (+${Math.abs(margin).toFixed(1)}° exceeds limit).`,
    };
  }

  return {
    featureId: feature.id,
    featureCode: feature.code,
    featureName: feature.name,
    featureType: feature.type,
    zone: feature.zone,
    robotId: robot.id,
    robotName: robot.name,
    status: STATUS.NA,
    measured: prop.verified ?? prop.estimated,
    estimated: prop.estimated,
    required: 'Info only',
    diff: null,
    diffLabel: 'Info',
    unit: prop.unit || '',
    humanVerified: prop.humanVerified,
    ruleType: 'info',
    reason: 'Informational spatial property (non-blocking).',
  };
}

/**
 * Evaluate the complete compatibility matrix across selected robots and all facility features.
 */
export function runCompatibilityEvaluation(facility, selectedRobots) {
  const features = facility?.features || [];
  const checks = [];
  const byRobot = {};
  const byFeature = {};

  selectedRobots.forEach((robot) => {
    const robotChecks = features.map((feature) => evaluateFeatureForRobot(feature, robot));
    const passed = robotChecks.filter((c) => c.status === STATUS.PASS).length;
    const blockers = robotChecks.filter((c) => c.status === STATUS.BLOCKER).length;
    const unknowns = robotChecks.filter((c) => c.status === STATUS.UNKNOWN).length;
    const na = robotChecks.filter((c) => c.status === STATUS.NA).length;

    let overallStatus = STATUS.PASS;
    if (blockers > 0) overallStatus = STATUS.BLOCKER;
    else if (unknowns > 0) overallStatus = STATUS.UNKNOWN;

    byRobot[robot.id] = {
      robot,
      checks: robotChecks,
      counts: { passed, blockers, unknowns, na, total: robotChecks.length },
      overallStatus,
    };

    checks.push(...robotChecks);
  });

  features.forEach((feature) => {
    const fChecks = checks.filter((c) => c.featureId === feature.id);
    const hasBlocker = fChecks.some((c) => c.status === STATUS.BLOCKER);
    const hasUnknown = fChecks.some((c) => c.status === STATUS.UNKNOWN);
    const allNA = fChecks.length > 0 && fChecks.every((c) => c.status === STATUS.NA);

    let worstStatus = STATUS.UNKNOWN;
    if (fChecks.length === 0) {
      const pk = getPrimaryPropertyKey(feature);
      worstStatus = pk && feature.properties[pk]?.humanVerified ? STATUS.PASS : STATUS.UNKNOWN;
    } else if (hasBlocker) {
      worstStatus = STATUS.BLOCKER;
    } else if (hasUnknown) {
      worstStatus = STATUS.UNKNOWN;
    } else if (allNA) {
      worstStatus = STATUS.NA;
    } else {
      worstStatus = STATUS.PASS;
    }

    byFeature[feature.id] = {
      feature,
      checks: fChecks,
      worstStatus,
    };
  });

  const totals = {
    passed: checks.filter((c) => c.status === STATUS.PASS).length,
    blockers: checks.filter((c) => c.status === STATUS.BLOCKER).length,
    unknowns: checks.filter((c) => c.status === STATUS.UNKNOWN).length,
    na: checks.filter((c) => c.status === STATUS.NA).length,
    totalChecks: checks.length,
  };

  // Generate prioritized retrofit suggestions dynamically from BLOCKER and UNKNOWN findings
  const suggestions = buildRetrofitSuggestions(features, byFeature, facility);

  // Route viability analysis
  const routeFindings = (facility?.routes || []).map((route) => {
    const perRobot = selectedRobots.map((robot) => {
      const routeChecks = (route.featureIds || [])
        .map((fid) => byRobot[robot.id]?.checks.find((c) => c.featureId === fid))
        .filter(Boolean);
      const blockers = routeChecks.filter((c) => c.status === STATUS.BLOCKER);
      const unknowns = routeChecks.filter((c) => c.status === STATUS.UNKNOWN);
      let status = STATUS.PASS;
      if (blockers.length > 0) status = STATUS.BLOCKER;
      else if (unknowns.length > 0) status = STATUS.UNKNOWN;
      return { robot, status, blockers, unknowns, checkedCount: routeChecks.length };
    });
    return { route, perRobot };
  });

  return {
    checks,
    byRobot,
    byFeature,
    totals,
    suggestions,
    routeFindings,
  };
}

function buildRetrofitSuggestions(features, byFeature, facility) {
  const suggestions = [];
  const hasAltRoute = (facility?.routes || []).some((r) => r.type === 'alternate');

  features.forEach((feature) => {
    const entry = byFeature[feature.id];
    if (!entry) return;
    const blockers = entry.checks.filter((c) => c.status === STATUS.BLOCKER);
    const unknowns = entry.checks.filter((c) => c.status === STATUS.UNKNOWN);

    if (blockers.length > 0) {
      const maxReq = Math.max(
        ...blockers.map((b) => (typeof b.required === 'number' ? b.required : 0))
      );
      const affectedNames = blockers.map((b) => b.robotName).join(', ');
      if (feature.type === 'doorway') {
        suggestions.push({
          id: `sug-${feature.id}`,
          priority: 'HIGH',
          category: 'Structural Retrofit',
          featureCode: feature.code,
          featureName: feature.name,
          affectedRobots: affectedNames,
          estimatedCost: '$3,200 – $6,500',
          effort: '2–3 days',
          action: hasAltRoute
            ? `Route ${affectedNames} via alternate bypass corridor, or widen ${feature.code} clear opening to ≥ ${maxReq} cm.`
            : `Widen ${feature.code} door frame clear opening to ≥ ${maxReq} cm with hold-open hardware.`,
          rationale: blockers[0].reason,
        });
      } else if (feature.type === 'ramp') {
        const minSlope = Math.min(
          ...blockers.map((b) => (typeof b.required === 'number' ? b.required : 99))
        );
        suggestions.push({
          id: `sug-${feature.id}`,
          priority: 'HIGH',
          category: 'Civil Grading',
          featureCode: feature.code,
          featureName: feature.name,
          affectedRobots: affectedNames,
          estimatedCost: '$4,800 – $12,000',
          effort: '1 week',
          action: `Re-grade ${feature.code} transition ramp to ≤ ${minSlope.toFixed(1)}° slope, or restrict fleet to higher-grade robots.`,
          rationale: blockers[0].reason,
        });
      } else if (feature.type === 'obstacle') {
        suggestions.push({
          id: `sug-${feature.id}`,
          priority: 'HIGH',
          category: 'Operational Fix',
          featureCode: feature.code,
          featureName: feature.name,
          affectedRobots: affectedNames,
          estimatedCost: '$0 – $400',
          effort: 'Immediate',
          action: `Relocate staging obstacle at ${feature.code} outside painted AMR lane to restore ≥ ${maxReq} cm clearance.`,
          rationale: blockers[0].reason,
        });
      } else if (feature.type === 'wifi') {
        suggestions.push({
          id: `sug-${feature.id}`,
          priority: 'HIGH',
          category: 'IT Infrastructure',
          featureCode: feature.code,
          featureName: feature.name,
          affectedRobots: affectedNames,
          estimatedCost: '$900 – $2,200',
          effort: '1 day',
          action: `Install enterprise 5 GHz Wi-Fi access point covering ${feature.zone} with seamless roaming handoff.`,
          rationale: blockers[0].reason,
        });
      } else {
        suggestions.push({
          id: `sug-${feature.id}`,
          priority: 'HIGH',
          category: 'Clearance Remediation',
          featureCode: feature.code,
          featureName: feature.name,
          affectedRobots: affectedNames,
          estimatedCost: '$1,500 – $4,000',
          effort: '2 days',
          action: `Clear or widen ${feature.name} to achieve ≥ ${maxReq} cm unobstructed passage.`,
          rationale: blockers[0].reason,
        });
      }
    } else if (unknowns.length > 0) {
      const affectedNames = unknowns.map((u) => u.robotName).join(', ');
      suggestions.push({
        id: `sug-${feature.id}`,
        priority: 'MEDIUM',
        category: feature.type === 'wifi' ? 'RF Site Survey' : 'Field Verification',
        featureCode: feature.code,
        featureName: feature.name,
        affectedRobots: affectedNames,
        estimatedCost: '$0 (Internal)',
        effort: '15–30 min',
        action:
          feature.type === 'wifi'
            ? `Perform walk-test signal check at ${feature.code} (${feature.zone}) and update coverage to Available or Missing.`
            : `Capture laser measurement for ${feature.name} and mark Human Verified to unlock PASS evaluation.`,
        rationale: unknowns[0].reason,
      });
    }
  });

  return suggestions.sort((a, b) => (a.priority === 'HIGH' ? -1 : 1) - (b.priority === 'HIGH' ? -1 : 1));
}
