import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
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

  it("jumps multiple pages, cancels obsolete predictive work, records line-click latency, and replays cached audio without duplicate TTS", async () => {
    const bookId = "11111111-1111-4111-8111-111111111111";
    const segments = Array.from({ length: 6 }, (_, i) => ({
      id: `22222222-2222-4222-8222-22222222220${i}`,
      index: i,
      sectionIndex: i < 3 ? 1 : 2,
      sectionTitle: i < 3 ? "Chapter I" : "Chapter II",
      pageNumber: i + 1,
      type: "paragraph" as const,
      text: `Page ${i + 1} sentence one. Page ${i + 1} sentence two.`,
    }));

    const cancelSpy = vi
      .spyOn(services.library, "cancelPredictiveNarration")
      .mockResolvedValue({ cancelled: 1 });
    const genSpy = vi
      .spyOn(services.library, "generateSegmentNarration")
      .mockResolvedValue({
        audioUrl: "https://cdn.local/seg5.mp3",
        emotion: null,
      } as never);

    const playMock = vi.fn().mockResolvedValue(undefined);
    const audioEl = {
      src: "",
      currentTime: 0,
      duration: 0,
      paused: true,
      playbackRate: 1,
      volume: 1,
      play: playMock,
      pause: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as HTMLAudioElement;
    const audioRef = { current: audioEl };

    const { result } = renderHook(() =>
      useBookNarration({ bookId, segments, audioRef })
    );

    genSpy.mockClear();
    cancelSpy.mockClear();

    // Jump from segment 0 to segment 5 (> 2 segments) -> cancels obsolete predictive work & records latency
    await act(async () => {
      result.current.goToSegment(5, true, 0.25, 1);
    });

    expect(cancelSpy).toHaveBeenCalledWith(bookId, "chapter_or_segment_jump");
    expect(result.current.currentSegmentIndex).toBe(5);
    expect(audioEl.src).toBe("https://cdn.local/seg5.mp3");
    expect(playMock).toHaveBeenCalledTimes(1);

    const win = window as Window & {
      __REAMORA_LATENCY__?: { latest: { source: string; targetAudioPrepMs: number | null } };
    };
    expect(win.__REAMORA_LATENCY__?.latest.source).toBe("line-click");
    expect(win.__REAMORA_LATENCY__?.latest.targetAudioPrepMs).not.toBeNull();

    // Jump back to 0 then back to 5 -> cached audio replays without calling generateSegmentNarration again
    const callsBeforeReplay = genSpy.mock.calls.length;
    await act(async () => {
      result.current.goToSegment(0, false, 0);
    });
    await act(async () => {
      result.current.goToSegment(5, true, 0.5, 1);
    });
    expect(genSpy.mock.calls.length).toBe(callsBeforeReplay);
  });

  it("stays on the continuation page when clicking a line in a multi-page segment and advances page as narration progresses", () => {
    // Long multi-sentence paragraph that paginateBookSegments splits across at least 2 pages
    const sentences = Array.from(
      { length: 24 },
      (_, i) => `Sentence number ${i + 1} describes the quiet harbour under twilight.`
    );
    const longText = sentences.join(" ");
    const onSelectSegment = vi.fn();
    const onPageInfoChange = vi.fn();

    const { rerender } = render(
      <BookReaderPage
        title="The Harbour"
        author="A. Writer"
        segments={[
          {
            id: "multi-seg-1",
            index: 0,
            chapterId: "ch-1",
            sectionIndex: 1,
            sectionTitle: "Chapter I",
            pageNumber: 1,
            type: "paragraph",
            text: longText,
          },
        ]}
        currentSegmentIndex={0}
        selectedSentenceIndex={null}
        currentTime={0}
        duration={24}
        pageCount={3}
        onPageInfoChange={onPageInfoChange}
        onSelectSegment={onSelectSegment}
      />
    );

    // Initially on spread 0 (pages 1 & 2) -> Sentence 1 is visible, Sentence 24 is on a later page
    expect(screen.getAllByText(/Sentence number 1 describes/i).length).toBeGreaterThan(0);

    // Advance narration time to near the end (22s / 24s) -> reader automatically advances to the page containing Sentence 22+
    rerender(
      <BookReaderPage
        title="The Harbour"
        author="A. Writer"
        segments={[
          {
            id: "multi-seg-1",
            index: 0,
            chapterId: "ch-1",
            sectionIndex: 1,
            sectionTitle: "Chapter I",
            pageNumber: 1,
            type: "paragraph",
            text: longText,
          },
        ]}
        currentSegmentIndex={0}
        selectedSentenceIndex={null}
        currentTime={22}
        duration={24}
        pageCount={3}
        onPageInfoChange={onPageInfoChange}
        onSelectSegment={onSelectSegment}
      />
    );

    const lastSentence = screen.getAllByText(/Sentence number 24 describes/i)[0];
    expect(lastSentence).toBeInTheDocument();

    // Clicking a line on the continuation page passes its exact global sentence index and stays on that page
    fireEvent.click(lastSentence);
    expect(onSelectSegment).toHaveBeenCalledWith(
      0,
      23,
      computeSentenceStartRatio(splitIntoSentences(longText), 23)
    );

    rerender(
      <BookReaderPage
        title="The Harbour"
        author="A. Writer"
        segments={[
          {
            id: "multi-seg-1",
            index: 0,
            chapterId: "ch-1",
            sectionIndex: 1,
            sectionTitle: "Chapter I",
            pageNumber: 1,
            type: "paragraph",
            text: longText,
          },
        ]}
        currentSegmentIndex={0}
        selectedSentenceIndex={23}
        currentTime={0}
        duration={0}
        pageCount={3}
        onPageInfoChange={onPageInfoChange}
        onSelectSegment={onSelectSegment}
      />
    );

    // Sentence 24 must remain visible and highlighted on the continuation page (not snapped back to page 1)
    const active = screen.getAllByTestId("active-narration-sentence");
    expect(active[0]).toHaveTextContent(/Sentence number 24 describes/i);
    expect(
      within(screen.getByTestId("reader-page-content-single")).getByText(/Sentence number 24 describes/i)
    ).toBeInTheDocument();
  });

  it("calls onPageJump with the target page's first segment on Next/Previous page clicks and keeps paused state when navigating while paused", () => {
    const onPageJump = vi.fn();
    const longSegments = Array.from({ length: 12 }, (_, i) => ({
      id: `pg-seg-${i}`,
      index: i,
      chapterId: "ch-1",
      sectionIndex: 1,
      sectionTitle: "Chapter I",
      pageNumber: i + 1,
      type: "paragraph" as const,
      text: `Paragraph ${i + 1}. `.repeat(14).trim(),
    }));

    render(
      <BookReaderPage
        title="The Harbour"
        author="A. Writer"
        segments={longSegments}
        currentSegmentIndex={0}
        isPlaying={false}
        currentTime={0}
        duration={0}
        pageCount={12}
        onPageJump={onPageJump}
        onSelectSegment={vi.fn()}
      />
    );

    fireEvent.click(screen.getAllByRole("button", { name: "Next page" })[0]);
    expect(onPageJump).toHaveBeenCalledTimes(1);
    const jumpedSegIdx = onPageJump.mock.calls[0][0] as number;
    expect(jumpedSegIdx).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole("button", { name: "Previous page" })[0]);
    expect(onPageJump).toHaveBeenCalledTimes(2);
    expect(onPageJump.mock.calls[1][0]).toBe(0);
  });

  it("pauses active audio immediately and stays paused when navigating pages while paused", async () => {
    const bookId = "11111111-1111-4111-8111-111111111111";
    const segments = Array.from({ length: 4 }, (_, i) => ({
      id: `33333333-3333-4333-8333-33333333330${i}`,
      index: i,
      sectionIndex: 1,
      sectionTitle: "Chapter I",
      pageNumber: i + 1,
      type: "paragraph" as const,
      text: `Page ${i + 1} content sentence.`,
    }));

    const pauseMock = vi.fn();
    const playMock = vi.fn().mockResolvedValue(undefined);
    const audioEl = {
      src: "https://cdn.local/seg0.mp3",
      currentTime: 2,
      duration: 10,
      paused: false,
      playbackRate: 1,
      volume: 1,
      play: playMock,
      pause: pauseMock,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as HTMLAudioElement;
    const audioRef = { current: audioEl };

    const { result } = renderHook(() =>
      useBookNarration({ bookId, segments, audioRef })
    );

    act(() => {
      result.current.goToSegment(2, false);
    });

    expect(pauseMock).toHaveBeenCalled();
    expect(result.current.currentSegmentIndex).toBe(2);
    expect(result.current.isPlaying).toBe(false);
    expect(playMock).not.toHaveBeenCalled();
  });
});
