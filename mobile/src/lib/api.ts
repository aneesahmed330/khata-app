import { getToken } from './auth';
import { API_BASE_URL } from './config';

// The one chokepoint every screen calls through — same discipline as the web
// app's lib/scope.ts banning raw db.collection() calls. No screen should ever
// call fetch() directly, so the Bearer header and the 401 handling can never
// be forgotten on any one call site.
let onUnauthorized: (() => void) | null = null;

/** AuthProvider registers this once, so api.ts never has to import the auth
 *  context directly (which would be a circular import: auth needs api for
 *  login, api needs auth's logout for 401s). */
export function setUnauthorizedHandler(handler: () => void): void {
  onUnauthorized = handler;
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = await getToken();
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });

  if (res.status === 401) {
    onUnauthorized?.();
    throw new ApiError('Session expired', 401);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(
      body.error ?? `Request failed (${res.status})`,
      res.status,
    );
  }
  return res.json();
}
