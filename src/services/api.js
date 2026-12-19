/**
 * Thin HTTP client for the Phase 2 FastAPI backend.
 * Uses relative /api paths (proxied by Vite in dev) unless VITE_API_BASE_URL is configured.
 */

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message, { status = 0, detail = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

export async function apiRequest(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs || 10000);

  const headers = {
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };

  try {
    const response = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });

    if (response.status === 204) {
      return null;
    }

    let payload = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      payload = await response.json();
    } else {
      const text = await response.text();
      payload = text ? { detail: text } : null;
    }

    if (!response.ok) {
      const detail = payload?.detail;
      const formattedMessage = Array.isArray(detail)
        ? detail.map((d) => `${d.loc?.slice(1).join('.') || 'field'}: ${d.msg}`).join('; ')
        : typeof detail === 'string'
          ? detail
          : `Request failed with status ${response.status}`;

      throw new ApiError(formattedMessage, { status: response.status, detail });
    }

    return payload;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err?.name === 'AbortError') {
      throw new ApiError('Backend request timed out. Please verify the API server is running.', {
        status: 0,
      });
    }
    throw new ApiError(
      'Unable to reach the backend API. Make sure FastAPI is running on http://127.0.0.1:8000.',
      { status: 0 }
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function checkApiHealth() {
  return apiRequest('/api/health');
}
