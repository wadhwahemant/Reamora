"use client";

import { Loader2 } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { ROUTES } from "@/constants";
import { migrateLocalCollectionsIfNeeded } from "@/features/library/utils/local-collections-migration";
import { isDevPreviewEnabled, seedDevPreviewLibrary } from "@/lib/dev-preview";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { services } from "@/services";
import { useAuthStore, useLibraryStore, useSettingsStore } from "@/stores";
import { DevPreviewBanner } from "./DevPreviewBanner";

export async function hydrateAuthenticatedSession(): Promise<boolean> {
  const user = await services.auth.getCurrentUser();
  if (!user) {
    if (isDevPreviewEnabled()) {
      useAuthStore.getState().enterDevPreview("USER");
      seedDevPreviewLibrary();
      return true;
    }
    useAuthStore.getState().clearAuth();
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
  useEffect(() => {
    let active = true;

    void hydrateAuthenticatedSession().catch(() => {
      if (active) {
        useAuthStore.getState().clearAuth();
      }
    });

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return () => {
        active = false;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (!active) return;
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
        void hydrateAuthenticatedSession();
      } else if (event === "SIGNED_OUT") {
        useAuthStore.getState().clearAuth();
        useLibraryStore.getState().resetLibrary();
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return (
    <>
      {children}
      <DevPreviewBanner />
    </>
  );
}

export function AuthGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, hasCheckedSession } = useAuthStore();

  useEffect(() => {
    if (hasCheckedSession && !isAuthenticated) {
      const nextUrl = pathname ? `?next=${encodeURIComponent(pathname)}` : "";
      router.replace(`${ROUTES.LOGIN}${nextUrl}`);
    }
  }, [hasCheckedSession, isAuthenticated, pathname, router]);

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
