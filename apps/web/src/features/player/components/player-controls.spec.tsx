import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { services } from "@/services";
import { useLibraryStore, useSettingsStore } from "@/stores";
import { useAskNarrator } from "../hooks/use-ask-narrator";
import { useBookNarration } from "../hooks/use-book-narration";
import { BookPlayerBar } from "./BookPlayerBar";

const BOOK_ID = "00000000-0000-4000-8000-000000000020";
const SEG_1 = "00000000-0000-4000-8000-000000000031";
const SEG_2 = "00000000-0000-4000-8000-000000000032";

const SEGMENTS = [
  {
    id: SEG_1,
    index: 0,
    sectionIndex: 0,
    sectionTitle: "Chapter 1",
    type: "paragraph" as const,
    text: "First paragraph of the chapter.",
    pageNumber: 1,
  },
  {
    id: SEG_2,
    index: 1,
    sectionIndex: 0,
    sectionTitle: "Chapter 1",
    type: "paragraph" as const,
    text: "Second paragraph of the chapter.",
    pageNumber: 1,
  },
];

function createMockAudioElement(durationSec = 24) {
  return {
    src: "",
    paused: true,
    currentTime: 0,
    duration: durationSec,
    playbackRate: 1,
    volume: 0.7,
    play: vi.fn().mockImplementation(function (this: { paused: boolean }) {
      this.paused = false;
      return Promise.resolve();
    }),
    pause: vi.fn().mockImplementation(function (this: { paused: boolean }) {
      this.paused = true;
    }),
    load: vi.fn(),
    removeAttribute: vi.fn(),
  } as unknown as HTMLAudioElement;
}

