// JSON API client with CSRF handling.
import { state } from './state.js';

export async function api(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = { ...(options.headers || {}) };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    if (!state.csrfToken) await refreshCsrf();
    headers['X-CSRF-Token'] = state.csrfToken;
  }
  const response = await fetch(url, {
    ...options,
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    credentials: 'same-origin'
  });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    if (response.status === 403 && data?.error?.code === 'CSRF_INVALID') {
      state.csrfToken = null;
    }
    throw new Error(data?.error?.message || 'Something went wrong. Please try again.');
  }
  if (data?.csrfToken) state.csrfToken = data.csrfToken;
  return data;
}

export async function refreshCsrf() {
  const response = await fetch('/api/auth/csrf', { credentials: 'same-origin' });
  const data = await response.json();
  state.csrfToken = data.token;
}
