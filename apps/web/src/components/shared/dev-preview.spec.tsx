import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isDevPreviewEnabled, DEV_PREVIEW_USER_IDS } from "@/lib/dev-preview";
import { services } from "@/services";
import { useAuthStore, useLibraryStore } from "@/stores";
import { AuthGuard, hydrateAuthenticatedSession } from "./auth-session-provider";
import { DevPreviewBanner } from "./DevPreviewBanner";

const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
  usePathname: () => "/home",
}));

describe("Development Preview Mode", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    replaceMock.mockReset();
    useAuthStore.getState().clearAuth();
    useLibraryStore.getState().resetLibrary();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("cannot be enabled in production even when NEXT_PUBLIC_DEV_PREVIEW_MODE is true", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_DEV_PREVIEW_MODE", "true");

    expect(isDevPreviewEnabled()).toBe(false);

    useAuthStore.getState().enterDevPreview("ADMIN");
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().isDevPreview).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
  });

  it("opens protected routes in development preview mode without login and switches USER/ADMIN", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_DEV_PREVIEW_MODE", "true");

    vi.spyOn(services.auth, "getCurrentUser").mockResolvedValue(null);

    const hydrated = await hydrateAuthenticatedSession();
    expect(hydrated).toBe(true);

    const state = useAuthStore.getState();
    expect(state.isDevPreview).toBe(true);
    expect(state.isAuthenticated).toBe(true);
    expect(state.user?.id).toBe(DEV_PREVIEW_USER_IDS.USER);
    expect(state.user?.role).toBe("USER");

    render(
      <AuthGuard>
        <div>Protected Home Content</div>
        <DevPreviewBanner />
      </AuthGuard>
    );

    expect(screen.getByText("Protected Home Content")).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalled();
    expect(screen.getByText("DEV PREVIEW · USER")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Switch to ADMIN" }));
    expect(screen.getByText("DEV PREVIEW · ADMIN")).toBeInTheDocument();
    expect(useAuthStore.getState().user?.id).toBe(DEV_PREVIEW_USER_IDS.ADMIN);
    expect(useAuthStore.getState().user?.role).toBe("ADMIN");
  });

  it("redirects to /login when preview mode is disabled", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_DEV_PREVIEW_MODE", "false");

    vi.spyOn(services.auth, "getCurrentUser").mockResolvedValue(null);

    const hydrated = await hydrateAuthenticatedSession();
    expect(hydrated).toBe(false);

    render(
      <AuthGuard>
        <div>Protected Home Content</div>
      </AuthGuard>
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/login?next=%2Fhome");
    });
    expect(screen.queryByText("Protected Home Content")).not.toBeInTheDocument();
  });

  it("uses real Supabase user session when authenticated even if dev preview flag is enabled", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_DEV_PREVIEW_MODE", "true");

    vi.spyOn(services.auth, "getCurrentUser").mockResolvedValue({
      id: "real-user-123",
      email: "real@reamora.app",
      displayName: "Real Reader",
      avatarUrl: null,
      role: "USER",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    vi.spyOn(services.settings, "getPreferences").mockResolvedValue(null as never);
    vi.spyOn(services.library, "listBooks").mockResolvedValue([]);
    vi.spyOn(services.progress, "listRecentProgress").mockResolvedValue([]);
    vi.spyOn(services.collections, "listCollections").mockResolvedValue([]);

    await hydrateAuthenticatedSession();

    const state = useAuthStore.getState();
    expect(state.isDevPreview).toBe(false);
    expect(state.user?.id).toBe("real-user-123");
  });

  it("isolates Dev Preview Mode from unavailable backend services without triggering Failed to fetch", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_DEV_PREVIEW_MODE", "true");

    vi.spyOn(services.auth, "getCurrentUser").mockResolvedValue(null);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));

    await hydrateAuthenticatedSession();
    expect(useAuthStore.getState().isDevPreview).toBe(true);
    expect(useLibraryStore.getState().books.length).toBeGreaterThan(0);
    expect(useLibraryStore.getState().playlists.length).toBeGreaterThan(0);

    // None of these UI exploration calls should touch the network
    const access = await services.companion.getVoiceConversationAccess();
    expect(access.hasAccess).toBe(false);
    expect(access.plans).toHaveLength(3);

    const cols = await services.collections.listCollections();
    expect(cols.length).toBeGreaterThan(0);

    const created = await services.collections.createCollection({
      title: "Local Preview List",
      visibility: "PRIVATE",
    });
    expect(created.title).toBe("Local Preview List");

    await services.progress.saveProgress({
      bookId: useLibraryStore.getState().books[0].id,
      chapterId: "",
      textSegmentId: "",
      pageNumber: 2,
      audioOffsetSeconds: 10,
      progressPercentage: 40,
    });

    await services.settings.updatePreferences({ theme: "dark" });

    let streamedText = "";
    await services.companion.streamMessage({
      conversationId: "00000000-0000-4000-8000-00000000c999",
      content: "Explain this paragraph",
      helpAction: "EXPLAIN_PARAGRAPH",
      onToken: (delta) => {
        streamedText += delta;
      },
    });
    expect(streamedText).toContain("[Dev Preview]");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
