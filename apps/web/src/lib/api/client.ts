import { getSupabaseAccessToken, getSupabaseBrowserClient } from "@/lib/supabase/client";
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
]);

let activeRefreshPromise: Promise<string | null> | null = null;

async function attemptSessionRefresh(): Promise<string | null> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const { data, error } = await supabase.auth.refreshSession();
        if (!error && data.session?.access_token) {
          return data.session.access_token;
        }
      }

      const refreshRes = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      });
      if (!refreshRes.ok) {
        return null;
      }

      const payload = (await refreshRes.json().catch(() => null)) as ApiEnvelope<{
        session?: { accessToken?: string; refreshToken?: string };
      }> | null;
      const accessToken = payload?.data?.session?.accessToken ?? null;
      const refreshToken = payload?.data?.session?.refreshToken ?? null;

      if (supabase && accessToken && refreshToken) {
        await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
      }

      return accessToken;
    } catch {
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${getApiBaseUrl()}${normalizedPath}`;
  const token =
    options.token !== undefined ? options.token : await getSupabaseAccessToken();

  const headers: Record<string, string> = {
    ...(options.headers ?? {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let requestBody: BodyInit | undefined;
  if (options.body instanceof FormData) {
    requestBody = options.body;
  } else if (options.body !== undefined) {
    headers["Content-Type"] = headers["Content-Type"] ?? "application/json";
    requestBody = JSON.stringify(options.body);
  }

  const response = await fetch(url, {
    method: options.method ?? "GET",
    headers,
    body: requestBody,
    signal: options.signal,
    credentials: "include",
    cache: "no-store",
  });

  if (
    response.status === 401 &&
    !options.skipAuthRefresh &&
    !AUTH_ENDPOINTS_WITHOUT_REFRESH.has(normalizedPath)
  ) {
    const refreshedToken = await attemptSessionRefresh();
    if (refreshedToken) {
      return apiFetch<T>(path, {
        ...options,
        token: refreshedToken,
        skipAuthRefresh: true,
      });
    }
    useAuthStore.getState().clearAuth();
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

export async function apiStreamRequest(
  path: string,
  body: unknown,
  signal?: AbortSignal,
  explicitToken?: string | null
): Promise<Response> {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${getApiBaseUrl()}${normalizedPath}`;
  const token = explicitToken !== undefined ? explicitToken : await getSupabaseAccessToken();

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal,
    credentials: "include",
    cache: "no-store",
  });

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
