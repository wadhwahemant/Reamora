import { ApiError, apiFetch, getApiBaseUrl } from "@/lib/api/client";
import { getSupabaseAccessToken, getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { User, UserRole } from "@/types";
import type {
  AuthProvidersStatus,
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
}

interface ApiAuthSessionResponse {
  user: ApiUserMeResponse;
  session: {
    accessToken: string;
    refreshToken: string;
    expiresAt: number | null;
  };
  isNewUser?: boolean;
}

function toUser(me: ApiUserMeResponse): User {
  const now = new Date().toISOString();
  return {
    id: me.id,
    email: me.email,
    displayName: me.displayName,
    avatarUrl: me.avatarUrl,
    role: me.role === "ADMIN" ? "ADMIN" : "USER",
    createdAt: now,
    updatedAt: now,
  };
}

export class AuthRestService implements IAuthService {
  async getCurrentUser(): Promise<User | null> {
    const supabase = getSupabaseBrowserClient();
    const sessionResult = supabase ? await supabase.auth.getSession() : null;
    const session = sessionResult && !sessionResult.error ? sessionResult.data.session : null;

    if (session) {
      try {
        const me = await apiFetch<ApiUserMeResponse>("/auth/me", {
          token: session.access_token,
        });
        return toUser(me);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          try {
            const cookieUser = await apiFetch<ApiUserMeResponse>("/auth/me", {
              token: null,
            });
            return toUser(cookieUser);
          } catch {
            return null;
          }
        }

        const authUser = session.user;
        return {
          id: authUser.id,
          email: authUser.email ?? "",
          displayName:
            (authUser.user_metadata?.full_name as string | undefined) ||
            authUser.email?.split("@")[0] ||
            "Reader",
          avatarUrl: (authUser.user_metadata?.avatar_url as string | undefined) ?? null,
          createdAt: authUser.created_at,
          updatedAt: authUser.updated_at ?? authUser.created_at,
        };
      }
    }

    try {
      const me = await apiFetch<ApiUserMeResponse>("/auth/me", {
        token: null,
      });
      return toUser(me);
    } catch {
      return null;
    }
  }

  async getAuthProviders(): Promise<AuthProvidersStatus> {
    return apiFetch<AuthProvidersStatus>("/auth/providers", {
      token: null,
    });
  }

  getGoogleAuthUrl(nextPath = "/home"): string {
    const safeNext =
      nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/home";
    return `${getApiBaseUrl()}/auth/google?next=${encodeURIComponent(safeNext)}`;
  }

  async completeGoogleSession(): Promise<OAuthSessionResult> {
    const res = await apiFetch<ApiAuthSessionResponse>("/auth/google/session", {
      method: "POST",
      token: null,
    });

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.setSession({
        access_token: res.session.accessToken,
        refresh_token: res.session.refreshToken,
      });
    }

    return {
      user: toUser(res.user),
      isNewUser: Boolean(res.isNewUser),
    };
  }

  async login(input: LoginInput): Promise<User> {
    const res = await apiFetch<ApiAuthSessionResponse>("/auth/login", {
      method: "POST",
      token: null,
      body: {
        email: input.email.trim(),
        password: input.password,
      },
    });

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.setSession({
        access_token: res.session.accessToken,
        refresh_token: res.session.refreshToken,
      });
    }

    return toUser(res.user);
  }

  async signup(input: SignupInput): Promise<User> {
    const res = await apiFetch<ApiAuthSessionResponse>("/auth/signup", {
      method: "POST",
      token: null,
      body: {
        displayName: input.displayName.trim(),
        email: input.email.trim(),
        password: input.password,
      },
    });

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.setSession({
        access_token: res.session.accessToken,
        refresh_token: res.session.refreshToken,
      });
    }

    return toUser(res.user);
  }

  async logout(): Promise<void> {
    const token = await getSupabaseAccessToken().catch(() => null);
    await apiFetch("/auth/logout", {
      method: "POST",
      token,
    }).catch(() => undefined);

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
  }

  async requestPasswordReset(email: string): Promise<void> {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      throw new Error(
        "Supabase Auth is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in apps/web/.env.local."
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

    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.updateUser({
        data: {
          ...(input.displayName !== undefined ? { full_name: input.displayName } : {}),
          ...(input.avatarUrl !== undefined ? { avatar_url: input.avatarUrl } : {}),
        },
      });
    }

    return toUser(updated);
  }
}
