import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { ParsedBookPreview } from "@/features/dashboard/components/ParsedBookPreview";
import {
  type BookNarrationSegment,
  parseMarkdownToBookSegments,
  sanitizeExtractedMarkdown,
} from "@/lib/book-parser";
import { services } from "@/services";
import { useLibraryStore } from "@/stores";
import type { DocumentAiParsedResult } from "@/types";
import { useBookNarration } from "../hooks/use-book-narration";
import { BookReaderPage } from "./BookReaderPage";
import { ChapterTocSidebar, extractChaptersFromSegments } from "./ChapterTocSidebar";

describe("ChapterTocSidebar & audioOffsetSeconds restore", () => {
  const bookId = "22222222-2222-4222-8222-222222222222";
  const segments: BookNarrationSegment[] = [
    {
      id: "33333333-3333-4333-8333-333333333331",
      index: 0,
      sectionIndex: 1,
      sectionTitle: "Chapter 1: Departure",
      pageNumber: 1,
      type: "heading",
      text: "Chapter 1: Departure",
    },
    {
      id: "33333333-3333-4333-8333-333333333332",
      index: 1,
      sectionIndex: 1,
      sectionTitle: "Chapter 1: Departure",
      pageNumber: 1,
      type: "paragraph",
      text: "The morning mist lifted slowly over the harbor.",
    },
    {
      id: "33333333-3333-4333-8333-333333333333",
      index: 2,
      sectionIndex: 2,
      sectionTitle: "Chapter 2: The Crossing",
      pageNumber: 4,
      type: "heading",
      text: "Chapter 2: The Crossing",
    },
  ];

  it("renders chapters and jumps to selected chapter segment index", () => {
    const onSelectChapter = vi.fn();
    const onClose = vi.fn();

    render(
      <ChapterTocSidebar
        bookTitle="The Crossing"
        segments={segments}
        currentSegmentIndex={0}
        onSelectChapter={onSelectChapter}
        onClose={onClose}
      />
    );

    expect(screen.getByText("Chapter 1: Departure")).toBeInTheDocument();
    expect(screen.getByText("Chapter 2: The Crossing")).toBeInTheDocument();
    expect(screen.getByText("2 chapters")).toBeInTheDocument();
    expect(screen.getByText("Chapter 1 of 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Chapter 2: The Crossing/i }));
    expect(onSelectChapter).toHaveBeenCalledWith(2);

    fireEvent.click(screen.getByRole("button", { name: "Close Table of Contents" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("supports long chapter lists with independent constrained scrolling and active chapter visibility", () => {
    const longSegments: BookNarrationSegment[] = Array.from({ length: 40 }, (_, i) => ({
      id: `seg-long-${i}`,
      index: i,
      sectionIndex: i + 1,
      sectionTitle: `Chapter ${i + 1}: Extended Literary Section Title That Wraps Gracefully`,
      pageNumber: i + 1,
      type: "heading" as const,
      text: `Chapter ${i + 1}`,
    }));

    const scrollSpy = vi.fn();
    Element.prototype.scrollIntoView = scrollSpy;

    render(
      <ChapterTocSidebar
        bookTitle="Epic Anthology"
        segments={longSegments}
        currentSegmentIndex={24}
        onSelectChapter={vi.fn()}
      />
    );

    const aside = screen.getByTestId("chapter-toc-sidebar");
    const scrollList = screen.getByTestId("chapter-toc-scroll-list");

    expect(aside.className).toContain("max-h-dvh");
    expect(aside.className).toContain("min-h-0");
    expect(scrollList.className).toContain("overflow-y-auto");
    expect(scrollList.className).toContain("overscroll-contain");
    expect(scrollList.className).toContain("min-h-0");
    expect(screen.getByText("40 chapters")).toBeInTheDocument();
    expect(screen.getByText("Chapter 25 of 40")).toBeInTheDocument();
    expect(scrollSpy).toHaveBeenCalledWith({ block: "nearest" });
  });

  it("restores saved audioOffsetSeconds on initial loadedmetadata", async () => {
    vi.spyOn(services.library, "generateSegmentNarration").mockResolvedValue({
      id: "audio-1",
      bookId,
      chapterId: null,
      textSegmentId: segments[1].id,
      narratorId: "11110000-0000-4000-8000-000000000001",
      provider: "SARVAM",
      model: "bulbul:v4-flash",
      generationStatus: "COMPLETED",
      characterCount: 48,
      storageKey: "private/users/u/audio/b/audio-1.mp3",
      audioUrl: "https://example.supabase.co/signed.mp3",
      streamUrl: "/api/v1/audio/audio-1/stream",
      expiresAt: "2026-12-27T00:00:00.000Z",
      cached: true,
    });
    vi.spyOn(services.progress, "saveProgress").mockResolvedValue({
      id: "prog-1",
      userId: "u-1",
      bookId,
      chapterId: "",
      textSegmentId: segments[1].id,
      pageNumber: 1,
      audioOffsetSeconds: 18.5,
      progressPercentage: 67,
      lastListenedAt: new Date().toISOString(),
      completedAt: null,
      updatedAt: new Date().toISOString(),
    });

    useLibraryStore.getState().saveReadingPosition({
      bookId,
      textSegmentId: segments[1].id,
      segmentIndex: 1,
      audioOffsetSeconds: 18.5,
      narratorId: "11110000-0000-4000-8000-000000000001",
      playbackSpeed: 1.0,
      updatedAt: new Date().toISOString(),
    });

    const mockAudio = {
      src: "",
      currentTime: 0,
      duration: 60,
      playbackRate: 1,
      volume: 1,
      paused: true,
      pause: vi.fn(),
      load: vi.fn(),
      play: vi.fn().mockResolvedValue(undefined),
      removeAttribute: vi.fn(),
    } as unknown as HTMLAudioElement;

    const audioRef = createRef<HTMLAudioElement | null>();
    (audioRef as { current: HTMLAudioElement | null }).current = mockAudio;

    const { result } = renderHook(() =>
      useBookNarration({ bookId, segments, audioRef })
    );

    expect(result.current.currentSegmentIndex).toBe(1);
    expect(result.current.currentTime).toBe(18.5);

    await act(async () => {
      await result.current.togglePlay();
    });

    expect(services.library.generateSegmentNarration).toHaveBeenCalledWith(
      bookId,
      expect.objectContaining({ textSegmentId: segments[1].id }),
      expect.any(AbortSignal)
    );

    act(() => {
      result.current.handleLoadedMetadata();
    });

    expect(mockAudio.currentTime).toBe(18.5);
    expect(result.current.currentTime).toBe(18.5);
  });

  it("strips base64 images, markdown symbols, and bullets when parsing book segments", () => {
    const rawMarkdown = [
      "## The Hidden Architecture of Everyday Systems",
      "",
      "![Image]",
      "(data:image/jpeg;base64,/9j/2wCEAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx4BBQUFBwYHDggIDh4UERQeHh4eHh4eHh4eHh4e)",
      "",
      "- **First**, read [this guide](https://example.com/guide) calmly.",
      "",
      "---",
      "",
      "...",
    ].join("\n");

    const sanitized = sanitizeExtractedMarkdown(rawMarkdown);
    expect(sanitized).not.toContain("data:image/jpeg");
    expect(sanitized).not.toContain("/9j/2wCE");

    const parsed = parseMarkdownToBookSegments(rawMarkdown, "Field Notes");
    expect(parsed.map((s) => s.text)).toEqual([
      "The Hidden Architecture of Everyday Systems",
      "First, read this guide calmly.",
    ]);
  });

  it("renders ParsedBookPreview without overflowing raw base64 image payloads", () => {
    const result: DocumentAiParsedResult = {
      jobId: "job-clean-1",
      status: "completed",
      title: "Field Notes",
      pageCount: 4,
      sectionCount: 1,
      markdown: [
        "## Chapter One",
        "![Image](data:image/jpeg;base64,/9j/2wCEAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEY)",
        "Readable prose paragraph.",
      ].join("\n\n"),
    };

    render(<ParsedBookPreview result={result} />);
    expect(screen.getByText(/Readable prose paragraph\./)).toBeInTheDocument();
    expect(screen.queryByText(/data:image\/jpeg/i)).not.toBeInTheDocument();
  });

  it("uses stable chapterId grouping and navigates accurately to Chapter 1, Chapter 2, and final chapter", () => {
    const multiChapterSegments: BookNarrationSegment[] = [
      {
        id: "c1-s1",
        index: 0,
        chapterId: "ch-1",
        sectionIndex: 1,
        sectionTitle: "Chapter 1: Awakening",
        pageNumber: 1,
        type: "heading",
        text: "Chapter 1: Awakening",
      },
      {
        id: "c1-s2",
        index: 1,
        chapterId: "ch-1",
        sectionIndex: 1,
        sectionTitle: "Chapter 1: Awakening",
        pageNumber: 1,
        type: "paragraph",
        text: "Chapter 1 opening paragraph.",
      },
      {
        id: "c2-s1",
        index: 2,
        chapterId: "ch-2",
        sectionIndex: 1, // intentionally colliding sectionIndex
        sectionTitle: "Chapter 2: The Journey",
        pageNumber: 3,
        type: "heading",
        text: "Chapter 2: The Journey",
      },
      {
        id: "c3-s1",
        index: 3,
        chapterId: "ch-3",
        sectionIndex: 3,
        sectionTitle: "Chapter 3: Arrival",
        pageNumber: 5,
        type: "heading",
        text: "Chapter 3: Arrival",
      },
    ];

    const extracted = extractChaptersFromSegments(multiChapterSegments);
    expect(extracted).toHaveLength(3);
    expect(extracted.map((c) => c.firstSegmentIndex)).toEqual([0, 2, 3]);

    const onSelectChapter = vi.fn();
    render(
      <ChapterTocSidebar
        bookTitle="Test Book"
        segments={multiChapterSegments}
        currentSegmentIndex={2}
        onSelectChapter={onSelectChapter}
      />
    );

    expect(screen.getByText("Chapter 2 of 3")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Chapter 1: Awakening/i }));
    expect(onSelectChapter).toHaveBeenLastCalledWith(0);

    fireEvent.click(screen.getByRole("button", { name: /Chapter 2: The Journey/i }));
    expect(onSelectChapter).toHaveBeenLastCalledWith(2);

    fireEvent.click(screen.getByRole("button", { name: /Chapter 3: Arrival/i }));
    expect(onSelectChapter).toHaveBeenLastCalledWith(3);
  });

  it("clears manualPageIndex in BookReaderPage when navigationRevision increments even if currentSegmentIndex stays 0", () => {
    const chSegments: BookNarrationSegment[] = [
      {
        id: "s-0",
        index: 0,
        chapterId: "ch-1",
        sectionIndex: 1,
        sectionTitle: "Chapter 1",
        pageNumber: 1,
        type: "paragraph",
        text: "Chapter 1 content.",
      },
      {
        id: "s-1",
        index: 1,
        chapterId: "ch-2",
        sectionIndex: 2,
        sectionTitle: "Chapter 2",
        pageNumber: 2,
        type: "paragraph",
        text: "Chapter 2 content.",
      },
      {
        id: "s-2",
        index: 2,
        chapterId: "ch-3",
        sectionIndex: 3,
        sectionTitle: "Chapter 3",
        pageNumber: 3,
        type: "paragraph",
        text: "Chapter 3 content.",
      },
    ];

    const onPageInfoChange = vi.fn();
    const { rerender } = render(
      <BookReaderPage
        title="Test Book"
        author="Author"
        segments={chSegments}
        currentSegmentIndex={0}
        pageCount={3}
        navigationRevision={0}
        onPageInfoChange={onPageInfoChange}
        onSelectSegment={vi.fn()}
      />
    );

    const leftPage = screen.getByTestId("reader-page-content-left");
    expect(within(leftPage).getByText("Chapter 1 content.")).toBeInTheDocument();

    // User manually clicks Next Page to browse Chapter 3 while currentSegmentIndex remains 0
    const nextBtn = screen.getAllByRole("button", { name: /Next page/i })[0];
    fireEvent.click(nextBtn);
    expect(
      within(screen.getByTestId("reader-page-content-left")).getByText("Chapter 3 content.")
    ).toBeInTheDocument();

    // User clicks Chapter 1 in sidebar -> navigationRevision increments while currentSegmentIndex is still 0
    rerender(
      <BookReaderPage
        title="Test Book"
        author="Author"
        segments={chSegments}
        currentSegmentIndex={0}
        pageCount={3}
        navigationRevision={1}
        onPageInfoChange={onPageInfoChange}
        onSelectSegment={vi.fn()}
      />
    );

    expect(
      within(screen.getByTestId("reader-page-content-left")).getByText("Chapter 1 content.")
    ).toBeInTheDocument();
  });

  it("rapidly switching chapters with goToSegment lands on the final chapter without triggering TTS when paused", async () => {
    const genSpy = vi.spyOn(services.library, "generateSegmentNarration");
    const audioRef = createRef<HTMLAudioElement | null>();
    (audioRef as { current: HTMLAudioElement | null }).current = document.createElement("audio");

    const { result } = renderHook(() =>
      useBookNarration({
        bookId,
        segments,
        audioRef,
      })
    );

    genSpy.mockClear();

    act(() => {
      result.current.goToSegment(2, false);
      result.current.goToSegment(0, false);
    });

    expect(result.current.currentSegmentIndex).toBe(0);
    expect(genSpy).not.toHaveBeenCalled();
  });
});
