import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { services } from "@/services";
import { useAuthStore, useSettingsStore } from "@/stores";
import { NarratorsView } from "./NarratorsView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/narrators",
}));

describe("NarratorsView 11-language catalogue & filtering", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({
      user: {
        id: "u-1",
        email: "reader@reamora.app",
        displayName: "Reader",
        avatarUrl: null,
        createdAt: "2026-12-28T00:00:00.000Z",
        updatedAt: "2026-12-28T00:00:00.000Z",
      },
      isAuthenticated: true,
      hasCheckedSession: true,
      isLoading: false,
    });
    useSettingsStore.setState({
      defaultNarratorId: "11110000-0000-4000-8000-000000000001",
    });
  });

  it("renders all 11 language filters and filters remote narrators by language", async () => {
    vi.spyOn(services.narrators, "listNarrators").mockResolvedValue([
      {
        id: "11110000-0000-4000-8000-000000000001",
        name: "Aarohi Sharma",
        description: "Warm English storyteller.",
        provider: "SARVAM",
        providerVoiceId: "simran_en_customer",
        language: "en-IN",
        genderLabel: "Female",
        previewAudioKey: null,
        isActive: true,
        isDefault: true,
        isFavourite: false,
        createdAt: "2026-12-28T00:00:00.000Z",
      },
      {
        id: "11110000-0000-4000-8000-000000000027",
        name: "Pooja Patel",
        description: "Warm Gujarati narrator.",
        provider: "SARVAM",
        providerVoiceId: "pooja_gu_conversational",
        language: "gu-IN",
        genderLabel: "Female",
        previewAudioKey: null,
        isActive: true,
        isDefault: false,
        isFavourite: false,
        createdAt: "2026-12-28T00:00:00.000Z",
      },
      {
        id: "11110000-0000-4000-8000-000000000035",
        name: "Debasish Mohanty",
        description: "Rich Odia narrator.",
        provider: "SARVAM",
        providerVoiceId: "debasish_or_narration",
        language: "od-IN",
        genderLabel: "Male",
        previewAudioKey: null,
        isActive: true,
        isDefault: false,
        isFavourite: false,
        createdAt: "2026-12-28T00:00:00.000Z",
      },
    ]);

    render(<NarratorsView />);

    await waitFor(() => {
      expect(screen.getByText("Pooja Patel")).toBeInTheDocument();
      expect(screen.getByText("Debasish Mohanty")).toBeInTheDocument();
    });

    // All 11 language filter buttons are present
    const langGroup = screen.getByRole("group", { name: "Filter narrators by language" });
    expect(langGroup.querySelectorAll("button")).toHaveLength(12); // All Languages + 11 languages

    fireEvent.click(screen.getByRole("button", { name: /Gujarati/i }));
    expect(screen.getByText("Pooja Patel")).toBeInTheDocument();
    expect(screen.queryByText("Debasish Mohanty")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Odia/i }));
    expect(screen.getByText("Debasish Mohanty")).toBeInTheDocument();
    expect(screen.queryByText("Pooja Patel")).not.toBeInTheDocument();
  });
});
