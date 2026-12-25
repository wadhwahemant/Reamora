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
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      throw new Error(
        "Supabase Auth is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in apps/web/.env.local."
      );
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: input.email.trim(),
      password: input.password,
    });

    if (error || !data.session) {
      throw new Error(error?.message || "Invalid email or password.");
    }

    const me = await apiFetch<ApiUserMeResponse>("/auth/me", {
      token: data.session.access_token,
    });
    return toUser(me);
  }

  async signup(input: SignupInput): Promise<User> {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      throw new Error(
        "Supabase Auth is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in apps/web/.env.local."
      );
    }

    const { data, error } = await supabase.auth.signUp({
      email: input.email.trim(),
      password: input.password,
      options: {
        data: {
          full_name: input.displayName.trim(),
        },
      },
    });

    if (error) {
      throw new Error(error.message || "Unable to create account.");
    }

    if (!data.session) {
      // Email confirmation required by Supabase Auth project settings
      const pendingUser = data.user;
      if (pendingUser) {
        return {
          id: pendingUser.id,
          email: pendingUser.email ?? input.email.trim(),
          displayName: input.displayName.trim(),
          avatarUrl: null,
          createdAt: pendingUser.created_at,
          updatedAt: pendingUser.created_at,
        };
      }
      throw new Error("Account created. Check your email inbox to confirm your address before signing in.");
    }

    const me = await apiFetch<ApiUserMeResponse>("/auth/me", {
      token: data.session.access_token,
    });
    return toUser(me);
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
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      throw new Error("Supabase Auth is not configured.");
    }

    const { data, error } = await supabase.auth.updateUser({
      data: {
        ...(input.displayName !== undefined ? { full_name: input.displayName } : {}),
        ...(input.avatarUrl !== undefined ? { avatar_url: input.avatarUrl } : {}),
      },
    });

    if (error || !data.user) {
      throw new Error(error?.message || "Failed to update profile.");
    }

    const me = await apiFetch<ApiUserMeResponse>("/auth/me");
    return toUser(me);
  }
}
