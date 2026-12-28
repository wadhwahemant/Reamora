import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { services } from "@/services";
import { useLibraryStore, useSettingsStore } from "@/stores";
import { useBookNarration } from "../hooks/use-book-narration";
import {
  BookReaderPage,
  computeSentenceStartRatio,
  HighlightedSegmentText,
  splitIntoSentences,
} from "./BookReaderPage";

describe("Click-to-Listen", () => {
  const paragraphA =
    'Mira stepped onto the pier. "Are you hurt?" she asked softly. The stranger smiled back.';
  const paragraphB =
    "Rain fell across the dark harbor. Every lantern flickered against the wind.";

  beforeEach(() => {
    vi.restoreAllMocks();
    useSettingsStore.setState({
      defaultNarratorId: "narrator-aarohi",
      narrationSpeed: 1,
      volume: 1,
      isMuted: false,
      narratorChattiness: "NONE",
    });
    useLibraryStore.setState({ readingPositions: {} });
  });

  it("renders clickable sentences with subtle hover styling and passes sentence index + ratio on click", () => {
    const onSelectSegment = vi.fn();
    render(
      <BookReaderPage
        title="The Lighthouse"
        author="A. Writer"
        segments={[
          {
            id: "11111111-1111-4111-8111-111111111111",
            index: 0,
            sectionIndex: 1,
            sectionTitle: "Chapter I",
            pageNumber: 1,
            type: "paragraph",
            text: paragraphA,
          },
          {
            id: "22222222-2222-4222-8222-222222222222",
            index: 1,
            sectionIndex: 2,
            sectionTitle: "Chapter II",
            pageNumber: 2,
            type: "paragraph",
            text: paragraphB,
          },
        ]}
        currentSegmentIndex={0}
        pageCount={2}
        onSelectSegment={onSelectSegment}
      />
    );

    const thirdSentence = screen.getAllByText(/The stranger smiled back\./i)[0];
    expect(thirdSentence).toHaveAttribute("data-sentence-index", "2");
    expect(thirdSentence.className).toContain("cursor-pointer");

    fireEvent.click(thirdSentence);

    const expectedRatio = computeSentenceStartRatio(splitIntoSentences(paragraphA), 2);
    expect(onSelectSegment).toHaveBeenCalledWith(0, 2, expectedRatio);
  });

  it("immediately highlights only the clicked sentence via activeSentenceOverride before audio loads", () => {
    render(
      <HighlightedSegmentText
        text={paragraphA}
        isActive
        currentTime={0}
        duration={0}
        activeSentenceOverride={2}
      />
    );

    const active = screen.getAllByTestId("active-narration-sentence");
    expect(active).toHaveLength(1);
    expect(active[0]).toHaveTextContent("The stranger smiled back.");
  });

  it("seeks immediately inside current loaded segment, jumps across segments when paused, and drops stale TTS responses on rapid clicks", async () => {
    const seg1Id = "11111111-1111-4111-8111-111111111111";
    const seg2Id = "22222222-2222-4222-8222-222222222222";
    const seg3Id = "33333333-3333-4333-8333-333333333333";
    const bookId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

    let resolveSeg2!: (val: { audioUrl: string; emotion: null }) => void;
    let resolveSeg3!: (val: { audioUrl: string; emotion: null }) => void;

    const genSpy = vi
      .spyOn(services.library, "generateSegmentNarration")
      .mockImplementation((_bId, body) => {
        if (body.textSegmentId === seg2Id) {
          return new Promise((resolve) => {
            resolveSeg2 = resolve as typeof resolveSeg2;
          });
        }
        return new Promise((resolve) => {
          resolveSeg3 = resolve as typeof resolveSeg3;
        });
      });

    const playMock = vi.fn().mockResolvedValue(undefined);
    const pauseMock = vi.fn();
    const loadMock = vi.fn();
    const audioEl = {
      src: "https://cached.local/seg1.mp3",
      currentTime: 0,
      duration: 20,
      paused: true,
      playbackRate: 1,
      volume: 1,
      play: playMock,
      pause: pauseMock,
      load: loadMock,
      removeAttribute: vi.fn(),
    } as unknown as HTMLAudioElement;
    const audioRef = { current: audioEl };

    const segments = [
      {
        id: seg1Id,
        index: 0,
        sectionIndex: 1,
        sectionTitle: "Chapter I",
        pageNumber: 1,
        type: "paragraph" as const,
        text: paragraphA,
      },
      {
        id: seg2Id,
        index: 1,
        sectionIndex: 1,
        sectionTitle: "Chapter I",
        pageNumber: 1,
        type: "paragraph" as const,
        text: paragraphB,
      },
      {
        id: seg3Id,
        index: 2,
        sectionIndex: 2,
        sectionTitle: "Chapter II",
        pageNumber: 2,
        type: "paragraph" as const,
        text: "उजाला धीरे-धीरे समुद्र के पार फैल रहा था। नाव किनारे लगी।",
      },
    ];

    const { result } = renderHook(() =>
      useBookNarration({
        bookId,
        segments,
        audioRef,
      })
    );

    // Clear the automatic initial-segment pre-warm call on mount
    genSpy.mockClear();

    // 1. Click a sentence inside the already-loaded first segment while paused -> seeks directly without TTS fetch
    act(() => {
      result.current.goToSegment(0, true, 0.5, 1);
    });
    expect(audioEl.currentTime).toBeCloseTo(10);
    expect(playMock).toHaveBeenCalledTimes(1);
    expect(genSpy).not.toHaveBeenCalled();

    // 2. Rapidly click segment 2 then chapter 2 segment 3 before TTS finishes
    act(() => {
      result.current.goToSegment(1, true, 0.4, 1);
    });
    expect(result.current.currentSegmentIndex).toBe(1);
    expect(result.current.activeSentenceOverride).toBe(1);

    act(() => {
      result.current.goToSegment(2, true, 0.6, 1);
    });
    expect(result.current.currentSegmentIndex).toBe(2);
    expect(result.current.activeSentenceOverride).toBe(1);

    // Resolve stale segment 2 request AFTER segment 3 was clicked -> must be ignored!
    await act(async () => {
      resolveSeg2({ audioUrl: "https://stale.local/seg2.mp3", emotion: null });
    });
    expect(audioEl.src).not.toBe("https://stale.local/seg2.mp3");

    // Resolve latest segment 3 request -> loads and plays latest selection
    await act(async () => {
      resolveSeg3({ audioUrl: "https://latest.local/seg3.mp3", emotion: null });
    });
    expect(audioEl.src).toBe("https://latest.local/seg3.mp3");
    expect(playMock).toHaveBeenCalledTimes(2);
  });
});
