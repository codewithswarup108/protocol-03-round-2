import { apiRequest } from './api';

export function mapRobotFromApi(raw) {
  return {
    id: raw.id,
    name: raw.name,
    vendor: raw.vendor || 'Demo Robotics',
    category: raw.category || 'Autonomous Robot',
    clearanceCm: Number(raw.required_clearance_cm),
    physicalWidthCm: raw.physical_width_cm !== null ? Number(raw.physical_width_cm) : null,
    maxSlopeDeg: Number(raw.maximum_slope_degrees),
    wifiRequired: Boolean(raw.wifi_required),
    footprint: raw.footprint || '—',
    payload: raw.payload || '—',
    speed: raw.speed || '—',
    turnRadiusCm: raw.turn_radius_cm !== null ? Number(raw.turn_radius_cm) : null,
    accent: raw.accent || '#2563EB',
    summary: raw.description || '',
    useCases: Array.isArray(raw.use_cases) ? raw.use_cases : [],
  };
}

export async function fetchRobots() {
  const rows = await apiRequest('/api/robots');
  return rows.map(mapRobotFromApi);
}

export async function fetchRobot(robotId) {
  const row = await apiRequest(`/api/robots/${encodeURIComponent(robotId)}`);
  return mapRobotFromApi(row);
}
