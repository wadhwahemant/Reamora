import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { services } from "@/services";
import { useLibraryStore, useSettingsStore } from "@/stores";
import { AppearanceStudioDialog } from "./AppearanceStudioDialog";
import { useBookNarration } from "../hooks/use-book-narration";

const BOOK_ID = "00000000-0000-4000-8000-000000000020";
const SEG_1 = "00000000-0000-4000-8000-000000000031";
const SEG_2 = "00000000-0000-4000-8000-000000000032";

describe("Living Narrator Phase 2 (Frontend)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useLibraryStore.getState().resetLibrary();
    useSettingsStore.getState().setNarratorChattiness("MEDIUM");
  });

  it("updates AI Chattiness immediately in AppearanceStudioDialog and persists preference", () => {
    const updatePrefsSpy = vi
      .spyOn(services.settings, "updatePreferences")
      .mockResolvedValue({} as never);

    render(<AppearanceStudioDialog open={true} onOpenChange={vi.fn()} />);

    expect(screen.getByText("AI Chattiness")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Choose how often your narrator shares thoughts and reactions while you read."
      )
    ).toBeInTheDocument();

    const chattinessSection = screen.getByRole("region", { name: "AI Chattiness" });
    fireEvent.click(within(chattinessSection).getByRole("button", { name: /^More/i }));
    expect(useSettingsStore.getState().narratorChattiness).toBe("MORE");
    expect(updatePrefsSpy).toHaveBeenCalledWith({ narratorChattiness: "MORE" });

    fireEvent.click(within(chattinessSection).getByRole("button", { name: /^None/i }));
    expect(useSettingsStore.getState().narratorChattiness).toBe("NONE");
    expect(updatePrefsSpy).toHaveBeenCalledWith({ narratorChattiness: "NONE" });
  });

  it("skips reaction evaluation when chattiness is NONE and plays/resumes when eligible", async () => {
    const evalSpy = vi.spyOn(services.library, "evaluateNarratorReaction");
    const genNarrationSpy = vi
      .spyOn(services.library, "generateSegmentNarration")
      .mockResolvedValue({
        audioUrl: "https://storage.local/seg-2.mp3",
      } as never);

    const bookAudio = {
      src: "",
      paused: true,
      currentTime: 0,
      duration: 10,
      playbackRate: 1,
      volume: 0.85,
      play: vi.fn().mockResolvedValue(undefined),
      pause: vi.fn(),
      load: vi.fn(),
      removeAttribute: vi.fn(),
    } as unknown as HTMLAudioElement;

    const reactionAudio = {
      src: "",
      paused: true,
      currentTime: 0,
      volume: 0.85,
      play: vi.fn().mockResolvedValue(undefined),
      pause: vi.fn(),
    } as unknown as HTMLAudioElement;

    const segments = [
      {
        id: SEG_1,
        index: 0,
        sectionIndex: 0,
        sectionTitle: "Chapter 1",
        type: "paragraph" as const,
        text: "She revealed the hidden letter.",
        pageNumber: 1,
      },
      {
        id: SEG_2,
        index: 1,
        sectionIndex: 0,
        sectionTitle: "Chapter 1",
        type: "paragraph" as const,
        text: "The room fell silent.",
        pageNumber: 1,
      },
    ];

    useSettingsStore.getState().setNarratorChattiness("NONE");
    const { result } = renderHook(() =>
      useBookNarration({
        bookId: BOOK_ID,
        segments,
        audioRef: { current: bookAudio },
        reactionAudioRef: { current: reactionAudio },
      })
    );

    await act(async () => {
      await result.current.handleSegmentEnded();
    });

    expect(evalSpy).not.toHaveBeenCalled();
    expect(genNarrationSpy).toHaveBeenCalled();

    // Switch chattiness to MEDIUM and reset to segment 0
    act(() => {
      useSettingsStore.getState().setNarratorChattiness("MEDIUM");
      result.current.goToSegment(0, false);
    });

    evalSpy.mockResolvedValueOnce({
      eligible: true,
      chattiness: "MEDIUM",
      reason: "REACTION_GENERATED",
      cached: false,
      reaction: {
        id: "rx-1",
        bookId: BOOK_ID,
        textSegmentId: SEG_1,
        segmentIndex: 0,
        narratorId: "11110000-0000-4000-8000-000000000001",
        chattinessLevel: "MEDIUM",
        reactionType: "unexpected_revelation",
        importance: 0.9,
        reactionText: "Now that explains the missing key!",
        emotion: "surprise",
        recommendedTiming: "after_segment",
        audioUrl: "https://storage.local/reaction-1.mp3",
        expiresAt: null,
        createdAt: "2026-12-26T12:00:00Z",
      },
    });

    await act(async () => {
      await result.current.handleSegmentEnded();
    });

    expect(result.current.activeReaction?.reactionText).toBe(
      "Now that explains the missing key!"
    );
    expect(reactionAudio.play).toHaveBeenCalled();

    // Skipping or ending reaction resumes original book at segment 1
    await act(async () => {
      result.current.skipReaction();
    });
    expect(result.current.activeReaction).toBeNull();
    expect(result.current.currentSegmentIndex).toBe(1);
  });

  it("continues book narration normally if reaction evaluation fails", async () => {
    vi.spyOn(services.library, "evaluateNarratorReaction").mockRejectedValue(
      new Error("Network error")
    );
    const genNarrationSpy = vi
      .spyOn(services.library, "generateSegmentNarration")
      .mockResolvedValue({
        audioUrl: "https://storage.local/seg-2.mp3",
      } as never);

    const bookAudio = {
      src: "",
      paused: true,
      currentTime: 0,
      duration: 10,
      playbackRate: 1,
      volume: 0.85,
      play: vi.fn().mockResolvedValue(undefined),
      pause: vi.fn(),
      load: vi.fn(),
      removeAttribute: vi.fn(),
    } as unknown as HTMLAudioElement;

    const segments = [
      {
        id: SEG_1,
        index: 0,
        sectionIndex: 0,
        sectionTitle: "Chapter 1",
        type: "paragraph" as const,
        text: "Segment one.",
        pageNumber: 1,
      },
      {
        id: SEG_2,
        index: 1,
        sectionIndex: 0,
        sectionTitle: "Chapter 1",
        type: "paragraph" as const,
        text: "Segment two.",
        pageNumber: 1,
      },
    ];

    const { result } = renderHook(() =>
      useBookNarration({
        bookId: BOOK_ID,
        segments,
        audioRef: { current: bookAudio },
      })
    );

    await act(async () => {
      await result.current.handleSegmentEnded();
    });

    await waitFor(() => {
      expect(genNarrationSpy).toHaveBeenCalled();
    });
    expect(result.current.activeReaction).toBeNull();
    expect(result.current.currentSegmentIndex).toBe(1);
  });
});
