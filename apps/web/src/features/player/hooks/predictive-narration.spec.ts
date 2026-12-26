import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { services } from "@/services";
import { useLibraryStore, useSettingsStore } from "@/stores";
import { useBookNarration } from "./use-book-narration";

const BOOK_ID = "11111111-1111-4111-8111-111111111111";
const SEG_1 = "22222222-2222-4222-8222-222222222201";
const SEG_2 = "22222222-2222-4222-8222-222222222202";
const SEG_3 = "22222222-2222-4222-8222-222222222203";
const SEG_4 = "22222222-2222-4222-8222-222222222204";

const SEGMENTS: BookNarrationSegment[] = [
  { id: SEG_1, index: 0, sectionIndex: 1, sectionTitle: "Ch 1", pageNumber: 1, type: "paragraph", text: "One." },
  { id: SEG_2, index: 1, sectionIndex: 1, sectionTitle: "Ch 1", pageNumber: 1, type: "paragraph", text: "Two." },
  { id: SEG_3, index: 2, sectionIndex: 1, sectionTitle: "Ch 1", pageNumber: 2, type: "paragraph", text: "Three." },
  { id: SEG_4, index: 3, sectionIndex: 2, sectionTitle: "Ch 2", pageNumber: 3, type: "paragraph", text: "Four." },
];

function createMockAudioElement(): HTMLAudioElement {
  return {
    src: "",
    currentTime: 0,
    duration: 10,
    playbackRate: 1,
    volume: 1,
    paused: false,
    play: vi.fn().mockResolvedValue(undefined),
    pause: vi.fn(),
    load: vi.fn(),
  } as unknown as HTMLAudioElement;
}

describe("Phase 4 — Predictive Story Intelligence (Frontend Playback)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useLibraryStore.getState().resetLibrary();
    useSettingsStore.getState().setNarratorChattiness("NONE");
    vi.spyOn(services.progress, "saveProgress").mockResolvedValue({} as never);
    vi.spyOn(services.settings, "updatePreferences").mockResolvedValue({} as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("plays current segment immediately, triggers background predictive lookahead, and reuses pre-fetched audio", async () => {
    const audio = createMockAudioElement();

    const genSpy = vi
      .spyOn(services.library, "generateSegmentNarration")
      .mockImplementation(async (_bookId, params) => ({
        id: `audio-${params.textSegmentId}`,
        bookId: BOOK_ID,
        chapterId: "ch-1",
        textSegmentId: params.textSegmentId,
        narratorId: params.narratorId ?? "aarohi",
        provider: "sarvam",
        model: "bulbul:v4-flash",
        audioUrl: `https://audio.local/${params.textSegmentId}.mp3`,
        storageKey: `mock/${params.textSegmentId}.mp3`,
        streamUrl: null,
        expiresAt: null,
        durationSeconds: 5,
        characterCount: 10,
        generationStatus: "COMPLETED",
        cached: false,
        createdAt: "2026-12-26T00:00:00.000Z",
      }));

    // Predictive prepare stays pending; current playback must NOT wait for it
    const predictiveSpy = vi
      .spyOn(services.library, "preparePredictiveNarration")
      .mockImplementation(() => new Promise(() => undefined));

    const { result } = renderHook(() =>
      useBookNarration({
        bookId: BOOK_ID,
        segments: SEGMENTS,
        audioRef: { current: audio },
      })
    );

    await act(async () => {
      await result.current.togglePlay();
    });

    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(predictiveSpy).toHaveBeenCalledWith(
      BOOK_ID,
      expect.objectContaining({
        currentSegmentId: SEG_1,
        lookaheadWindow: 2,
        pregenerateAudio: true,
      }),
      expect.any(AbortSignal)
    );

    // Wait for SEG_2 prefetch to populate local cache
    await waitFor(() => {
      expect(genSpy).toHaveBeenCalledWith(
        BOOK_ID,
        expect.objectContaining({ textSegmentId: SEG_2 })
      );
    });

    const callsBeforeAdvance = genSpy.mock.calls.length;
    await act(async () => {
      await result.current.handleSegmentEnded();
    });

    // Advancing to SEG_2 uses cached audio without calling generateSegmentNarration for SEG_2 again
    expect(result.current.currentSegmentIndex).toBe(1);
    const seg2CallsAfter = genSpy.mock.calls
      .slice(callsBeforeAdvance)
      .filter((c) => c[1].textSegmentId === SEG_2);
    expect(seg2CallsAfter).toHaveLength(0);
  });

  it("cancels predictive work on narrator change, chapter jump, and book unmount, and falls back when prefetch fails", async () => {
    const audio = createMockAudioElement();

    const genSpy = vi
      .spyOn(services.library, "generateSegmentNarration")
      .mockImplementation(async (_bookId, params) => {
        // First prefetch for SEG_2 fails; on-demand playback must fall back cleanly
        if (params.textSegmentId === SEG_2 && genSpy.mock.calls.length === 2) {
          throw new Error("Prefetch failed");
        }
        return {
          id: `audio-${params.textSegmentId}-${params.narratorId}`,
          bookId: BOOK_ID,
          chapterId: "ch-1",
          textSegmentId: params.textSegmentId,
          narratorId: params.narratorId ?? "aarohi",
          provider: "sarvam",
          model: "bulbul:v4-flash",
          audioUrl: `https://audio.local/${params.textSegmentId}-${params.narratorId}.mp3`,
          storageKey: `mock/${params.textSegmentId}.mp3`,
          streamUrl: null,
          expiresAt: null,
          durationSeconds: 5,
          characterCount: 10,
          generationStatus: "COMPLETED",
          cached: false,
          createdAt: "2026-12-26T00:00:00.000Z",
        };
      });

    vi.spyOn(services.library, "preparePredictiveNarration").mockResolvedValue({
      scheduled: true,
      epoch: 1,
      lookaheadSegmentIds: [SEG_2, SEG_3],
      pregenSegmentIds: [SEG_2],
      skippedDuplicateIds: [],
    });

    const cancelSpy = vi
      .spyOn(services.library, "cancelPredictiveNarration")
      .mockResolvedValue({ cancelled: 1 });

    const { result, unmount } = renderHook(() =>
      useBookNarration({
        bookId: BOOK_ID,
        segments: SEGMENTS,
        audioRef: { current: audio },
      })
    );

    await act(async () => {
      await result.current.togglePlay();
    });

    // Advancing to SEG_2 succeeds via normal on-demand generation despite prefetch failure
    await act(async () => {
      await result.current.handleSegmentEnded();
    });
    expect(result.current.currentSegmentIndex).toBe(1);
    expect(audio.src).toContain(SEG_2);

    // Narrator change cancels predictive work
    await act(async () => {
      result.current.changeNarrator("rohan-mehta");
    });
    expect(cancelSpy).toHaveBeenCalledWith(BOOK_ID, "narrator_changed");

    // Non-adjacent chapter jump (>2 segments) cancels predictive work
    await act(async () => {
      result.current.goToSegment(3, true);
    });
    // Note: from index 1 -> 3 is delta 2; jump back to 0 is delta 3 (>2)
    await act(async () => {
      result.current.goToSegment(0, true);
    });
    expect(cancelSpy).toHaveBeenCalledWith(BOOK_ID, "chapter_or_segment_jump");

    // Unmount / book change cancels predictive work
    unmount();
    expect(cancelSpy).toHaveBeenCalledWith(BOOK_ID, "book_changed_or_unmount");
  });
});
