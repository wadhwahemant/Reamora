import { create } from "zustand";
import type { User } from "@/types";

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  hasCheckedSession: boolean;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  setHasCheckedSession: (checked: boolean) => void;
  setLoading: (loading: boolean) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  hasCheckedSession: false,
  isLoading: true,
  setUser: (user) =>
    set({
      user,
      isAuthenticated: Boolean(user),
      hasCheckedSession: true,
      isLoading: false,
    }),
  setHasCheckedSession: (hasCheckedSession) =>
    set({ hasCheckedSession, isLoading: !hasCheckedSession }),
  setLoading: (isLoading) => set({ isLoading }),
  clearAuth: () =>
    set({
      user: null,
      isAuthenticated: false,
      hasCheckedSession: true,
      isLoading: false,
    }),
}));
