"use client";

import { Loader2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useEffect, useMemo, type ReactNode } from "react";
import { ROUTES } from "@/constants";
import { migrateLocalCollectionsIfNeeded } from "@/features/library/utils/local-collections-migration";
import { clearCsrfToken } from "@/lib/api/client";
import { isDevPreviewEnabled, seedDevPreviewLibrary } from "@/lib/dev-preview";
import { services } from "@/services";
import {
  useAuthStore,
  useLibraryStore,
  useSettingsStore,
  type AuthStatus,
} from "@/stores";
import type { User } from "@/types";
import { DevPreviewBanner } from "./DevPreviewBanner";

export interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  isAuthenticated: boolean;
  isLoading: boolean;
  isSessionExpired: boolean;
  hasCheckedSession: boolean;
  refreshAuth: () => Promise<boolean>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

const AUTH_BROADCAST_CHANNEL = "reamora_auth_events";

export function notifyAuthBroadcast(event: "signed_out" | "signed_in"): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return;
  }
  try {
    const channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
    channel.postMessage({ type: event });
    channel.close();
  } catch {
    // Ignore BroadcastChannel errors in restricted environments
  }
}

export async function hydrateAuthenticatedSession(): Promise<boolean> {
  const user = await services.auth.getCurrentUser();
  if (!user) {
    if (isDevPreviewEnabled()) {
      useAuthStore.getState().enterDevPreview("USER");
      seedDevPreviewLibrary();
      return true;
    }
    if (!useAuthStore.getState().isSessionExpired) {
      useAuthStore.getState().clearAuth();
    }
    useLibraryStore.getState().resetLibrary();
    return false;
  }

  useAuthStore.getState().setUser(user);
  useSettingsStore.getState().syncReaderAppearanceForUser(user.id);

  const [prefsResult, booksResult, progressResult] = await Promise.allSettled([
    services.settings.getPreferences(),
    services.library.listBooks(),
    services.progress.listRecentProgress(),
  ]);

  useSettingsStore.getState().hydrateFromServer({
    prefs: prefsResult.status === "fulfilled" ? prefsResult.value : null,
    displayName: user.displayName,
    email: user.email,
  });

  if (booksResult.status === "fulfilled") {
    useLibraryStore
      .getState()
      .syncFromServer(
        booksResult.value,
        progressResult.status === "fulfilled" ? progressResult.value : []
      );

    await migrateLocalCollectionsIfNeeded({
      userId: user.id,
      serverBooks: booksResult.value,
      importFn: (items) => services.collections.importLocalCollections(items),
    });
  }

  try {
    useLibraryStore.getState().setCollectionsLoading(true);
    const collections = await services.collections.listCollections();
    useLibraryStore.getState().syncCollectionsFromServer(collections);
  } catch (err) {
    useLibraryStore
      .getState()
      .setCollectionsError(
        err instanceof Error ? err.message : "Could not load collections."
      );
  }

  return true;
}

export function AuthSessionProvider({ children }: { children: ReactNode }) {
  const { user, status, isAuthenticated, isLoading, isSessionExpired, hasCheckedSession } =
    useAuthStore();

  const refreshAuth = useCallback(async () => {
    return hydrateAuthenticatedSession();
  }, []);

  const signOut = useCallback(async () => {
    await services.auth.logout();
    clearCsrfToken();
    useAuthStore.getState().clearAuth();
    useLibraryStore.getState().resetLibrary();
    useSettingsStore.getState().setTheme("light");
    notifyAuthBroadcast("signed_out");
  }, []);

  useEffect(() => {
    let active = true;

    void hydrateAuthenticatedSession().catch(() => {
      if (active) {
        useAuthStore.getState().clearAuth();
      }
    });

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        useAuthStore.getState().isAuthenticated &&
        !useAuthStore.getState().isDevPreview
      ) {
        void services.auth.getCurrentUser().then((current) => {
          if (!active) return;
          if (!current) {
            clearCsrfToken();
            useAuthStore.getState().markSessionExpired();
            useLibraryStore.getState().resetLibrary();
          } else {
            useAuthStore.getState().setUser(current);
          }
        });
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
        channel.onmessage = (event: MessageEvent<{ type?: string }>) => {
          if (!active) return;
          if (event.data?.type === "signed_out") {
            clearCsrfToken();
            useAuthStore.getState().clearAuth();
            useLibraryStore.getState().resetLibrary();
          } else if (event.data?.type === "signed_in") {
            void hydrateAuthenticatedSession();
          }
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      channel?.close();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      isAuthenticated,
      isLoading,
      isSessionExpired,
      hasCheckedSession,
      refreshAuth,
      signOut,
    }),
    [
      user,
      status,
      isAuthenticated,
      isLoading,
      isSessionExpired,
      hasCheckedSession,
      refreshAuth,
      signOut,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <DevPreviewBanner />
    </AuthContext.Provider>
  );
}

export const AuthProvider = AuthSessionProvider;

export function AuthGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, hasCheckedSession, isSessionExpired } = useAuthStore();

  useEffect(() => {
    if (hasCheckedSession && !isAuthenticated) {
      const params = new URLSearchParams();
      if (pathname) {
        params.set("next", pathname);
      }
      if (isSessionExpired) {
        params.set("error", "session_expired");
      }
      const query = params.toString();
      router.replace(`${ROUTES.LOGIN}${query ? `?${query}` : ""}`);
    }
  }, [hasCheckedSession, isAuthenticated, isSessionExpired, pathname, router]);

  if (!hasCheckedSession || !isAuthenticated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
        <p className="text-sm">Verifying your reading session...</p>
      </div>
    );
  }

  return <>{children}</>;
}

export const ProtectedRoute = AuthGuard;

export function GuestOnlyRoute({
  children,
  redirectTo = ROUTES.APP_HOME,
}: {
  children: ReactNode;
  redirectTo?: string;
}) {
  const router = useRouter();
  const { isAuthenticated, hasCheckedSession } = useAuthStore();

  useEffect(() => {
    if (hasCheckedSession && isAuthenticated) {
      router.replace(redirectTo);
    }
  }, [hasCheckedSession, isAuthenticated, redirectTo, router]);

  if (!hasCheckedSession || isAuthenticated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
        <p className="text-sm">Preparing Reamora...</p>
      </div>
    );
  }

  return <>{children}</>;
}
