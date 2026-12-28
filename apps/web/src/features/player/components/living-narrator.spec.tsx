import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { services } from "@/services";
import { useLibraryStore, usePlayerStore, useSettingsStore } from "@/stores";
import { AppearanceStudioDialog } from "./AppearanceStudioDialog";
import { BookPlayerBar } from "./BookPlayerBar";
import { useAskNarrator } from "../hooks/use-ask-narrator";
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
        "No interruptions. Your narrator only speaks when you ask."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Occasional reactions to interesting moments in the story."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "An expressive companion that reacts more frequently."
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

  it("prewarms reactions during playback with zero inter-segment delay, prevents audio overlap, cancels on seek, and allows Ask Your Narrator under NONE", async () => {
    vi.spyOn(services.library, "generateSegmentNarration").mockResolvedValue({
      audioUrl: "https://storage.local/seg-1.mp3",
    } as never);

    const evalSpy = vi
      .spyOn(services.library, "evaluateNarratorReaction")
      .mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  eligible: true,
                  chattiness: "MEDIUM",
                  reason: "REACTION_GENERATED",
                  cached: false,
                  reaction: {
                    id: "rx-slow",
                    bookId: BOOK_ID,
                    textSegmentId: SEG_1,
                    segmentIndex: 0,
                    narratorId: "11110000-0000-4000-8000-000000000001",
                    chattinessLevel: "MEDIUM",
                    reactionType: "unexpected_revelation",
                    importance: 0.9,
                    reactionText: "That pause says everything.",
                    emotion: "suspense",
                    recommendedTiming: "after_segment",
                    audioUrl: "https://storage.local/rx-slow.mp3",
                    expiresAt: null,
                    createdAt: "2026-12-26T12:00:00Z",
                  },
                }),
              150
            )
          )
      );

    const bookAudio = {
      src: "",
      paused: false,
      currentTime: 0,
      duration: 10,
      playbackRate: 1,
      volume: 0.85,
      play: vi.fn().mockResolvedValue(undefined),
      pause: vi.fn().mockImplementation(function (this: { paused: boolean }) {
        this.paused = true;
      }),
      load: vi.fn(),
      removeAttribute: vi.fn(),
    } as unknown as HTMLAudioElement;

    const reactionAudio = {
      src: "",
      paused: true,
      currentTime: 0,
      playbackRate: 1,
      volume: 0.85,
      play: vi.fn().mockImplementation(function (this: { paused: boolean }) {
        this.paused = false;
        return Promise.resolve();
      }),
      pause: vi.fn().mockImplementation(function (this: { paused: boolean }) {
        this.paused = true;
      }),
    } as unknown as HTMLAudioElement;

    const segments = [
      {
        id: SEG_1,
        index: 0,
        sectionIndex: 0,
        sectionTitle: "Chapter 1",
        type: "paragraph" as const,
        text: "He opened the locked drawer.",
        pageNumber: 1,
      },
      {
        id: SEG_2,
        index: 1,
        sectionIndex: 0,
        sectionTitle: "Chapter 1",
        type: "paragraph" as const,
        text: "Inside lay a torn photograph.",
        pageNumber: 1,
      },
    ];

    useSettingsStore.getState().setNarratorChattiness("MEDIUM");
    const { result } = renderHook(() =>
      useBookNarration({
        bookId: BOOK_ID,
        segments,
        audioRef: { current: bookAudio },
        reactionAudioRef: { current: reactionAudio },
      })
    );

    expect(usePlayerStore.getState().activeBookId).toBe(BOOK_ID);

    // Start playing segment 0; prewarm runs ahead of segment end
    await act(async () => {
      await result.current.togglePlay();
    });
    await waitFor(() => {
      expect(evalSpy).toHaveBeenCalledTimes(1);
    });
    // Wait for prewarm promise to settle while listener hears segment 0
    await act(async () => {
      await new Promise((r) => setTimeout(r, 200));
    });

    await act(async () => {
      await result.current.handleSegmentEnded();
    });

    expect(evalSpy).toHaveBeenCalledTimes(1);
    expect(bookAudio.pause).toHaveBeenCalled();
    expect(reactionAudio.play).toHaveBeenCalledTimes(1);
    expect(result.current.activeReaction?.reactionText).toBe("That pause says everything.");
    expect(result.current.isPlayingReaction).toBe(true);

    // Seeking away stops active commentary cleanly without audio overlap
    act(() => {
      result.current.goToSegment(1, false);
    });
    expect(reactionAudio.pause).toHaveBeenCalled();
    expect(result.current.activeReaction).toBeNull();
    expect(result.current.isPlayingReaction).toBe(false);

    // Switching chattiness to NONE still leaves manual Ask Your Narrator fully operational
    useSettingsStore.getState().setNarratorChattiness("NONE");
    vi.spyOn(services.companion, "createConversation").mockResolvedValue({
      id: "conv-1",
    } as never);
    const askSpy = vi
      .spyOn(services.companion, "streamMessage")
      .mockImplementation(async (params) => {
        params.onToken?.("The drawer held an old photograph from the harbor.");
        return {
          userMessage: {
            id: "msg-u1",
            conversationId: "conv-1",
            role: "USER",
            content: params.content,
            inputType: "TEXT",
            audioUrl: null,
            createdAt: "2026-12-26T12:00:00Z",
          },
          assistantMessage: {
            id: "msg-a1",
            conversationId: "conv-1",
            role: "ASSISTANT",
            content: "The drawer held an old photograph from the harbor.",
            inputType: "TEXT",
            audioUrl: null,
            createdAt: "2026-12-26T12:00:01Z",
          },
        };
      });

    const { result: askResult } = renderHook(() =>
      useAskNarrator({
        bookId: BOOK_ID,
        segments,
        currentSegmentIndex: 1,
        narratorId: "11110000-0000-4000-8000-000000000001",
        onBeforePlayAnswer: vi.fn(),
      })
    );

    await act(async () => {
      await askResult.current.askQuestion("What was inside the drawer?", true);
    });
    expect(askSpy).toHaveBeenCalled();
    expect(askResult.current.exchanges[1]?.content).toContain("old photograph");
  });

  it("renders chattiness selector and commentary banner inside BookPlayerBar", () => {
    const onChattinessChange = vi.fn();
    const onSkipReaction = vi.fn();

    render(
      <BookPlayerBar
        title="The Glass Citadel"
        segmentIndex={0}
        totalSegments={4}
        bookProgressPercentage={25}
        narratorId="11110000-0000-4000-8000-000000000001"
        narratorChattiness="MEDIUM"
        activeReaction={{
          reactionText: "What a turning point.",
          emotion: "surprise",
        }}
        isPlayingReaction={true}
        onChattinessChange={onChattinessChange}
        onSkipReaction={onSkipReaction}
        playbackSpeed={1}
        volume={0.8}
        isMuted={false}
        isPlaying={false}
        isGenerating={false}
        currentTime={0}
        duration={12}
        onTogglePlay={vi.fn()}
        onPreviousSegment={vi.fn()}
        onNextSegment={vi.fn()}
        onSeekBookProgress={vi.fn()}
        onSpeedChange={vi.fn()}
        onNarratorChange={vi.fn()}
        onVolumeChange={vi.fn()}
        onToggleMute={vi.fn()}
      />
    );

    expect(screen.getByText("Narrator Commentary")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Resume Book" }));
    expect(onSkipReaction).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Living Narrator Chattiness" }));
    fireEvent.click(screen.getByText("More"));
    expect(onChattinessChange).toHaveBeenCalledWith("MORE");
  });
});