describe("BookPlayerBar & Audio Controls", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useLibraryStore.getState().resetLibrary();
    useSettingsStore.getState().setNarrationSpeed(1.0);
    useSettingsStore.getState().setVolume(0.7);
    if (useSettingsStore.getState().isMuted) {
      useSettingsStore.getState().toggleMute();
    }
  });

  it("renders speed dropdown options (0.75x..2x), separate audio progress, and volume slider", () => {
    const onSpeedChange = vi.fn();
    const onToggleMute = vi.fn();
    const onSeekAudio = vi.fn();

    render(
      <BookPlayerBar
        title="The Glass Citadel"
        segmentIndex={0}
        totalSegments={10}
        currentPage={3}
        totalPages={20}
        bookProgressPercentage={15}
        narratorId="11110000-0000-4000-8000-000000000001"
        playbackSpeed={1}
        volume={0.7}
        isMuted={false}
        isPlaying={false}
        isGenerating={false}
        currentTime={4}
        duration={24}
        onTogglePlay={vi.fn()}
        onPreviousSegment={vi.fn()}
        onNextSegment={vi.fn()}
        onSeekAudio={onSeekAudio}
        onSeekBookProgress={vi.fn()}
        onSpeedChange={onSpeedChange}
        onNarratorChange={vi.fn()}
        onVolumeChange={vi.fn()}
        onToggleMute={onToggleMute}
      />
    );

    expect(screen.getByLabelText("Book reading progress")).toBeInTheDocument();
    expect(screen.getByLabelText("Audio segment progress")).toBeInTheDocument();
    expect(screen.getByLabelText("Volume")).toBeInTheDocument();
    expect(screen.getByLabelText("Audio segment time")).toHaveTextContent("0:04 / 0:24");

    fireEvent.click(screen.getByRole("button", { name: "Playback speed" }));
    for (const label of ["0.75x", "1x", "1.25x", "1.5x", "1.75x", "2x"]) {
      expect(screen.getAllByText(label).length).toBeGreaterThanOrEqual(1);
    }

    fireEvent.click(screen.getByText("1.5x"));
    expect(onSpeedChange).toHaveBeenCalledWith(1.5);

    fireEvent.click(screen.getByRole("button", { name: "Mute" }));
    expect(onToggleMute).toHaveBeenCalled();
  });

  it("applies speed & volume immediately, persists preferences, and preserves them across segments", async () => {
    vi.spyOn(services.settings, "updatePreferences").mockResolvedValue({} as never);
    vi.spyOn(services.library, "generateSegmentNarration").mockResolvedValue({
      audioUrl: "https://storage.local/seg.mp3",
    } as never);

    const bookAudio = createMockAudioElement(30);
    const reactionAudio = createMockAudioElement(8);

    const { result } = renderHook(() =>
      useBookNarration({
        bookId: BOOK_ID,
        segments: SEGMENTS,
        audioRef: { current: bookAudio },
        reactionAudioRef: { current: reactionAudio },
      })
    );

    // Default volume = 70%
    expect(result.current.volume).toBeCloseTo(0.7);
    expect(bookAudio.volume).toBeCloseTo(0.7);

    act(() => {
      result.current.setPlaybackSpeed(1.5);
    });
    expect(useSettingsStore.getState().narrationSpeed).toBe(1.5);
    expect(bookAudio.playbackRate).toBe(1.5);
    expect(reactionAudio.playbackRate).toBe(1.5);

    // Change volume and test mute/unmute restoration without pausing playback
    act(() => {
      result.current.setVolume(0.45);
    });
    expect(useSettingsStore.getState().volume).toBeCloseTo(0.45);
    expect(bookAudio.volume).toBeCloseTo(0.45);
    expect(reactionAudio.volume).toBeCloseTo(0.45);

    act(() => {
      result.current.toggleMute();
    });
    expect(result.current.isMuted).toBe(true);
    expect(bookAudio.volume).toBe(0);
    expect(bookAudio.pause).not.toHaveBeenCalled();

    act(() => {
      result.current.toggleMute();
    });
    expect(result.current.isMuted).toBe(false);
    expect(result.current.volume).toBeCloseTo(0.45);
    expect(bookAudio.volume).toBeCloseTo(0.45);

    // Switching segments preserves speed and volume while resetting segment progress
    await act(async () => {
      result.current.goToSegment(1, true);
    });
    await waitFor(() => {
      expect(result.current.currentSegmentIndex).toBe(1);
    });
    expect(bookAudio.playbackRate).toBe(1.5);
    expect(bookAudio.volume).toBeCloseTo(0.45);
    expect(result.current.currentTime).toBe(0);
  });

  it("supports seeking forward/backward (including while paused) and updates progress on timeupdate", () => {
    const bookAudio = createMockAudioElement(40);
    const { result } = renderHook(() =>
      useBookNarration({
        bookId: BOOK_ID,
        segments: SEGMENTS,
        audioRef: { current: bookAudio },
      })
    );

    // Seek forward while paused
    act(() => {
      result.current.seekTo(18);
    });
    expect(bookAudio.currentTime).toBe(18);
    expect(result.current.currentTime).toBe(18);
    expect(result.current.currentSegmentIndex).toBe(0);
    expect(result.current.isPlaying).toBe(false);

    // Seek backward
    act(() => {
      result.current.seekTo(6);
    });
    expect(bookAudio.currentTime).toBe(6);
    expect(result.current.currentTime).toBe(6);

    // Simulate audio playback timeupdate
    bookAudio.currentTime = 12;
    act(() => {
      result.current.handleTimeUpdate();
    });
    expect(result.current.currentTime).toBe(12);
  });

  it("applies consistent speed and volume to Ask Your Narrator spoken answers", async () => {
    useSettingsStore.getState().setNarrationSpeed(1.25);
    useSettingsStore.getState().setVolume(0.6);

    const createdAudios: HTMLAudioElement[] = [];
    const OriginalAudio = globalThis.Audio;
    globalThis.Audio = vi.fn().mockImplementation(function (src?: string) {
      const el = createMockAudioElement(10);
      el.src = src ?? "";
      createdAudios.push(el);
      return el;
    }) as unknown as typeof Audio;

    try {
      const { result } = renderHook(() =>
        useAskNarrator({
          bookId: BOOK_ID,
          segments: SEGMENTS,
          currentSegmentIndex: 0,
          narratorId: "11110000-0000-4000-8000-000000000001",
          onBeforePlayAnswer: vi.fn(),
        })
      );

      await act(async () => {
        await result.current.playAnswerAudio({
          id: "ans-1",
          role: "narrator",
          content: "Here is what happened.",
          audioUrl: "https://storage.local/answer.mp3",
          createdAt: "2026-12-26T12:00:00Z",
        });
      });

      expect(createdAudios).toHaveLength(1);
      expect(createdAudios[0].playbackRate).toBe(1.25);
      expect(createdAudios[0].volume).toBeCloseTo(0.6);

      // Live updates propagate to active Ask Your Narrator audio
      act(() => {
        useSettingsStore.getState().setNarrationSpeed(1.75);
        useSettingsStore.getState().setVolume(0.35);
      });
      expect(createdAudios[0].playbackRate).toBe(1.75);
      expect(createdAudios[0].volume).toBeCloseTo(0.35);
    } finally {
      globalThis.Audio = OriginalAudio;
    }
  });

  it("resumes from saved segment/offset, hits audio cache on togglePlay, and evicts exact cache key on retryCurrentSegment", async () => {
    vi.spyOn(services.settings, "updatePreferences").mockResolvedValue({} as never);
    const generateSpy = vi
      .spyOn(services.library, "generateSegmentNarration")
      .mockResolvedValueOnce({ audioUrl: "https://storage.local/seg2-first.mp3" } as never)
      .mockResolvedValueOnce({ audioUrl: "https://storage.local/seg2-retried.mp3" } as never);

    useLibraryStore.setState({
      readingPositions: {
        [BOOK_ID]: {
          bookId: BOOK_ID,
          textSegmentId: SEG_2,
          segmentIndex: 1,
          audioOffsetSeconds: 9,
          narratorId: "11110000-0000-4000-8000-000000000001",
          playbackSpeed: 1,
          updatedAt: "2026-12-26T12:00:00Z",
        },
      },
    });

    const mockAudio = createMockAudioElement(30);
    const audioRef = { current: mockAudio };

    const { result } = renderHook(() =>
      useBookNarration({
        bookId: BOOK_ID,
        segments: SEGMENTS,
        audioRef,
      })
    );

    // Initializes at saved segment index 1 (SEG_2) and saved offset 9s
    expect(result.current.currentSegmentIndex).toBe(1);
    expect(result.current.currentTime).toBe(9);

    // First play fetches audio and caches under buildAudioCacheKey
    await act(async () => {
      await result.current.togglePlay();
    });
    expect(generateSpy).toHaveBeenCalledTimes(1);
    expect(mockAudio.src).toBe("https://storage.local/seg2-first.mp3");

    // Simulate metadata load restoring offset 9s, then pause
    act(() => {
      result.current.handleLoadedMetadata();
    });
    expect(mockAudio.currentTime).toBe(9);

    act(() => {
      (mockAudio as unknown as { paused: boolean }).paused = true;
      result.current.handlePlayStateChange(false);
    });

    // togglePlay hits the cache without calling generateSegmentNarration again
    await act(async () => {
      await result.current.togglePlay();
    });
    expect(generateSpy).toHaveBeenCalledTimes(1);

    // retryCurrentSegment evicts the exact cache key and fetches fresh audio
    await act(async () => {
      result.current.retryCurrentSegment();
    });
    await waitFor(() => {
      expect(generateSpy).toHaveBeenCalledTimes(2);
    });
    expect(mockAudio.src).toBe("https://storage.local/seg2-retried.mp3");
  });

  it("restores cached emotion metadata, non-zero duration, and playing state when replaying paused emotional segments", async () => {
    vi.spyOn(services.settings, "updatePreferences").mockResolvedValue({} as never);
    const generateSpy = vi
      .spyOn(services.library, "generateSegmentNarration")
      .mockResolvedValueOnce({
        audioUrl: "https://storage.local/seg1-anger-ev3.mp3",
        emotion: { emotion: "anger", intensity: 0.85, delivery: "emphatic" },
      } as never)
      .mockResolvedValueOnce({
        audioUrl: "https://storage.local/seg2-excited-ev3.mp3",
        emotion: { emotion: "excitement", intensity: 0.75, delivery: "energetic" },
      } as never);

    const mockAudio = createMockAudioElement(12);
    const { result } = renderHook(() =>
      useBookNarration({
        bookId: BOOK_ID,
        segments: SEGMENTS,
        audioRef: { current: mockAudio },
      })
    );

    // 1. Play segment 0 (anger) and simulate metadata loaded
    await act(async () => {
      result.current.goToSegment(0, true);
    });
    await waitFor(() => {
      expect(result.current.activeEmotion?.emotion).toBe("anger");
    });
    act(() => {
      result.current.handleLoadedMetadata();
    });
    expect(result.current.duration).toBe(12);

    // 2. Play segment 1 (excitement) and simulate metadata loaded
    await act(async () => {
      result.current.goToSegment(1, true);
    });
    await waitFor(() => {
      expect(result.current.activeEmotion?.emotion).toBe("excitement");
    });
    act(() => {
      result.current.handleLoadedMetadata();
    });

    // 3. Pause, then replay cached segment 0 -> must restore anger, duration 12, isPlaying true without regenerating
    act(() => {
      mockAudio.pause();
      result.current.handlePlayStateChange(false);
    });
    await act(async () => {
      result.current.goToSegment(0, true);
    });

    expect(generateSpy).toHaveBeenCalledTimes(2);
    expect(result.current.activeEmotion?.emotion).toBe("anger");
    expect(result.current.duration).toBe(12);
    expect(result.current.isPlaying).toBe(true);
    expect(mockAudio.src).toBe("https://storage.local/seg1-anger-ev3.mp3");

    // 4. Re-clicking segment 0 while paused/loaded with same src must not call audio.load() again
    const loadCallsBefore = (mockAudio.load as ReturnType<typeof vi.fn>).mock.calls.length;
    act(() => {
      mockAudio.pause();
      result.current.handlePlayStateChange(false);
    });
    await act(async () => {
      result.current.goToSegment(0, true);
    });
    expect((mockAudio.load as ReturnType<typeof vi.fn>).mock.calls.length).toBe(loadCallsBefore);
    expect(result.current.duration).toBe(12);
    expect(result.current.isPlaying).toBe(true);
    expect(result.current.activeEmotion?.emotion).toBe("anger");
  });
});
