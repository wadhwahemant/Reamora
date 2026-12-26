import { create } from "zustand";
import { buildDevPreviewUser, isDevPreviewEnabled } from "@/lib/dev-preview";
import type { User, UserRole } from "@/types";

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isDevPreview: boolean;
  hasCheckedSession: boolean;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  enterDevPreview: (role?: UserRole) => void;
  switchDevPreviewRole: (role: UserRole) => void;
  setHasCheckedSession: (checked: boolean) => void;
  setLoading: (loading: boolean) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isDevPreview: false,
  hasCheckedSession: false,
  isLoading: true,
  setUser: (user) =>
    set({
      user,
      isAuthenticated: Boolean(user),
      isDevPreview: false,
      hasCheckedSession: true,
      isLoading: false,
    }),
  enterDevPreview: (role = "USER") => {
    if (!isDevPreviewEnabled()) return;
    set({
      user: buildDevPreviewUser(role),
      isAuthenticated: true,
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
        isAuthenticated: true,
        isDevPreview: true,
        hasCheckedSession: true,
        isLoading: false,
      };
    });
  },
  setHasCheckedSession: (hasCheckedSession) =>
    set({ hasCheckedSession, isLoading: !hasCheckedSession }),
  setLoading: (isLoading) => set({ isLoading }),
  clearAuth: () =>
    set({
      user: null,
      isAuthenticated: false,
      isDevPreview: false,
      hasCheckedSession: true,
      isLoading: false,
    }),
}));
