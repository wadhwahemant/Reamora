import { apiFetch } from "@/lib/api/client";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { User } from "@/types";
import type {
  IAuthService,
  LoginInput,
  SignupInput,
  UpdateProfileInput,
} from "../interfaces/auth.service";

interface ApiUserMeResponse {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
}

interface ApiAuthSessionResponse {
  user: ApiUserMeResponse;
  session: {
    accessToken: string;
    refreshToken: string;
    expiresAt: number | null;
  };
}

function toUser(me: ApiUserMeResponse): User {
  const now = new Date().toISOString();
  return {
    id: me.id,
    email: me.email,
    displayName: me.displayName,
    avatarUrl: me.avatarUrl,
    createdAt: now,
    updatedAt: now,
  };
}

export class AuthRestService implements IAuthService {
  async getCurrentUser(): Promise<User | null> {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return null;

    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) {
      return null;
    }

    try {
      const me = await apiFetch<ApiUserMeResponse>("/auth/me", {
        token: data.session.access_token,
      });
      return toUser(me);
    } catch {
      const authUser = data.session.user;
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
      typeof window !== "undefined" ? `${window.location.origin}/login` : undefined;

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
