import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NARRATORS_MOCK } from "@/features/narrators";
import { services } from "@/services";
import { useAuthStore, useSettingsStore } from "@/stores";
import { OnboardingView } from "./OnboardingView";

const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    replace: replaceMock,
  }),
  usePathname: () => "/onboarding",
}));

describe("OnboardingView voice preview audition", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({
      user: {
        id: "u-onboard-1",
        email: "listener@reamora.app",
        displayName: "Hemant",
        avatarUrl: null,
        createdAt: "2026-12-26T00:00:00.000Z",
        updatedAt: "2026-12-26T00:00:00.000Z",
      },
      isAuthenticated: true,
      hasCheckedSession: true,
      isLoading: false,
    });
    useSettingsStore.getState().setDefaultNarratorId(NARRATORS_MOCK[0].id);

    vi.spyOn(services.narrators, "listNarrators").mockResolvedValue([]);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  });

  it("lets authenticated users preview each narrator speaking a Reamora promotional statement on Step 2", async () => {
    const previewSpy = vi.spyOn(services.narrators, "generatePreview").mockResolvedValue({
      narratorId: NARRATORS_MOCK[1].id,
      provider: "SARVAM",
      providerVoiceId: NARRATORS_MOCK[1].sarvamSpeaker,
      model: "bulbul:v4-flash",
      languageCode: "en-IN",
      audioUrl: "https://example.supabase.co/rohan-preview.mp3",
      streamUrl: `/api/v1/narrators/${NARRATORS_MOCK[1].id}/preview/stream`,
      storageKey: `system/narrators/${NARRATORS_MOCK[1].id}/preview-reamora-v1.mp3`,
      cached: false,
    });

    render(<OnboardingView />);

    // Advance from Step 1 to Step 2
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    expect(screen.getByText(/Choose your default narrator/i)).toBeInTheDocument();
    expect(screen.getByText(/Welcome to Reamora\./i)).toBeInTheDocument();

    const listenButtons = screen.getAllByRole("button", {
      name: /Listen to .* voice preview/i,
    });
    expect(listenButtons).toHaveLength(6);

    fireEvent.click(
      screen.getByRole("button", { name: /Listen to Rohan Mehta voice preview/i })
    );

    await waitFor(() => {
      expect(previewSpy).toHaveBeenCalledWith(NARRATORS_MOCK[1].dbId, {
        languageCode: "en-IN",
      });
    });

    await waitFor(() => {
      expect(screen.getByText(/Speaking as Rohan Mehta/i)).toBeInTheDocument();
    });

    // Moving to Step 3 stops preview playback and offers companion voice preview
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    expect(screen.getByText(/Tailor your Story Companion/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Preview .* companion voice/i })).toBeInTheDocument();
  });
});
