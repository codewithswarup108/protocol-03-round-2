import { apiRequest } from './api';
import { createInitialFacilities } from '../data/facilities';
import { mapZoneFromApi } from './zoneService';
import { getFloorPlanImageUrl } from './floorPlanService';

const BLUEPRINT_TEMPLATES = createInitialFacilities();

function resolveBlueprintTemplate(template, id) {
  if (BLUEPRINT_TEMPLATES[template]) return template;
  if (BLUEPRINT_TEMPLATES[id]) return id;
  return 'hospital-wing-b';
}

function getTemplateGeometry(templateKey) {
  const key = templateKey && BLUEPRINT_TEMPLATES[templateKey] ? templateKey : 'hospital-wing-b';
  const tpl = BLUEPRINT_TEMPLATES[key];
  return {
    viewBox: tpl.viewBox,
    rooms: tpl.rooms,
    corridors: tpl.corridors,
    doors: tpl.doors,
    rampZones: tpl.rampZones,
    wifiZones: tpl.wifiZones,
    obstacles: tpl.obstacles,
    furniture: tpl.furniture,
    routes: tpl.routes,
    scale: tpl.scale,
  };
}

export function mapFloorPlanFromApi(projectId, rawFp) {
  if (!rawFp) return null;
  const versionToken = rawFp.sha256 ? rawFp.sha256.slice(0, 10) : rawFp.updated_at || Date.now();
  return {
    id: rawFp.id,
    projectId: rawFp.project_id || projectId,
    originalFilename: rawFp.original_filename,
    storedFilename: rawFp.stored_filename,
    mimeType: rawFp.mime_type,
    fileSizeBytes: rawFp.file_size_bytes,
    imageWidth: rawFp.image_width,
    imageHeight: rawFp.image_height,
    sha256: rawFp.sha256,
    uploadedAt: rawFp.uploaded_at,
    updatedAt: rawFp.updated_at,
    imageUrl: getFloorPlanImageUrl(projectId, versionToken),
  };
}

export function mapCalibrationFromApi(rawCal) {
  if (!rawCal || !rawCal.is_calibrated) {
    return {
      isCalibrated: false,
      status: 'UNCALIBRATED',
      point1: null,
      point2: null,
      distanceCm: null,
      inputValue: null,
      inputUnit: 'm',
      pxPerCm: null,
      cmPerPx: null,
      updatedAt: null,
      notice:
        rawCal?.notice ||
        'Calibration is a user-provided reference only; it never automatically marks any spatial feature as human verified.',
    };
  }

  return {
    isCalibrated: true,
    status: 'CALIBRATED',
    point1: rawCal.point1 || null,
    point2: rawCal.point2 || null,
    distanceCm: rawCal.distance_cm ?? null,
    inputValue: rawCal.input_value ?? null,
    inputUnit: rawCal.input_unit || 'm',
    pxPerCm: rawCal.px_per_cm ?? null,
    cmPerPx: rawCal.cm_per_px ?? null,
    updatedAt: rawCal.updated_at ?? null,
    notice:
      rawCal.notice ||
      'Calibration is a user-provided reference only; it never automatically marks any spatial feature as human verified.',
  };
}

/**
 * Hydrate a backend Project record with either:
 * - The project's persisted uploaded raster floor-plan viewBox (width × height), OR
 * - Its static architectural SVG blueprint template geometry.
 *
 * In BOTH cases, spatial features align via canonical normalized (0..1) coordinates!
 */
export function mapProjectFromApi(raw) {
  const template = resolveBlueprintTemplate(raw.blueprint_template, raw.id);
  const geom = getTemplateGeometry(template);
  const zones = Array.isArray(raw.zones) ? raw.zones.map(mapZoneFromApi) : [];
  const floorPlan = mapFloorPlanFromApi(raw.id, raw.floor_plan);
  const calibration = mapCalibrationFromApi(raw.calibration);

  // When an uploaded image exists, lock the SVG viewBox to the exact image pixel dimensions
  // so overlays, calibration calipers, and feature pins NEVER drift during zoom/pan/resize.
  const viewBox = floorPlan
    ? { width: floorPlan.imageWidth, height: floorPlan.imageHeight }
    : geom.viewBox;

  const scaleLabel = calibration.isCalibrated && calibration.cmPerPx
    ? `1 px ≈ ${calibration.cmPerPx} cm`
    : floorPlan
      ? 'UNCALIBRATED'
      : raw.scale || geom.scale;

  return {
    id: raw.id,
    name: raw.name,
    subtitle: raw.subtitle || 'Deployment Assessment',
    facilityType: raw.facility_type,
    description: raw.description || '',
    location: raw.location || '',
    floorLabel: raw.floor_label || 'Primary Floor',
    areaSqm: raw.area_sqm ?? 0,
    ceilingHeightCm: raw.ceiling_height_cm ?? 300,
    assessmentId: raw.assessment_code || `ASM-${String(raw.id).slice(0, 8).toUpperCase()}`,
    owner: raw.owner || 'Operations Team',
    uploadedFile: floorPlan?.originalFilename || raw.floor_plan_path || '',
    floorPlan,
    calibration,
    scale: scaleLabel,
    blueprintTemplate: template,
    zoneCount: raw.zone_count ?? zones.length,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    viewBox,
    rooms: geom.rooms,
    corridors: geom.corridors,
    doors: geom.doors,
    rampZones: geom.rampZones,
    wifiZones: geom.wifiZones,
    obstacles: geom.obstacles,
    furniture: geom.furniture,
    routes: geom.routes,
    features: zones,
  };
}

export async function listProjects() {
  return apiRequest('/api/projects');
}

export async function getProject(projectId) {
  const raw = await apiRequest(`/api/projects/${encodeURIComponent(projectId)}`);
  return mapProjectFromApi(raw);
}

export async function fetchAllProjectsWithZones() {
  const summaries = await listProjects();
  const detailed = await Promise.all(summaries.map((p) => getProject(p.id)));
  const map = {};
  detailed.forEach((p) => {
    map[p.id] = p;
  });
  return map;
}

export async function createProject(payload) {
  const raw = await apiRequest('/api/projects', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return mapProjectFromApi(raw);
}

export async function updateProject(projectId, patch) {
  const apiPatch = {};
  if (patch.name !== undefined) apiPatch.name = patch.name;
  if (patch.subtitle !== undefined) apiPatch.subtitle = patch.subtitle;
  if (patch.facilityType !== undefined) apiPatch.facility_type = patch.facilityType;
  if (patch.description !== undefined) apiPatch.description = patch.description;
  if (patch.location !== undefined) apiPatch.location = patch.location;
  if (patch.floorLabel !== undefined) apiPatch.floor_label = patch.floorLabel;
  if (patch.owner !== undefined) apiPatch.owner = patch.owner;
  if (patch.uploadedFile !== undefined) apiPatch.floor_plan_path = patch.uploadedFile;
  if (patch.areaSqm !== undefined) apiPatch.area_sqm = Number(patch.areaSqm);

  const raw = await apiRequest(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: 'PATCH',
    body: JSON.stringify(apiPatch),
  });
  return mapProjectFromApi(raw);
}

export async function deleteProject(projectId) {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: 'DELETE',
  });
}
