import {
  ApiError,
  apiFetch,
  clearCsrfToken,
  getApiBaseUrl,
  setFallbackSessionToken,
} from "@/lib/api/client";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useAuthStore } from "@/stores/auth.store";
import type { User, UserRole } from "@/types";
import type {
  AuthProvidersStatus,
  GoogleLinkContext,
  IAuthService,
  LoginInput,
  OAuthSessionResult,
  SignupInput,
  UpdateProfileInput,
} from "../interfaces/auth.service";

interface ApiUserMeResponse {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  role?: UserRole;
  isDemo?: boolean;
  emailVerified?: boolean;
  authProvider?: string;
  lastLoginAt?: string | null;
}

interface ApiAuthSessionResponse {
  user: ApiUserMeResponse;
  session: {
    expiresAt: string | null;
  };
  isNewUser?: boolean;
  fallbackSessionToken?: string;
}

function toUser(me: ApiUserMeResponse): User {
  const now = new Date().toISOString();
  return {
    id: me.id,
    email: me.email,
    displayName: me.displayName,
    avatarUrl: me.avatarUrl,
    role: me.role === "ADMIN" ? "ADMIN" : "USER",
    ...(me.isDemo ? { isDemo: true } : {}),
    emailVerified: me.emailVerified,
    authProvider: me.authProvider,
    lastLoginAt: me.lastLoginAt ?? null,
    createdAt: now,
    updatedAt: now,
  };
}

export class AuthRestService implements IAuthService {
  async getCurrentUser(): Promise<User | null> {
    try {
      const me = await apiFetch<ApiUserMeResponse>("/auth/me", {
        skipAuthRefresh: true,
      });
      return toUser(me);
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.status === 401 &&
        (err.code === "SESSION_EXPIRED" || err.code === "SESSION_REVOKED")
      ) {
        clearCsrfToken();
        useAuthStore.getState().markSessionExpired();
        return null;
      }
      return null;
    }
  }

  async getAuthProviders(): Promise<AuthProvidersStatus> {
    return apiFetch<AuthProvidersStatus>("/auth/providers");
  }

  getGoogleAuthUrl(
    nextPath = "/home",
    mode: "login" | "signup" | "link" = "login"
  ): string {
    const safeNext =
      nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/home";
    const params = new URLSearchParams({ next: safeNext });
    if (mode !== "login") {
      params.set("mode", mode);
    }
    if (typeof window !== "undefined" && window.location?.origin) {
      params.set("origin", window.location.origin);
    }
    return `${getApiBaseUrl()}/auth/google?${params.toString()}`;
  }

  async completeGoogleSession(code?: string): Promise<OAuthSessionResult> {
    const res = await apiFetch<ApiAuthSessionResponse>("/auth/google/session", {
      method: "POST",
      ...(code ? { body: { code } } : {}),
    });

    if (res.fallbackSessionToken) {
      setFallbackSessionToken(res.fallbackSessionToken);
    }

    return {
      user: toUser(res.user),
      isNewUser: Boolean(res.isNewUser),
    };
  }

  async getGoogleLinkContext(): Promise<GoogleLinkContext> {
    return apiFetch<GoogleLinkContext>("/auth/google/link-context");
  }

  async linkGoogleAccount(password: string): Promise<User> {
    const res = await apiFetch<ApiAuthSessionResponse>("/auth/google/link", {
      method: "POST",
      body: { password },
    });
    return toUser(res.user);
  }

  async refreshSession(): Promise<User | null> {
    try {
      const res = await apiFetch<ApiAuthSessionResponse>("/auth/refresh", {
        method: "POST",
      });
      return toUser(res.user);
    } catch {
      clearCsrfToken();
      return null;
    }
  }

  async login(input: LoginInput): Promise<User> {
    const res = await apiFetch<ApiAuthSessionResponse>("/auth/login", {
      method: "POST",
      body: {
        email: input.email.trim(),
        password: input.password,
      },
    });

    return toUser(res.user);
  }

  async signup(input: SignupInput): Promise<User> {
    const res = await apiFetch<ApiAuthSessionResponse>("/auth/signup", {
      method: "POST",
      body: {
        displayName: input.displayName.trim(),
        email: input.email.trim(),
        password: input.password,
      },
    });

    return toUser(res.user);
  }

  async logout(): Promise<void> {
    await apiFetch("/auth/logout", {
      method: "POST",
    }).catch(() => undefined);
    clearCsrfToken();
  }

  async logoutAll(): Promise<void> {
    await apiFetch("/auth/logout-all", {
      method: "POST",
    }).catch(() => undefined);
    clearCsrfToken();
  }

  async requestPasswordReset(email: string): Promise<void> {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      throw new Error(
        "Password reset requires Supabase Auth client configuration in apps/web/.env.local."
      );
    }

    const redirectTo =
      typeof window !== "undefined" ? `${window.location.origin}/reset-password` : undefined;

    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo,
    });

    if (error) {
      throw new Error(error.message || "Could not send password reset email.");
    }
  }

  async updateProfile(input: UpdateProfileInput): Promise<User> {
    const updated = await apiFetch<ApiUserMeResponse>("/auth/me", {
      method: "PATCH",
      body: {
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      },
    });

    return toUser(updated);
  }
}
