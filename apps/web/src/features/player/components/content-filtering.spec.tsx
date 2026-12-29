import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { createRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { services } from "@/services";
import { useLibraryStore, useSettingsStore } from "@/stores";
import { useBookNarration } from "../hooks/use-book-narration";
import {
  buildBookProgressIndex,
  computeBookProgressPercentage,
} from "../utils/book-progress";
import {
  buildSkippedSegmentSet,
  classifyBookSegments,
  DEFAULT_CONTENT_FILTER_PREFERENCES,
  findStoryStartIndex,
  getActiveSkippableSection,
} from "../utils/content-filtering";
import { prepareTextForNarration } from "../utils/narration-cleanup";
import { ContentPreferencesDialog } from "./ContentPreferencesDialog";

describe("Intelligent Content Filtering & Section Skipping", () => {
  const bookId = "book-filter-test";

  const sampleBookSegments: BookNarrationSegment[] = [
    {
      id: "s-copy",
      index: 0,
      sectionIndex: 1,
      sectionTitle: "Copyright",
      pageNumber: 1,
      type: "paragraph",
      text: "Copyright © 2026 Harbour Press. ISBN 978-0-00-000001-1. All rights reserved.",
    },
    {
      id: "s-ded",
      index: 1,
      sectionIndex: 2,
      sectionTitle: "Dedication",
      pageNumber: 2,
      type: "paragraph",
      text: "For my parents, who taught me to read patiently.",
    },
    {
      id: "s-toc",
      index: 2,
      sectionIndex: 3,
      sectionTitle: "Table of Contents",
      pageNumber: 3,
      type: "paragraph",
      text: "Chapter 1 ... 5\nChapter 2 ... 24",
    },
    {
      id: "s-ch1",
      index: 3,
      sectionIndex: 4,
      sectionTitle: "Chapter 1: Foundations",
      pageNumber: 5,
      type: "paragraph",
      text: "Systems are built from small feedback loops that stabilize over time.",
    },
    {
      id: "s-edu-app",
      index: 4,
      sectionIndex: 5,
      sectionTitle: "Appendix A: Worked Examples & Exercises",
      pageNumber: 20,
      type: "paragraph",
      text: "Definition: A closed loop measures its own output. Exercise 1: Calculate the gain.",
    },
    {
      id: "s-idx",
      index: 5,
      sectionIndex: 6,
      sectionTitle: "Index",
      pageNumber: 25,
      type: "paragraph",
      text: "Feedback, 5\nStability, 12",
    },
  ];

  beforeEach(() => {
    useSettingsStore.getState().resetContentFilterPreferences();
    useLibraryStore.getState().resetLibrary();
    vi.restoreAllMocks();
  });

  it("classifies front/back matter accurately and protects educational content", () => {
    const { sections, categoryBySegmentIndex } = classifyBookSegments(sampleBookSegments);

    expect(categoryBySegmentIndex[0]).toBe("copyright_publisher");
    expect(categoryBySegmentIndex[1]).toBe("dedication");
    expect(categoryBySegmentIndex[2]).toBe("table_of_contents");
    expect(categoryBySegmentIndex[3]).toBe("main");
    // Educational appendix with Definition & Exercise must be preserved as main!
    expect(categoryBySegmentIndex[4]).toBe("main");
    expect(categoryBySegmentIndex[5]).toBe("index_bibliography");

    expect(sections).toHaveLength(6);
    expect(getActiveSkippableSection(sampleBookSegments, 2)).toEqual({
      category: "table_of_contents",
      label: "Skip to story",
      nextMainIndex: 3,
    });
    expect(getActiveSkippableSection(sampleBookSegments, 3)).toBeNull();
  });

  it("excludes skipped sections from book progress calculation and recalculates when re-enabled", () => {
    const { categoryBySegmentIndex } = classifyBookSegments(sampleBookSegments);
    const skipped = buildSkippedSegmentSet(
      categoryBySegmentIndex,
      DEFAULT_CONTENT_FILTER_PREFERENCES
    );

    expect(skipped.has(0)).toBe(true);
    expect(skipped.has(3)).toBe(false);
    expect(skipped.has(4)).toBe(false);
    expect(skipped.has(5)).toBe(true);

    const filteredIndex = buildBookProgressIndex(sampleBookSegments, skipped);
    const fullIndex = buildBookProgressIndex(sampleBookSegments);

    expect(filteredIndex.totalChars).toBeLessThan(fullIndex.totalChars);
    // At start of Chapter 1 (first eligible segment), progress is 0%
    expect(computeBookProgressPercentage(filteredIndex, 3, 0, 10)).toBe(0);
    // At start of Appendix A (after Chapter 1), progress reflects only eligible main content
    expect(computeBookProgressPercentage(filteredIndex, 4, 0, 10)).toBeGreaterThan(40);
  });

  it("skips excluded sections during narration navigation while allowing manual playback", async () => {
    vi.spyOn(services.narrators, "generatePreview").mockResolvedValue({
      narratorId: "11110000-0000-4000-8000-000000000001",
      provider: "SARVAM",
      providerVoiceId: "bulbul:anushka",
      model: "bulbul:v4-flash",
      languageCode: "en-IN",
      audioUrl: "https://example.supabase.co/preview.mp3",
      streamUrl: "/api/v1/narrators/preview/stream",
      storageKey: "previews/test.mp3",
      cached: true,
    });

    const mockAudio = {
      src: "",
      currentTime: 0,
      duration: 10,
      playbackRate: 1,
      volume: 0.85,
      paused: true,
      pause: vi.fn(),
      load: vi.fn(),
      play: vi.fn().mockResolvedValue(undefined),
      removeAttribute: vi.fn(),
    } as unknown as HTMLAudioElement;
    const audioRef = createRef<HTMLAudioElement | null>();
    (audioRef as { current: HTMLAudioElement | null }).current = mockAudio;

    const skipped = new Set<number>([0, 1, 2, 5]);
    const { result } = renderHook(() =>
      useBookNarration({
        bookId,
        segments: sampleBookSegments,
        audioRef,
        skippedSegmentIndices: skipped,
      })
    );

    // Starting at index 0 (skipped), nextSegment jumps straight to index 3 (Chapter 1)
    act(() => {
      result.current.nextSegment();
    });
    expect(result.current.currentSegmentIndex).toBe(3);

    // nextSegment from 4 skips index 5 (Index) because no eligible segment follows
    act(() => {
      result.current.goToSegment(4, false);
    });
    expect(result.current.currentSegmentIndex).toBe(4);
    act(() => {
      result.current.nextSegment();
    });
    expect(result.current.currentSegmentIndex).toBe(4);

    // Manual access to a skipped segment (e.g. clicking Dedication at index 1) works normally
    act(() => {
      result.current.goToSegment(1, false);
    });
    expect(result.current.currentSegmentIndex).toBe(1);
  });

  it("cleans narration punctuation artifacts while preserving natural sentence pauses", () => {
    const raw =
      "## Chapter 1\n| Route | 15m |\n| --- | --- |\nWait , did you see [12] that ?!?! ---";
    const cleaned = prepareTextForNarration(raw);

    expect(cleaned).not.toContain("##");
    expect(cleaned).not.toContain("|");
    expect(cleaned).not.toContain("[12]");
    expect(cleaned).not.toContain("---");
    expect(cleaned).toContain("Wait, did you see that");
    expect(cleaned).toContain("?");
  });

  it("updates user content preferences interactively in ContentPreferencesDialog", () => {
    const { sections } = classifyBookSegments(sampleBookSegments);
    render(
      <ContentPreferencesDialog
        open={true}
        onOpenChange={vi.fn()}
        bookTitle="Systems Design"
        detectedSections={sections}
      />
    );

    expect(screen.getByText(/Main sections: 2/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Hide from reading navigation/i }));
    expect(useSettingsStore.getState().contentFilterPreferences.behavior).toBe(
      "hide_from_navigation"
    );

    const prefaceCheckbox = screen.getByLabelText(/Skip preface & foreword/i);
    fireEvent.click(prefaceCheckbox);
    expect(
      useSettingsStore.getState().contentFilterPreferences.categories.preface_foreword
    ).toBe(true);

    // Default front-matter mode is manual, and user can switch to automatic
    expect(useSettingsStore.getState().contentFilterPreferences.skipFrontMatterMode).toBe(
      "manual"
    );
    fireEvent.click(screen.getByRole("button", { name: /Automatic/i }));
    expect(useSettingsStore.getState().contentFilterPreferences.skipFrontMatterMode).toBe(
      "auto"
    );
  });

  it("preserves Frankenstein opening letters as story content while skipping title page and TOC", () => {
    const frankensteinSegments: BookNarrationSegment[] = [
      {
        id: "f-title",
        index: 0,
        sectionIndex: 1,
        sectionTitle: "Title Page",
        pageNumber: 1,
        type: "paragraph",
        text: "Frankenstein; or, The Modern Prometheus\nby Mary Wollstonecraft Shelley",
      },
      {
        id: "f-toc",
        index: 1,
        sectionIndex: 2,
        sectionTitle: "Contents",
        pageNumber: 2,
        type: "paragraph",
        text: "Letter 1\nLetter 2\nLetter 3\nLetter 4\nChapter 1\nChapter 2",
      },
      {
        id: "f-letter1",
        index: 2,
        sectionIndex: 3,
        sectionTitle: "Letter 1",
        pageNumber: 3,
        type: "paragraph",
        text: "To Mrs. Saville, England. St. Petersburgh, Dec. 11th, 17—. You will rejoice to hear that no disaster has accompanied the commencement of an enterprise.",
      },
      {
        id: "f-ch1",
        index: 3,
        sectionIndex: 4,
        sectionTitle: "Chapter 1",
        pageNumber: 8,
        type: "paragraph",
        text: "I am by birth a Genevese, and my family is one of the most distinguished of that republic.",
      },
    ];

    const { categoryBySegmentIndex } = classifyBookSegments(frankensteinSegments);
    expect(categoryBySegmentIndex[0]).toBe("title_page");
    expect(categoryBySegmentIndex[1]).toBe("table_of_contents");
    expect(categoryBySegmentIndex[2]).toBe("main");
    expect(categoryBySegmentIndex[3]).toBe("main");

    // Story starts at Letter 1 (index 2), NOT Chapter 1 (index 3)
    expect(findStoryStartIndex(frankensteinSegments)).toBe(2);
    expect(getActiveSkippableSection(frankensteinSegments, 0)).toEqual({
      category: "title_page",
      label: "Skip to story",
      nextMainIndex: 2,
    });
    expect(getActiveSkippableSection(frankensteinSegments, 2)).toBeNull();
  });

  it("handles books with a preface before the story and books with no front matter", () => {
    const prefaceBook: BookNarrationSegment[] = [
      {
        id: "p-1",
        index: 0,
        sectionIndex: 1,
        sectionTitle: "Preface",
        pageNumber: 1,
        type: "paragraph",
        text: "This edition was prepared from the original 1818 manuscript.",
      },
      {
        id: "p-2",
        index: 1,
        sectionIndex: 2,
        sectionTitle: "Chapter 1",
        pageNumber: 2,
        type: "paragraph",
        text: "The rain fell softly over the quiet harbor.",
      },
    ];

    expect(findStoryStartIndex(prefaceBook)).toBe(1);
    expect(getActiveSkippableSection(prefaceBook, 0)?.nextMainIndex).toBe(1);
    expect(getActiveSkippableSection(prefaceBook, 1)).toBeNull();

    const noFrontMatterBook: BookNarrationSegment[] = [
      {
        id: "nf-1",
        index: 0,
        sectionIndex: 1,
        sectionTitle: "Prologue",
        pageNumber: 1,
        type: "paragraph",
        text: "Before the gates were sealed, a lone rider crossed the ridge.",
      },
      {
        id: "nf-2",
        index: 1,
        sectionIndex: 2,
        sectionTitle: "Chapter 1",
        pageNumber: 3,
        type: "paragraph",
        text: "Ten winters passed without a single message from the north.",
      },
    ];

    expect(findStoryStartIndex(noFrontMatterBook)).toBe(0);
    expect(getActiveSkippableSection(noFrontMatterBook, 0)).toBeNull();
  });
});
