import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BookNarrationSegment } from "@/lib/book-parser";
import {
  BookReaderPage,
  computeActiveSentenceIndex,
  HighlightedSegmentText,
  splitIntoSentences,
} from "./BookReaderPage";

describe("Sentence-level narration highlighting", () => {
  const sampleParagraph =
    'Mira stepped onto the lantern-lit pier. "Are you hurt?" she asked softly. The stranger looked toward the distant lighthouse and smiled.';

  it("splits dialogue and multi-sentence paragraphs cleanly with closing quotes preserved", () => {
    const sentences = splitIntoSentences(sampleParagraph);
    expect(sentences).toHaveLength(3);
    expect(sentences[0]?.trim()).toBe("Mira stepped onto the lantern-lit pier.");
    expect(sentences[1]?.trim()).toBe('"Are you hurt?" she asked softly.');
    expect(sentences[2]?.trim()).toBe(
      "The stranger looked toward the distant lighthouse and smiled."
    );
  });

  it("highlights only the first sentence when duration is 0 or playback has not started (never the whole paragraph)", () => {
    render(
      <HighlightedSegmentText
        text={sampleParagraph}
        isActive
        currentTime={0}
        duration={0}
      />
    );

    const highlighted = screen.getAllByTestId("active-narration-sentence");
    expect(highlighted).toHaveLength(1);
    expect(highlighted[0]).toHaveTextContent(
      "Mira stepped onto the lantern-lit pier."
    );
    expect(highlighted[0]).not.toHaveTextContent("The stranger looked");
  });

  it("advances highlight one sentence at a time and clears previous sentence on progress or seeking", () => {
    const { rerender } = render(
      <HighlightedSegmentText
        text={sampleParagraph}
        isActive
        currentTime={1}
        duration={12}
      />
    );
    expect(screen.getByTestId("active-narration-sentence")).toHaveTextContent(
      "Mira stepped onto the lantern-lit pier."
    );

    // Advance into second sentence
    rerender(
      <HighlightedSegmentText
        text={sampleParagraph}
        isActive
        currentTime={5}
        duration={12}
      />
    );
    expect(screen.getAllByTestId("active-narration-sentence")).toHaveLength(1);
    expect(screen.getByTestId("active-narration-sentence")).toHaveTextContent(
      '"Are you hurt?" she asked softly.'
    );

    // Advance into third sentence
    rerender(
      <HighlightedSegmentText
        text={sampleParagraph}
        isActive
        currentTime={10}
        duration={12}
      />
    );
    expect(screen.getAllByTestId("active-narration-sentence")).toHaveLength(1);
    expect(screen.getByTestId("active-narration-sentence")).toHaveTextContent(
      "The stranger looked toward the distant lighthouse and smiled."
    );

    // Seek backwards to first sentence
    rerender(
      <HighlightedSegmentText
        text={sampleParagraph}
        isActive
        currentTime={0.5}
        duration={12}
      />
    );
    expect(screen.getByTestId("active-narration-sentence")).toHaveTextContent(
      "Mira stepped onto the lantern-lit pier."
    );
  });

  it("weights sentence timing by spoken length rather than equal division", () => {
    const sentences = [
      "Wait.",
      "This much longer second sentence takes significantly more time for the narrator to read aloud.",
    ];
    // At 30% of duration, a 5-char sentence is already finished and narrator is in sentence 2
    expect(computeActiveSentenceIndex(sentences, 3, 10)).toBe(1);
  });

  it("highlights strictly one sentence across a paragraph split across two pages", () => {
    const part1 = 'Mira stepped onto the lantern-lit pier. "Are you hurt?" she asked softly. ';
    const part2 = "The stranger looked toward the distant lighthouse and smiled.";

    const { rerender } = render(
      <div>
        <div data-testid="page-left">
          <HighlightedSegmentText
            text={part1}
            fullText={sampleParagraph}
            isContinuation={false}
            isActive
            currentTime={10}
            duration={12}
          />
        </div>
        <div data-testid="page-right">
          <HighlightedSegmentText
            text={part2}
            fullText={sampleParagraph}
            isContinuation
            isActive
            currentTime={10}
            duration={12}
          />
        </div>
      </div>
    );

    // Only page-right should have the highlight at t=10/12
    const activeSpans = screen.getAllByTestId("active-narration-sentence");
    expect(activeSpans).toHaveLength(1);
    expect(screen.getByTestId("page-right")).toContainElement(activeSpans[0]);

    // When segment becomes inactive, zero highlights remain
    rerender(
      <div>
        <HighlightedSegmentText
          text={part1}
          fullText={sampleParagraph}
          isActive={false}
          currentTime={10}
          duration={12}
        />
      </div>
    );
    expect(screen.queryByTestId("active-narration-sentence")).not.toBeInTheDocument();
  });

  it("automatically turns pages as narration advances across spreads and keeps manual browse when paused", () => {
    const longSegments: BookNarrationSegment[] = Array.from({ length: 12 }, (_, i) => ({
      id: `seg-${i}`,
      index: i,
      sectionIndex: i < 6 ? 1 : 2,
      sectionTitle: i < 6 ? "Chapter I" : "Chapter II",
      pageNumber: i + 1,
      type: "paragraph" as const,
      text: `Segment ${i + 1} has enough narrative text to occupy multiple lines across the book spread. It continues with another clear sentence so pagination spreads across several pages cleanly. `,
    }));

    const onPageInfoChange = vi.fn();
    const onSelectSegment = vi.fn();

    const { rerender } = render(
      <BookReaderPage
        title="Test Book"
        author="Author"
        segments={longSegments}
        currentSegmentIndex={0}
        isPlaying={false}
        pageCount={null}
        currentTime={0}
        duration={10}
        onPageInfoChange={onPageInfoChange}
        onSelectSegment={onSelectSegment}
      />
    );

    const lastCall = () =>
      onPageInfoChange.mock.calls[onPageInfoChange.mock.calls.length - 1]?.[0];
    expect(lastCall()?.currentPage).toBe(1);

    // Manually flip spread while paused -> stays on manual page
    const nextBtn = screen.getAllByRole("button", { name: /Next page/i })[0];
    fireEvent.click(nextBtn);
    const afterManualFlip = lastCall()?.currentPage ?? 1;
    expect(afterManualFlip).toBeGreaterThan(1);

    // Start playing on segment 0 -> clears manualPageIndex and snaps back to segment 0's page
    rerender(
      <BookReaderPage
        title="Test Book"
        author="Author"
        segments={longSegments}
        currentSegmentIndex={0}
        isPlaying={true}
        pageCount={null}
        currentTime={1}
        duration={10}
        onPageInfoChange={onPageInfoChange}
        onSelectSegment={onSelectSegment}
      />
    );
    expect(lastCall()?.currentPage).toBe(1);

    // Advance narration to segment 11 (Chapter II, later page) -> turns page automatically
    rerender(
      <BookReaderPage
        title="Test Book"
        author="Author"
        segments={longSegments}
        currentSegmentIndex={11}
        isPlaying={true}
        pageCount={null}
        currentTime={1}
        duration={10}
        onPageInfoChange={onPageInfoChange}
        onSelectSegment={onSelectSegment}
      />
    );
    expect(lastCall()?.currentPage).toBeGreaterThan(1);
    const activeSpans = screen.getAllByTestId("active-narration-sentence");
    expect(activeSpans.length).toBeGreaterThanOrEqual(1);
  });
});
