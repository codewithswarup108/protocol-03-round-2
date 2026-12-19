import { apiRequest } from './api';

const API_TO_UI_TYPE = {
  wifi_zone: 'wifi',
  doorway: 'doorway',
  corridor: 'corridor',
  ramp: 'ramp',
  obstacle: 'obstacle',
  entrance: 'entrance',
  intersection: 'intersection',
  destination: 'destination',
};

const UI_TO_API_TYPE = {
  wifi: 'wifi_zone',
  wifi_zone: 'wifi_zone',
  doorway: 'doorway',
  corridor: 'corridor',
  ramp: 'ramp',
  obstacle: 'obstacle',
  entrance: 'entrance',
  intersection: 'intersection',
  destination: 'destination',
};

/**
 * Convert backend SQLAlchemy Zone JSON into the frontend feature object used by
 * FloorPlanCanvas, Inspector, and rulesEngine without losing per-property verification.
 */
export function mapZoneFromApi(raw) {
  const uiType = API_TO_UI_TYPE[raw.feature_type] || 'doorway';
  const properties = {};

  if (uiType === 'ramp') {
    properties.slope = {
      label: 'Incline Grade Angle',
      estimated: raw.estimated_slope ?? null,
      verified: raw.verified_slope ?? null,
      unit: '°',
      humanVerified: Boolean(raw.slope_verified),
      ruleKey: 'maxSlopeDeg',
    };
  } else if (uiType === 'wifi') {
    properties.wifi = {
      label: 'Active Wi-Fi Coverage',
      estimated: raw.wifi_status || 'unknown',
      verified: raw.wifi_verified ? raw.wifi_status || 'unknown' : 'unknown',
      unit: 'state',
      humanVerified: Boolean(raw.wifi_verified),
      ruleKey: 'wifiRequired',
    };
  } else {
    const labelMap = {
      doorway: 'Clear Doorway Width',
      entrance: 'Clear Opening Width',
      corridor: 'Effective Clear Width',
      obstacle: 'Remaining Passable Width',
      intersection: 'Turning Clearance',
      destination: 'Approach Clearance',
    };
    properties.clearance = {
      label: labelMap[uiType] || 'Clear Width',
      estimated: raw.estimated_measurement ?? null,
      verified: raw.verified_measurement ?? null,
      unit: raw.measurement_unit || 'cm',
      humanVerified: Boolean(raw.measurement_verified),
      ruleKey: 'clearanceCm',
    };
  }

  // Merge secondary informational metadata stored in extra_properties
  const extra = raw.extra_properties && typeof raw.extra_properties === 'object' ? raw.extra_properties : {};
  Object.entries(extra).forEach(([k, v]) => {
    if (v && typeof v === 'object' && !properties[k]) {
      properties[k] = { ...v };
    }
  });

  const code = raw.code || raw.name.slice(0, 3).toUpperCase();

  return {
    id: raw.id,
    projectId: raw.project_id,
    code,
    name: raw.name,
    type: uiType,
    featureTypeApi: raw.feature_type,
    zone: raw.zone_label || 'Facility zone',
    x: Number(raw.x_coordinate),
    y: Number(raw.y_coordinate),
    normX: raw.norm_x !== null && raw.norm_x !== undefined ? Number(raw.norm_x) : null,
    normY: raw.norm_y !== null && raw.norm_y !== undefined ? Number(raw.norm_y) : null,
    width: raw.width ?? null,
    height: raw.height ?? null,
    unit: uiType === 'ramp' ? '°' : uiType === 'wifi' ? 'signal' : raw.measurement_unit || 'cm',
    notes: raw.description || '',
    aiConfidence: raw.ai_confidence ?? null,
    verificationStatus: raw.verification_status || 'unverified',
    properties,
  };
}

/**
 * Convert frontend feature draft back to strict backend PATCH/POST payload.
 * Never coerces missing numeric measurements into 0.
 */
export function mapFeatureToApiPayload(feature) {
  const apiType = UI_TO_API_TYPE[feature.type] || 'doorway';
  const props = feature.properties || {};

  const extraProperties = {};
  Object.entries(props).forEach(([k, v]) => {
    if (!v || v.ruleKey === 'informational') {
      extraProperties[k] = v;
    }
  });

  const payload = {
    code: feature.code || null,
    name: (feature.name || '').trim(),
    feature_type: apiType,
    description: feature.notes || '',
    zone_label: feature.zone || null,
    x_coordinate: Number(feature.x ?? 0),
    y_coordinate: Number(feature.y ?? 0),
    norm_x:
      feature.normX !== null && feature.normX !== undefined ? Number(feature.normX) : null,
    norm_y:
      feature.normY !== null && feature.normY !== undefined ? Number(feature.normY) : null,
    width: feature.width !== null && feature.width !== undefined ? Number(feature.width) : null,
    height: feature.height !== null && feature.height !== undefined ? Number(feature.height) : null,
    ai_confidence: feature.aiConfidence ?? null,
    extra_properties: extraProperties,
  };

  if (apiType === 'ramp') {
    const slopeProp = props.slope || {};
    payload.measurement_unit = '°';
    payload.estimated_slope =
      slopeProp.estimated !== null && slopeProp.estimated !== undefined && slopeProp.estimated !== ''
        ? Number(slopeProp.estimated)
        : null;
    payload.verified_slope =
      slopeProp.verified !== null && slopeProp.verified !== undefined && slopeProp.verified !== ''
        ? Number(slopeProp.verified)
        : null;
    payload.slope_verified = Boolean(slopeProp.humanVerified);
    payload.measurement_verified = false;
    payload.wifi_verified = false;
    payload.wifi_status = 'unknown';
  } else if (apiType === 'wifi_zone') {
    const wifiProp = props.wifi || {};
    payload.measurement_unit = 'state';
    const statusVal = wifiProp.verified || wifiProp.estimated || 'unknown';
    payload.wifi_status = ['available', 'missing', 'unknown'].includes(statusVal) ? statusVal : 'unknown';
    payload.wifi_verified = Boolean(wifiProp.humanVerified);
    payload.measurement_verified = false;
    payload.slope_verified = false;
  } else {
    const clrProp = props.clearance || {};
    payload.measurement_unit = clrProp.unit || 'cm';
    payload.estimated_measurement =
      clrProp.estimated !== null && clrProp.estimated !== undefined && clrProp.estimated !== ''
        ? Number(clrProp.estimated)
        : null;
    payload.verified_measurement =
      clrProp.verified !== null && clrProp.verified !== undefined && clrProp.verified !== ''
        ? Number(clrProp.verified)
        : null;
    payload.measurement_verified = Boolean(clrProp.humanVerified);
    payload.slope_verified = false;
    payload.wifi_verified = false;
    payload.wifi_status = 'unknown';
  }

  return payload;
}

export async function listZones(projectId) {
  const rows = await apiRequest(`/api/projects/${encodeURIComponent(projectId)}/zones`);
  return rows.map(mapZoneFromApi);
}

export async function createZone(projectId, featurePayload) {
  const body = mapFeatureToApiPayload(featurePayload);
  const created = await apiRequest(`/api/projects/${encodeURIComponent(projectId)}/zones`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return mapZoneFromApi(created);
}

export async function updateZone(zoneId, featurePayload) {
  const body = mapFeatureToApiPayload(featurePayload);
  const updated = await apiRequest(`/api/zones/${encodeURIComponent(zoneId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  return mapZoneFromApi(updated);
}

export async function deleteZone(zoneId) {
  return apiRequest(`/api/zones/${encodeURIComponent(zoneId)}`, {
    method: 'DELETE',
  });
}
