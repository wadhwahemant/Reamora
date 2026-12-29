import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ContinueListening } from "@/features/dashboard/components/ContinueListening";
import { usePlayerStore } from "@/stores/player.store";
import { services } from "@/services";
import {
  clearSharedNarrationPrewarmCache,
  fetchOrReuseSegmentNarration,
} from "./narration-prewarm";

describe("Initial playback startup & shared narration prewarm", () => {
  const bookId = "11111111-1111-4111-8111-111111111111";
  const segmentId = "22222222-2222-4222-8222-222222222222";
  const narratorId = "33333333-3333-4333-8333-333333333333";

  beforeEach(() => {
    clearSharedNarrationPrewarmCache();
    usePlayerStore.getState().resetPlayer();
    vi.restoreAllMocks();
  });

  it("deduplicates concurrent TTS requests for the same segment and reuses cached audio", async () => {
    const spy = vi
      .spyOn(services.library, "generateSegmentNarration")
      .mockImplementation(async () => {
        await new Promise((r) => setTimeout(r, 20));
        return {
          id: "audio-1",
          bookId,
          chapterId: null,
          textSegmentId: segmentId,
          narratorId,
          provider: "sarvam",
          model: "bulbul:v4-flash",
          generationStatus: "COMPLETED",
          characterCount: 42,
          storageKey: "k-ev3.mp3",
          audioUrl: "https://cdn.example.com/seg1-ev3.mp3",
          streamUrl: null,
          expiresAt: null,
          cached: false,
          createdAt: new Date().toISOString(),
          emotion: { emotion: "curious", intensity: "medium", delivery: "warm" },
        };
      });

    const [first, second] = await Promise.all([
      fetchOrReuseSegmentNarration({
        bookId,
        segmentId,
        narratorDbId: narratorId,
        speed: 1,
        language: "en-IN",
      }),
      fetchOrReuseSegmentNarration({
        bookId,
        segmentId,
        narratorDbId: narratorId,
        speed: 1,
        language: "en-IN",
      }),
    ]);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(first?.audioUrl).toBe("https://cdn.example.com/seg1-ev3.mp3");
    expect(second?.audioUrl).toBe("https://cdn.example.com/seg1-ev3.mp3");
    expect(first?.emotion?.emotion).toBe("curious");

    const third = await fetchOrReuseSegmentNarration({
      bookId,
      segmentId,
      narratorDbId: narratorId,
      speed: 1,
      language: "en-IN",
    });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(third?.audioUrl).toBe("https://cdn.example.com/seg1-ev3.mp3");
  });

  it("requestPlayback sets isGenerating without falsely setting isPlaying before audio starts", () => {
    const beforeNonce = usePlayerStore.getState().playRequestNonce;
    usePlayerStore.getState().requestPlayback(bookId, "Chapter 1");

    const next = usePlayerStore.getState();
    expect(next.activeBookId).toBe(bookId);
    expect(next.activeChapterId).toBe("Chapter 1");
    expect(next.isGenerating).toBe(true);
    expect(next.isPlaying).toBe(false);
    expect(next.playRequestNonce).toBe(beforeNonce + 1);
  });

  it("renders a loading state on ContinueListening while initial audio is preparing", () => {
    render(
      <ContinueListening
        item={{
          bookId,
          title: "Frankenstein",
          author: "Mary Shelley",
          chapterLabel: "Letter 1",
          progressPercentage: 12,
          coverUrl: "/images/covers/dune.svg",
        }}
        isPlaying={false}
        isLoading={true}
        onTogglePlay={vi.fn()}
        onResume={vi.fn()}
        onViewAll={vi.fn()}
      />
    );

    const btn = screen.getByRole("button", { name: "Loading Frankenstein" });
    expect(btn).toBeDisabled();
  });
});
