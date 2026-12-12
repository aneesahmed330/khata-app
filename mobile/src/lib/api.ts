import AsyncStorage from '@react-native-async-storage/async-storage';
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

// Last good GET response per path, so screens can paint instantly from it
// while the fresh request is in flight. Persisted, so a cold app start shows
// data at once instead of a skeleton.
const CACHE_PREFIX = 'apicache:';
const cache = new Map<string, unknown>();

export function peekCache<T>(path: string): T | null {
  return (cache.get(path) as T | undefined) ?? null;
}

export async function hydrateCache(): Promise<void> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(CACHE_PREFIX));
    const pairs = await AsyncStorage.getMany(keys);
    for (const [k, v] of Object.entries(pairs)) {
      if (v) cache.set(k.slice(CACHE_PREFIX.length), JSON.parse(v));
    }
  } catch {}
}

export async function clearCache(): Promise<void> {
  cache.clear();
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(CACHE_PREFIX));
    await AsyncStorage.removeMany(keys);
  } catch {}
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
  const data = await res.json();
  if (!options.method || options.method === 'GET') {
    cache.set(path, data);
    AsyncStorage.setItem(CACHE_PREFIX + path, JSON.stringify(data)).catch(() => {});
  }
  return data;
}
