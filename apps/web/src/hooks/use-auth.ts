"use client";

import { useCallback, useContext } from "react";
import {
  AuthContext,
  hydrateAuthenticatedSession,
  notifyAuthBroadcast,
} from "@/components/shared/auth-session-provider";
import { ROUTES } from "@/constants";
import { clearCsrfToken } from "@/lib/api/client";
import { services, type LoginInput, type SignupInput, type UpdateProfileInput } from "@/services";
import { useAuthStore, useLibraryStore } from "@/stores";

export function useAuth() {
  const ctx = useContext(AuthContext);
  const store = useAuthStore();

  const user = ctx?.user ?? store.user;
  const status = ctx?.status ?? store.status;
  const isAuthenticated = ctx?.isAuthenticated ?? store.isAuthenticated;
  const isLoading = ctx?.isLoading ?? store.isLoading;
  const isSessionExpired = ctx?.isSessionExpired ?? store.isSessionExpired;
  const hasCheckedSession = ctx?.hasCheckedSession ?? store.hasCheckedSession;

  const login = useCallback(async (input: LoginInput) => {
    const loggedInUser = await services.auth.login(input);
    await hydrateAuthenticatedSession();
    notifyAuthBroadcast("signed_in");
    return loggedInUser;
  }, []);

  const signup = useCallback(async (input: SignupInput) => {
    const createdUser = await services.auth.signup(input);
    await hydrateAuthenticatedSession();
    notifyAuthBroadcast("signed_in");
    return createdUser;
  }, []);

  const continueWithGoogle = useCallback(
    (nextPath: string = ROUTES.APP_HOME, mode: "login" | "signup" | "link" = "login") => {
      const url = services.auth.getGoogleAuthUrl(nextPath, mode);
      if (typeof window !== "undefined") {
        window.location.assign(url);
      }
      return url;
    },
    []
  );

  const linkGoogleAccount = useCallback(async (password: string) => {
    const linked = await services.auth.linkGoogleAccount(password);
    await hydrateAuthenticatedSession();
    notifyAuthBroadcast("signed_in");
    return linked;
  }, []);

  const logout = useCallback(async () => {
    if (ctx) {
      await ctx.signOut();
      return;
    }
    await services.auth.logout();
    clearCsrfToken();
    useAuthStore.getState().clearAuth();
    useLibraryStore.getState().resetLibrary();
    notifyAuthBroadcast("signed_out");
  }, [ctx]);

  const logoutAll = useCallback(async () => {
    await services.auth.logoutAll();
    clearCsrfToken();
    useAuthStore.getState().clearAuth();
    useLibraryStore.getState().resetLibrary();
    notifyAuthBroadcast("signed_out");
  }, []);

  const refreshAuth = useCallback(async () => {
    if (ctx) {
      return ctx.refreshAuth();
    }
    return hydrateAuthenticatedSession();
  }, [ctx]);

  const updateProfile = useCallback(async (input: UpdateProfileInput) => {
    const updated = await services.auth.updateProfile(input);
    useAuthStore.getState().setUser(updated);
    return updated;
  }, []);

  return {
    user,
    status,
    isAuthenticated,
    isLoading,
    isSessionExpired,
    hasCheckedSession,
    isDevPreview: store.isDevPreview,
    login,
    signup,
    continueWithGoogle,
    linkGoogleAccount,
    logout,
    logoutAll,
    refreshAuth,
    updateProfile,
  };
}
