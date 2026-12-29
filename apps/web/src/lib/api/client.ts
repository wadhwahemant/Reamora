import { useAuthStore } from "@/stores/auth.store";

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status = 500, code = "API_ERROR") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: {
    code?: string;
    message?: string;
  };
}

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:5000/api/v1").replace(
    /\/+$/,
    ""
  );
}

export interface ApiFetchOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  token?: string | null;
  skipAuthRefresh?: boolean;
}

const AUTH_ENDPOINTS_WITHOUT_REFRESH = new Set([
  "/auth/login",
  "/auth/signup",
  "/auth/logout",
  "/auth/refresh",
  "/auth/me",
  "/auth/google/session",
  "/auth/google/link",
  "/auth/google/link-context",
]);

const STATE_CHANGING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

const PUBLIC_CSRF_EXEMPT_PATHS = new Set([
  "/auth/login",
  "/auth/signup",
  "/auth/google/link",
]);

// Stored strictly in memory (never in localStorage or sessionStorage)
let csrfTokenInMemory: string | null = null;
let activeRefreshPromise: Promise<boolean> | null = null;
let activeCsrfFetchPromise: Promise<string | null> | null = null;

const FALLBACK_SESSION_KEY = "reamora_fallback_sid";

export function getFallbackSessionToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const val = window.sessionStorage.getItem(FALLBACK_SESSION_KEY)?.trim();
    return val || null;
  } catch {
    return null;
  }
}

