import { apiRequest, ApiError } from './api';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export const ACCEPTED_UPLOAD_EXTENSIONS = ['.png', '.jpg', '.jpeg'];
export const MAX_UPLOAD_SIZE_MB = 15;

export function getFloorPlanImageUrl(projectId, versionToken = '') {
  const suffix = versionToken ? `?v=${encodeURIComponent(versionToken)}` : '';
  return `${BASE_URL}/api/projects/${encodeURIComponent(projectId)}/floor-plan${suffix}`;
}

export function validateClientUploadFile(file) {
  if (!file) return 'Please choose an image file to upload.';
  if (file.size === 0) return 'Selected file is empty.';
  if (file.size > MAX_UPLOAD_SIZE_MB * 1024 * 1024) {
    return `File exceeds the maximum allowed size of ${MAX_UPLOAD_SIZE_MB} MB.`;
  }
  const lower = (file.name || '').toLowerCase();
  if (lower.endsWith('.svg')) {
    return 'SVG uploads are rejected for security. Please export your floor plan as PNG, JPG, or JPEG.';
  }
  const allowed = ACCEPTED_UPLOAD_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!allowed) {
    return 'Unsupported file format. Accepted formats: PNG, JPG, JPEG.';
  }
  return null;
}

/**
 * Real multipart file upload using XMLHttpRequest so we get genuine upload progress events.
 */
export function uploadFloorPlan(projectId, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE_URL}/api/projects/${encodeURIComponent(projectId)}/upload`, true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === 'function') {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      let body = null;
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        body = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve(body);
        return;
      }

      const detail = body?.detail;
      const msg =
        typeof detail === 'string'
          ? detail
          : `Upload failed with status ${xhr.status}.`;
      reject(new ApiError(msg, { status: xhr.status, detail }));
    };

    xhr.onerror = () => {
      reject(
        new ApiError(
          'Network error while uploading floor plan. Verify the FastAPI backend is running.',
          { status: 0 }
        )
      );
    };

    xhr.onabort = () => {
      reject(new ApiError('Upload was cancelled.', { status: 0 }));
    };

    const formData = new FormData();
    formData.append('file', file);
    xhr.send(formData);
  });
}

export async function getFloorPlanMetadata(projectId) {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/floor-plan/metadata`);
}

export async function deleteFloorPlan(projectId) {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/floor-plan`, {
    method: 'DELETE',
  });
}

export async function saveCalibration(projectId, { point1, point2, distance, unit }) {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/calibration`, {
    method: 'PUT',
    body: JSON.stringify({
      point1,
      point2,
      distance: Number(distance),
      unit,
    }),
  });
}

export async function clearCalibration(projectId) {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/calibration`, {
    method: 'DELETE',
  });
}

export async function analyzeFloorPlan(projectId) {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/analyze`, {
    method: 'POST',
    timeoutMs: 45000,
  });
}
