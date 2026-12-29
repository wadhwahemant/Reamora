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
  findSecondStoryPageSegmentIndex,
  findStoryStartIndex,
  getActiveSkippableSection,
} from "../utils/content-filtering";
import {
  hasSpeakableNarrationText,
  prepareTextForNarration,
} from "../utils/narration-cleanup";
import { BookPlayerBar } from "./BookPlayerBar";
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

  it("locates the second actual-content page excluding front matter", () => {
    const bookWithFrontMatter: BookNarrationSegment[] = [
      {
        id: "title",
        index: 0,
        sectionIndex: 1,
        sectionTitle: "Title Page",
        pageNumber: 1,
        type: "paragraph",
        text: "The Great Novel\nby Author Name",
      },
      {
        id: "toc",
        index: 1,
        sectionIndex: 2,
        sectionTitle: "Table of Contents",
        pageNumber: 2,
        type: "paragraph",
        text: "Chapter 1\nChapter 2\nChapter 3",
      },
      {
        id: "ch1-head",
        index: 2,
        sectionIndex: 3,
        sectionTitle: "Chapter 1",
        pageNumber: 5,
        type: "heading",
        text: "Chapter 1",
      },
      {
        id: "ch1-p1",
        index: 3,
        sectionIndex: 3,
        sectionTitle: "Chapter 1",
        pageNumber: 5,
        type: "paragraph",
        text: "On the first story page, the traveller arrived before dusk.",
      },
      {
        id: "ch1-p2",
        index: 4,
        sectionIndex: 3,
        sectionTitle: "Chapter 1",
        pageNumber: 6,
        type: "paragraph",
        text: "On the second story page, he noticed the lantern was already lit.",
      },
    ];

    expect(findSecondStoryPageSegmentIndex(bookWithFrontMatter)).toBe(4);
  });

  it("shows Neutral emotion indicator immediately and reveals tooltip on hover, focus, and tap", () => {
    render(
      <BookPlayerBar
        title="Test Book"
        segmentIndex={0}
        totalSegments={10}
        bookProgressPercentage={0}
        narratorId="narrator-1"
        activeEmotion={null}
        playbackSpeed={1}
        volume={0.8}
        isMuted={false}
        isPlaying={false}
        isGenerating={false}
        currentTime={0}
        duration={0}
        onTogglePlay={vi.fn()}
        onPreviousSegment={vi.fn()}
        onNextSegment={vi.fn()}
        onSeekAudio={vi.fn()}
        onSeekBookProgress={vi.fn()}
        onSpeedChange={vi.fn()}
        onNarratorChange={vi.fn()}
        onVolumeChange={vi.fn()}
        onToggleMute={vi.fn()}
        onCollapse={vi.fn()}
      />
    );

    const emotionBtn = screen.getByRole("button", { name: /Narration emotion: Neutral/i });
    expect(emotionBtn).toHaveTextContent(/Neutral/i);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    // Focus opens tooltip
    fireEvent.focus(emotionBtn);
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      /Shows the emotion currently being conveyed through AI narration/i
    );

    // Blur closes tooltip
    fireEvent.blur(emotionBtn);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    // Tap/click toggles tooltip for touch devices
    fireEvent.click(emotionBtn);
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
  });

  it("filters image/illustration placeholders while preserving narrative brackets and meaningful captions", () => {
    expect(prepareTextForNarration("[Illustration]")).toBe("");
    expect(prepareTextForNarration("[Image]")).toBe("");
    expect(prepareTextForNarration("[Figure 1]")).toBe("");
    expect(prepareTextForNarration("[Diagram]")).toBe("");
    expect(prepareTextForNarration("[Photograph]")).toBe("");
    expect(prepareTextForNarration("[Blank image]")).toBe("");
    expect(prepareTextForNarration("   \n\t  ")).toBe("");

    // Generic short label stripped, meaningful literary caption preserved
    expect(prepareTextForNarration("[Image: blank]")).toBe("");
    expect(
      prepareTextForNarration("[Image: Victor stands beside the laboratory table under a pale moon]")
    ).toBe("Victor stands beside the laboratory table under a pale moon");

    // Mixed narrative + placeholder preserves surrounding prose
    expect(prepareTextForNarration("The door creaked open. [Illustration]")).toBe(
      "The door creaked open."
    );
    expect(
      prepareTextForNarration("Lightning flashed. [Figure 2] Thunder shook the shutters.")
    ).toBe("Lightning flashed. Thunder shook the shutters.");

    // Legitimate narrative brackets are preserved
    expect(prepareTextForNarration("She leaned closer [she whispered] in the dark.")).toBe(
      "She leaned closer [she whispered] in the dark."
    );
    expect(hasSpeakableNarrationText("[Illustration]")).toBe(false);
    expect(hasSpeakableNarrationText("Normal prose [1818].")).toBe(true);
  });

  it("skips consecutive image-only segments during narration without calling TTS", async () => {
    const segs: BookNarrationSegment[] = [
      {
        id: "11111111-1111-4111-8111-111111111111",
        index: 0,
        sectionIndex: 1,
        sectionTitle: "Chapter 1",
        pageNumber: 1,
        type: "paragraph",
        text: "[Illustration]",
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        index: 1,
        sectionIndex: 1,
        sectionTitle: "Chapter 1",
        pageNumber: 1,
        type: "paragraph",
        text: "[Blank image]",
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        index: 2,
        sectionIndex: 1,
        sectionTitle: "Chapter 1",
        pageNumber: 2,
        type: "paragraph",
        text: "At last the ship broke free of the ice.",
      },
    ];

    const genSpy = vi
      .spyOn(services.library, "generateSegmentNarration")
      .mockResolvedValue({
        audioUrl: "https://cdn.local/story.mp3",
        emotion: null,
      } as never);

    const audioEl = {
      src: "",
      currentTime: 0,
      duration: 0,
      paused: true,
      playbackRate: 1,
      volume: 1,
      play: vi.fn().mockResolvedValue(undefined),
      pause: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as HTMLAudioElement;

    const { result } = renderHook(() =>
      useBookNarration({
        bookId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        segments: segs,
        audioRef: { current: audioEl },
      })
    );

    await act(async () => {
      await result.current.togglePlay();
    });

    // Must skip index 0 and 1 and generate narration only for index 2
    expect(genSpy).toHaveBeenCalledTimes(1);
    expect(genSpy).toHaveBeenCalledWith(
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      expect.objectContaining({ textSegmentId: "33333333-3333-4333-8333-333333333333" }),
      expect.any(Object)
    );
    expect(result.current.currentSegmentIndex).toBe(2);
  });

  it("exposes Skip to story for inline TOC inside a mixed Epilogue section while keeping Epilogue narrative readable", () => {
    const timeMachineSegments: BookNarrationSegment[] = [
      {
        id: "tm-toc",
        index: 0,
        sectionIndex: 1,
        sectionTitle: "Epilogue",
        pageNumber: 3,
        type: "paragraph",
        text: "I Introduction II The Machine III The Time Traveller Returns IV Time Travelling V In the Golden Age VI The Sunset of Mankind VII A Sudden Shock VIII Explanation IX The Morlocks X When Night Came XI The Palace of Green Porcelain XII In the Darkness XIII The Trap of the White Sphinx XIV The Further Vision XV The Time Traveller’s Return XVI After the Story Epilogue",
      },
      {
        id: "tm-ch1-heading",
        index: 1,
        sectionIndex: 1,
        sectionTitle: "Epilogue",
        pageNumber: 3,
        type: "heading",
        text: "I. Introduction",
      },
      {
        id: "tm-story-1",
        index: 2,
        sectionIndex: 1,
        sectionTitle: "Epilogue",
        pageNumber: 4,
        type: "paragraph",
        text: "The Time Traveller (for so it will be convenient to speak of him) was expounding a recondite matter to us. His grey eyes shone and twinkled.",
      },
      {
        id: "tm-epilogue-end",
        index: 3,
        sectionIndex: 2,
        sectionTitle: "Epilogue",
        pageNumber: 90,
        type: "paragraph",
        text: "One cannot choose but wonder. Will he ever return? It may be that he swept back into the past.",
      },
    ];

    const { categoryBySegmentIndex } = classifyBookSegments(timeMachineSegments);
    expect(categoryBySegmentIndex[0]).toBe("table_of_contents");
    expect(categoryBySegmentIndex[1]).toBe("main");
    expect(categoryBySegmentIndex[2]).toBe("main");
    expect(categoryBySegmentIndex[3]).toBe("main");

    // Skip button must appear on the TOC segment and jump to the next main segment
    expect(getActiveSkippableSection(timeMachineSegments, 0)).toEqual({
      category: "table_of_contents",
      label: "Skip to story",
      nextMainIndex: 1,
    });

    // Actual narrative and real Epilogue narrative must NOT trigger Skip
    expect(getActiveSkippableSection(timeMachineSegments, 2)).toBeNull();
    expect(getActiveSkippableSection(timeMachineSegments, 3)).toBeNull();
  });

  it("classifies standalone illustration placeholders and author biographies as skippable without skipping story", () => {
    const segs: BookNarrationSegment[] = [
      {
        id: "bio-1",
        index: 0,
        sectionIndex: 1,
        sectionTitle: "About the Author",
        pageNumber: 1,
        type: "paragraph",
        text: "H. G. Wells is the author of many classic science fiction novels.",
      },
      {
        id: "img-1",
        index: 1,
        sectionIndex: 2,
        sectionTitle: "Chapter 1",
        pageNumber: 2,
        type: "paragraph",
        text: "[Illustration: The Time Machine in the laboratory]",
      },
      {
        id: "main-1",
        index: 2,
        sectionIndex: 2,
        sectionTitle: "Chapter 1",
        pageNumber: 2,
        type: "paragraph",
        text: "The fire burnt brightly, and the soft radiance caught the bubbles in our glasses.",
      },
    ];

    const { categoryBySegmentIndex } = classifyBookSegments(segs);
    expect(categoryBySegmentIndex).toEqual(["author_bio", "title_page", "main"]);
    expect(getActiveSkippableSection(segs, 0)?.nextMainIndex).toBe(2);
    expect(getActiveSkippableSection(segs, 1)?.nextMainIndex).toBe(2);
    expect(getActiveSkippableSection(segs, 2)).toBeNull();
  });
});