export function setFallbackSessionToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token && token.trim()) {
      window.sessionStorage.setItem(FALLBACK_SESSION_KEY, token.trim());
    } else {
      window.sessionStorage.removeItem(FALLBACK_SESSION_KEY);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function clearFallbackSessionToken(): void {
  setFallbackSessionToken(null);
}

export function getCsrfToken(): string | null {
  return csrfTokenInMemory;
}

export function setCsrfToken(token: string | null): void {
  csrfTokenInMemory = token && token.trim() ? token.trim() : null;
}

export function clearCsrfToken(): void {
  csrfTokenInMemory = null;
  clearFallbackSessionToken();
}

function captureCsrfFromResponse(response: Response): void {
  const nextCsrf = response.headers?.get?.("X-CSRF-Token");
  if (nextCsrf && nextCsrf.trim()) {
    setCsrfToken(nextCsrf);
  }
}

async function ensureCsrfToken(): Promise<string | null> {
  if (csrfTokenInMemory) {
    return csrfTokenInMemory;
  }
  if (activeCsrfFetchPromise) {
    return activeCsrfFetchPromise;
  }

  activeCsrfFetchPromise = (async () => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/auth/csrf`, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });
      captureCsrfFromResponse(res);
      if (!res.ok) {
        return csrfTokenInMemory;
      }
      const payload = (await res.json().catch(() => null)) as ApiEnvelope<{
        csrfToken?: string;
      }> | null;
      const bodyToken = payload?.data?.csrfToken?.trim();
      if (bodyToken) {
        setCsrfToken(bodyToken);
      }
      return csrfTokenInMemory;
    } catch {
      return null;
    } finally {
      activeCsrfFetchPromise = null;
    }
  })();

  return activeCsrfFetchPromise;
}

async function attemptSessionRefresh(): Promise<boolean> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const csrf = await ensureCsrfToken();
      const headers: Record<string, string> = {};
      if (csrf) {
        headers["X-CSRF-Token"] = csrf;
      }

      const refreshRes = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
        method: "POST",
        headers,
        credentials: "include",
        cache: "no-store",
      });
      captureCsrfFromResponse(refreshRes);
      return refreshRes.ok;
    } catch {
      return false;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const method = (options.method ?? "GET").toUpperCase();
  const url = `${getApiBaseUrl()}${normalizedPath}`;

  const headers: Record<string, string> = {
    ...(options.headers ?? {}),
  };

  const fallbackToken = !options.token ? getFallbackSessionToken() : null;

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  } else if (fallbackToken) {
    headers.Authorization = `Bearer ${fallbackToken}`;
  } else if (
    STATE_CHANGING_METHODS.has(method) &&
    !PUBLIC_CSRF_EXEMPT_PATHS.has(normalizedPath) &&
    normalizedPath !== "/auth/csrf"
  ) {
    const csrf =
      csrfTokenInMemory ||
      (normalizedPath === "/auth/logout" && !useAuthStore.getState().isAuthenticated
        ? null
        : await ensureCsrfToken());
    if (csrf) {
      headers["X-CSRF-Token"] = csrf;
    }
  }

  let requestBody: BodyInit | undefined;
  if (options.body instanceof FormData) {
    requestBody = options.body;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = headers["Content-Type"] ?? "application/json";
    requestBody = JSON.stringify(options.body);
  }

  const response = await fetch(url, {
    method,
    headers,
    body: requestBody,
    signal: options.signal,
    credentials: "include",
    cache: "no-store",
  });

  captureCsrfFromResponse(response);

  if (
    response.status === 401 &&
    !options.skipAuthRefresh &&
    !options.token &&
    !AUTH_ENDPOINTS_WITHOUT_REFRESH.has(normalizedPath)
  ) {
    const refreshed = await attemptSessionRefresh();
    if (refreshed) {
      return apiFetch<T>(path, {
        ...options,
        skipAuthRefresh: true,
      });
    }
    clearCsrfToken();
    const { isAuthenticated: wasAuthenticated, isDevPreview } = useAuthStore.getState();
    if (!isDevPreview) {
      if (wasAuthenticated) {
        useAuthStore.getState().markSessionExpired();
      } else {
        useAuthStore.getState().clearAuth();
      }
    }
  }

  const payload = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;

  if (!response.ok || (payload && payload.success === false)) {
    const code = payload?.error?.code || `HTTP_${response.status}`;
    const message =
      payload?.error?.message ||
      payload?.message ||
      `Request failed (${response.status}).`;
    throw new ApiError(message, response.status, code);
  }

  if (payload && "data" in payload) {
    return payload.data as T;
  }

  return payload as T;
}

export async function apiFetchBlob(
  path: string,
  options: Omit<ApiFetchOptions, "body"> = {}
): Promise<Blob> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${getApiBaseUrl()}${normalizedPath}`;
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  const response = await fetch(url, {
    method: options.method ?? "GET",
    headers,
    signal: options.signal,
    credentials: "include",
    cache: "no-store",
  });
  captureCsrfFromResponse(response);
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as ApiEnvelope<unknown> | null;
    throw new ApiError(
      payload?.error?.message || payload?.message || `Request failed (${response.status}).`,
      response.status,
      payload?.error?.code || `HTTP_${response.status}`
    );
  }
  return response.blob();
}

export async function apiStreamRequest(
  path: string,
  body: unknown,
  signal?: AbortSignal,
  explicitToken?: string | null,
  skipAuthRefresh = false
): Promise<Response> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${getApiBaseUrl()}${normalizedPath}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  };

  if (explicitToken) {
    headers.Authorization = `Bearer ${explicitToken}`;
  } else {
    const csrf = await ensureCsrfToken();
    if (csrf) {
      headers["X-CSRF-Token"] = csrf;
    }
  }

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal,
    credentials: "include",
    cache: "no-store",
  });

  captureCsrfFromResponse(response);

  if (response.status === 401 && !skipAuthRefresh && !explicitToken) {
    const refreshed = await attemptSessionRefresh();
    if (refreshed) {
      return apiStreamRequest(path, body, signal, explicitToken, true);
    }
    clearCsrfToken();
    const { isAuthenticated: wasAuthenticated, isDevPreview } = useAuthStore.getState();
    if (!isDevPreview) {
      if (wasAuthenticated) {
        useAuthStore.getState().markSessionExpired();
      } else {
        useAuthStore.getState().clearAuth();
      }
    }
  }

  if (!response.ok) {
    const err = (await response.json().catch(() => null)) as ApiEnvelope<unknown> | null;
    throw new ApiError(
      err?.error?.message || `Streaming request failed (${response.status}).`,
      response.status,
      err?.error?.code || `HTTP_${response.status}`
    );
  }

  return response;
}
