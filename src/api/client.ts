import {CONFIG} from '../config';

/**
 * Typed HTTP client for the delivery backend.
 *
 * Owns the base URL, auth header, timeouts and error normalization so
 * services stay declarative. The bearer token is provided by the session
 * service (`setAuthToken`) after login / super-app token exchange.
 */

export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP status, or 0 for network/timeout failures. */
    readonly status: number,
    /** Machine-readable error code from the backend, when present. */
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get isNetworkError(): boolean {
    return this.status === 0;
  }

  get isAuthError(): boolean {
    return this.status === 401 || this.status === 403;
  }
}

type Json = Record<string, unknown> | unknown[] | null;

/** Replaces the network layer (used by the on-device preview backend). */
export type RequestInterceptor = (
  method: string,
  path: string,
  body?: Json,
) => Promise<unknown>;

let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;
let interceptor: RequestInterceptor | null = null;

export function setRequestInterceptor(fn: RequestInterceptor | null): void {
  interceptor = fn;
}

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

/** Called when the backend rejects the session (401) so the app can log out. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

async function request<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body?: Json,
): Promise<T> {
  if (interceptor) {
    return interceptor(method, path, body) as Promise<T>;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CONFIG.HTTP_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${CONFIG.API_BASE_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? {'Content-Type': 'application/json'} : null),
        ...(authToken ? {Authorization: `Bearer ${authToken}`} : null),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (e) {
    const aborted = e instanceof Error && e.name === 'AbortError';
    throw new ApiError(
      aborted ? 'Request timed out — check your connection.' : 'Network error — check your connection.',
      0,
    );
  } finally {
    clearTimeout(timeout);
  }

  const text = await response.text();
  let payload: any = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      onUnauthorized?.();
    }
    throw new ApiError(
      payload?.message ?? payload?.error ?? `Request failed (${response.status})`,
      response.status,
      payload?.code,
    );
  }

  return payload as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: Json) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body: Json) => request<T>('PATCH', path, body),
  put: <T>(path: string, body: Json) => request<T>('PUT', path, body),
  delete: <T>(path: string) => request<T>('DELETE', path),
};

/** Human-readable message for any error thrown by the client. */
export function errorMessage(e: unknown, fallback = 'Something went wrong'): string {
  if (e instanceof ApiError) {
    return e.message;
  }
  if (e instanceof Error && e.message) {
    return e.message;
  }
  return fallback;
}
