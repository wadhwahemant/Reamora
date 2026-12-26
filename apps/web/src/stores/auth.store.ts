import { create } from "zustand";
import { buildDevPreviewUser, isDevPreviewEnabled } from "@/lib/dev-preview";
import type { User, UserRole } from "@/types";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "expired";

interface AuthState {
  user: User | null;
  status: AuthStatus;
  isAuthenticated: boolean;
  isSessionExpired: boolean;
  isDevPreview: boolean;
  hasCheckedSession: boolean;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  markSessionExpired: () => void;
  enterDevPreview: (role?: UserRole) => void;
  switchDevPreviewRole: (role: UserRole) => void;
  setHasCheckedSession: (checked: boolean) => void;
  setLoading: (loading: boolean) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  status: "loading",
  isAuthenticated: false,
  isSessionExpired: false,
  isDevPreview: false,
  hasCheckedSession: false,
  isLoading: true,
  setUser: (user) =>
    set({
      user,
      status: user ? "authenticated" : "unauthenticated",
      isAuthenticated: Boolean(user),
      isSessionExpired: false,
      isDevPreview: false,
      hasCheckedSession: true,
      isLoading: false,
    }),
  markSessionExpired: () =>
    set({
      user: null,
      status: "expired",
      isAuthenticated: false,
      isSessionExpired: true,
      isDevPreview: false,
      hasCheckedSession: true,
      isLoading: false,
    }),
  enterDevPreview: (role = "USER") => {
    if (!isDevPreviewEnabled()) return;
    set({
      user: buildDevPreviewUser(role),
      status: "authenticated",
      isAuthenticated: true,
      isSessionExpired: false,
      isDevPreview: true,
      hasCheckedSession: true,
      isLoading: false,
    });
  },
  switchDevPreviewRole: (role) => {
    if (!isDevPreviewEnabled()) return;
    set((state) => {
      if (!state.isDevPreview) return state;
      return {
        user: buildDevPreviewUser(role),
        status: "authenticated",
        isAuthenticated: true,
        isSessionExpired: false,
        isDevPreview: true,
        hasCheckedSession: true,
        isLoading: false,
      };
    });
  },
  setHasCheckedSession: (hasCheckedSession) =>
    set((state) => ({
      hasCheckedSession,
      isLoading: !hasCheckedSession,
      status: hasCheckedSession
        ? state.isAuthenticated
          ? "authenticated"
          : state.isSessionExpired
            ? "expired"
            : "unauthenticated"
        : "loading",
    })),
  setLoading: (isLoading) =>
    set((state) => ({
      isLoading,
      status: isLoading
        ? "loading"
        : state.isAuthenticated
          ? "authenticated"
          : state.isSessionExpired
            ? "expired"
            : "unauthenticated",
    })),
  clearAuth: () =>
    set({
      user: null,
      status: "unauthenticated",
      isAuthenticated: false,
      isSessionExpired: false,
      isDevPreview: false,
      hasCheckedSession: true,
      isLoading: false,
    }),
}));
