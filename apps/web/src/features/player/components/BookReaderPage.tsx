"use client";

import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import {
  type CSSProperties,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { cn } from "@/lib/utils";
import {
  type ResolvedReaderTypography,
  resolveReaderTypography,
} from "../config/reader-typography";
import {
  formatTableAsSliceText,
  parseStructuredBlock,
} from "../utils/structured-content";

export interface BookPageItem {
  segment: BookNarrationSegment;
  globalIndex: number;
  sliceText: string;
  sliceStartOffset: number;
  isContinuation: boolean;
  continuesToNextPage: boolean;
}

export interface ReaderPageData {
  pageIndex: number;
  displayPageNumber: number;
  items: BookPageItem[];
  sectionTitle: string;
}

export interface PaginationBudget {
  maxLinesPerPage: number;
  firstPageReservedLines: number;
  charsPerLine: number;
  paragraphGapLines: number;
}

const DEFAULT_BUDGET: PaginationBudget = {
  maxLinesPerPage: 16,
  firstPageReservedLines: 6,
  charsPerLine: 70,
  paragraphGapLines: 0.42,
};

function estimateTextLines(
  text: string,
  charsPerLine: number,
  isHeading: boolean
): number {
  const safeCharsPerLine = Math.max(30, charsPerLine);
  if (isHeading) {
    return Math.max(1.8, Math.ceil(text.length / Math.max(20, safeCharsPerLine * 0.65)) + 0.6);
  }
  const block = parseStructuredBlock(text);
  if (block.kind === "table") {
    return 2.2 + block.rows.length * 1.65;
  }
  if (block.kind === "list") {
    return block.items.reduce(
      (sum, item) => sum + Math.max(1, Math.ceil(item.length / Math.max(24, safeCharsPerLine - 4))) + 0.25,
      0.5
    );
  }
  return Math.max(1, Math.ceil(text.length / safeCharsPerLine));
}

function splitTextForLines(
  text: string,
  maxLines: number,
  charsPerLine: number
): { head: string; tail: string } | null {
  if (maxLines < 2) return null;
  const maxChars = Math.floor(maxLines * charsPerLine * 0.9);
  if (maxChars <= 36 || maxChars >= text.length) return null;

  const searchWindow = text.slice(0, maxChars);
  const minAcceptable = Math.floor(maxChars * 0.5);

  const sentenceEnd = Math.max(
    searchWindow.lastIndexOf(". "),
    searchWindow.lastIndexOf("! "),
    searchWindow.lastIndexOf("? "),
    searchWindow.lastIndexOf('." '),
    searchWindow.lastIndexOf(".” ")
  );

  let splitAt = -1;
  if (sentenceEnd >= minAcceptable) {
    splitAt = sentenceEnd + 1;
  } else {
    const lastSpace = searchWindow.lastIndexOf(" ");
    if (lastSpace >= minAcceptable) {
      splitAt = lastSpace;
    }
  }

  if (splitAt <= 0) return null;

  const head = text.slice(0, splitAt).trimEnd();
  const tail = text.slice(splitAt).trimStart();
  if (!head || !tail) return null;
  return { head, tail };
}

/**
 * Splits narration segments into balanced, overflow-safe pages sized to the viewport.
 * Supports multi-page tables (repeating headers), lists, headings, and paragraph flow
 * without duplicating or skipping any text.
 */
export function paginateBookSegments(
  segments: BookNarrationSegment[],
  budget: PaginationBudget = DEFAULT_BUDGET,
  hiddenSegmentIndices?: Set<number>
): ReaderPageData[] {
  if (segments.length === 0) return [];

  const pages: ReaderPageData[] = [];
  let currentItems: BookPageItem[] = [];
  let currentLines = 0;

  const getLineLimit = (pageIdx: number) =>
    pageIdx === 0
      ? Math.max(6, budget.maxLinesPerPage - budget.firstPageReservedLines)
      : budget.maxLinesPerPage;

  const flushPage = () => {
    if (currentItems.length === 0) return;
    const firstSeg = currentItems[0].segment;
    const firstPageNum = firstSeg.pageNumber ?? 0;
    pages.push({
      pageIndex: pages.length,
      displayPageNumber: firstPageNum > 0 ? firstPageNum + pages.length : pages.length + 1,
      items: currentItems,
      sectionTitle: firstSeg.sectionTitle || "Chapter",
    });
    currentItems = [];
    currentLines = 0;
  };

  let lastVisibleSeg: BookNarrationSegment | null = null;
  for (let i = 0; i < segments.length; i++) {
    if (hiddenSegmentIndices?.has(i)) continue;
    const seg = segments[i];
    const isHeading = seg.type === "heading";
    const startsNewSection = Boolean(
      lastVisibleSeg &&
        (seg.chapterId && lastVisibleSeg.chapterId
          ? seg.chapterId !== lastVisibleSeg.chapterId
          : seg.sectionIndex !== lastVisibleSeg.sectionIndex)
    );
    lastVisibleSeg = seg;

    if (currentItems.length > 0 && startsNewSection) {
      flushPage();
    }

    // Prevent orphaned headings at the bottom of a page
    if (isHeading && currentItems.length > 0) {
      const nextSeg = i + 1 < segments.length ? segments[i + 1] : null;
      const headingLines = estimateTextLines(seg.text, budget.charsPerLine, true);
      const nextPreviewLines = nextSeg
        ? Math.min(2.5, estimateTextLines(nextSeg.text, budget.charsPerLine, false))
        : 0;
      const limit = getLineLimit(pages.length);
      if (currentLines + headingLines + nextPreviewLines > limit) {
        flushPage();
      }
    }

    const structured = !isHeading ? parseStructuredBlock(seg.text) : null;

    // Split multi-row tables cleanly across pages, repeating headers on continuation pages
    if (structured && structured.kind === "table" && structured.rows.length > 1) {
      let remainingRows = [...structured.rows];
      let isContinuation = false;

      while (remainingRows.length > 0) {
        const lineLimit = getLineLimit(pages.length);
        const gap = currentItems.length > 0 ? budget.paragraphGapLines : 0;
        const availableLines = lineLimit - currentLines - gap;
        const headerLines = 2.4;
        const rowHeightLines = 1.65;
        const maxRowsHere = Math.floor((availableLines - headerLines) / rowHeightLines);

        if (maxRowsHere < 1 && currentItems.length > 0) {
          flushPage();
          continue;
        }

        const takeCount = Math.max(1, Math.min(remainingRows.length, maxRowsHere));
        const chunkRows = remainingRows.slice(0, takeCount);
        remainingRows = remainingRows.slice(takeCount);

        const sliceText = formatTableAsSliceText(structured.headers, chunkRows);
        currentItems.push({
          segment: seg,
          globalIndex: i,
          sliceText,
          sliceStartOffset: 0,
          isContinuation,
          continuesToNextPage: remainingRows.length > 0,
        });
        currentLines += gap + headerLines + chunkRows.length * rowHeightLines;
        isContinuation = true;

        if (remainingRows.length > 0) {
          flushPage();
        }
      }
      continue;
    }

    let remainingText = seg.text;
    let sliceStartOffset = 0;
    let isContinuation = false;

    while (remainingText.length > 0) {
      const lineLimit = getLineLimit(pages.length);
      const gap = currentItems.length > 0 ? budget.paragraphGapLines : 0;
      const availableLines = lineLimit - currentLines - gap;
      const neededLines = estimateTextLines(remainingText, budget.charsPerLine, isHeading);

      if (isHeading && currentItems.length > 0 && availableLines < neededLines + 2.5) {
        flushPage();
        continue;
      }

      if (neededLines <= availableLines || (currentItems.length === 0 && availableLines <= 2)) {
        currentItems.push({
          segment: seg,
          globalIndex: i,
          sliceText: remainingText,
          sliceStartOffset,
          isContinuation,
          continuesToNextPage: false,
        });
        currentLines += gap + neededLines;
        remainingText = "";
      } else {
        const split = !isHeading
          ? splitTextForLines(remainingText, availableLines, budget.charsPerLine)
          : null;

        if (split) {
          currentItems.push({
            segment: seg,
            globalIndex: i,
            sliceText: split.head,
            sliceStartOffset,
            isContinuation,
            continuesToNextPage: true,
          });
          flushPage();
          const consumed = remainingText.length - split.tail.length;
          sliceStartOffset += Math.max(0, consumed);
          remainingText = split.tail;
          isContinuation = true;
        } else if (currentItems.length > 0) {
          flushPage();
        } else {
          currentItems.push({
            segment: seg,
            globalIndex: i,
            sliceText: remainingText,
            sliceStartOffset,
            isContinuation,
            continuesToNextPage: false,
          });
          currentLines += neededLines;
          remainingText = "";
        }
      }
    }
  }

  flushPage();

  const basePage = Math.max(1, segments[0]?.pageNumber ?? 1);
  return pages.map((p, idx) => ({
    ...p,
    displayPageNumber: basePage + idx,
  }));
}

export function splitIntoSentences(text: string): string[] {
  const raw = text.match(/[^.!?]+[.!?]+["'”’)\]]*(?:\s+|$)|[^.!?]+$/g);
  if (!raw || raw.length === 0) return [text];

  const merged: string[] = [];
  for (const chunk of raw) {
    if (merged.length > 0 && /^[a-z]/.test(chunk.trimStart())) {
      merged[merged.length - 1] += chunk;
    } else {
      merged.push(chunk);
    }
  }
  return merged;
}

export function computeActiveSentenceIndex(
  sentences: string[],
  currentTime: number,
  duration: number
): number {
  if (sentences.length <= 1 || duration <= 0 || currentTime <= 0) {
    return 0;
  }

  const weights = sentences.map((s) => Math.max(8, s.trim().length) + 4);
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  if (totalWeight <= 0) return 0;

  const progress = Math.min(0.9999, Math.max(0, currentTime / duration));
  const target = progress * totalWeight;

  let cumulative = 0;
  for (let i = 0; i < weights.length; i += 1) {
    cumulative += weights[i];
    if (target < cumulative) {
      return i;
    }
  }
  return sentences.length - 1;
}

export function computeSentenceStartRatio(
  sentences: string[],
  sentenceIndex: number
): number {
  if (sentences.length <= 1 || sentenceIndex <= 0) {
    return 0;
  }

  const clampedIdx = Math.min(sentenceIndex, sentences.length - 1);
  const weights = sentences.map((s) => Math.max(8, s.trim().length) + 4);
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  if (totalWeight <= 0) return 0;

  let beforeWeight = 0;
  for (let i = 0; i < clampedIdx; i += 1) {
    beforeWeight += weights[i];
  }
  return Math.min(0.96, Math.max(0, beforeWeight / totalWeight));
}

export function HighlightedSegmentText({
  text,
  fullText,
  sliceStartOffset,
  isContinuation = false,
  isActive,
  currentTime,
  duration,
  activeSentenceOverride = null,
}: {
  text: string;
  fullText?: string;
  sliceStartOffset?: number;
  isContinuation?: boolean;
  isActive: boolean;
  currentTime: number;
  duration: number;
  activeSentenceOverride?: number | null;
}) {
  const sourceText = fullText ?? text;
  const fullSentences = splitIntoSentences(sourceText);

  const activeSentenceIdx = isActive
    ? activeSentenceOverride !== null && activeSentenceOverride >= 0
      ? Math.min(activeSentenceOverride, Math.max(0, fullSentences.length - 1))
      : computeActiveSentenceIndex(fullSentences, currentTime, duration)
    : -1;

  const fullSentenceRanges = fullSentences.reduce<
    Array<{ start: number; end: number }>
  >((acc, sentence) => {
    const start = acc.length === 0 ? 0 : acc[acc.length - 1].end;
    acc.push({ start, end: start + sentence.length });
    return acc;
  }, []);

  const sliceStart =
    typeof sliceStartOffset === "number"
      ? sliceStartOffset
      : fullText && isContinuation
        ? Math.max(0, sourceText.lastIndexOf(text))
        : 0;
  const sliceSentences = splitIntoSentences(text);

  const sentenceEntries = sliceSentences.reduce<
    Array<{ sentence: string; start: number; end: number; globalSentenceIndex: number }>
  >((acc, sentence) => {
    const start = acc.length === 0 ? sliceStart : acc[acc.length - 1].end;
    const end = start + sentence.length;
    const midpoint = start + Math.floor(sentence.length / 2);
    let matchedIdx = fullSentenceRanges.findIndex(
      (r) => midpoint >= r.start && midpoint < r.end
    );
    if (matchedIdx < 0) {
      matchedIdx = fullSentenceRanges.findIndex(
        (r) => end > r.start && start < r.end
      );
    }
    acc.push({
      sentence,
      start,
      end,
      globalSentenceIndex: matchedIdx >= 0 ? matchedIdx : acc.length,
    });
    return acc;
  }, []);

  return (
    <>
      {sentenceEntries.map(({ sentence, globalSentenceIndex }, idx) => {
        const isCurrentSentence =
          activeSentenceIdx >= 0 && globalSentenceIndex === activeSentenceIdx;

        const leadingSpaceMatch = sentence.match(/^(\s+)/);
        const trailingSpaceMatch = sentence.match(/(\s+)$/);
        const leading = leadingSpaceMatch ? leadingSpaceMatch[1] : "";
        const trailing = trailingSpaceMatch ? trailingSpaceMatch[1] : "";
        const core = sentence.slice(leading.length, sentence.length - trailing.length);

        return (
          <span key={idx}>
            {leading}
            <span
              data-sentence-index={globalSentenceIndex}
              data-testid={isCurrentSentence ? "active-narration-sentence" : undefined}
              className={cn(
                "cursor-pointer rounded-sm px-0.5 box-decoration-clone transition-colors duration-150",
                isCurrentSentence
                  ? ""
                  : "hover:bg-[var(--reamora-reader-highlight-bg,rgba(203,183,212,0.28))]"
              )}
              style={
                isCurrentSentence
                  ? {
                      backgroundColor:
                        "var(--reamora-reader-highlight-bg, rgba(203, 183, 212, 0.65))",
                      color: "var(--reamora-reader-highlight-fg, #211620)",
                    }
                  : undefined
              }
            >
              {core || sentence}
            </span>
            {trailing}
          </span>
        );
      })}
    </>
  );
}

interface BookReaderPageProps {
  title: string;
  author: string;
  segments: BookNarrationSegment[];
  currentSegmentIndex: number;
  isPlaying?: boolean;
  pageCount: number | null;
  currentTime?: number;
  duration?: number;
  selectedSentenceIndex?: number | null;
  fullScreen?: boolean;
  typography?: ResolvedReaderTypography;
  hiddenSegmentIndices?: Set<number>;
  navigationRevision?: number;
  onPageInfoChange?: (info: { currentPage: number; totalPages: number }) => void;
  requestedPage?: {
    pageNumber: number;
    lineNumber?: number;
    autoPlay?: boolean;
    seq: number;
  } | null;
  onNavigateToPageTarget?: (target: {
    seq: number;
    pageNumber: number;
    totalPages: number;
    segmentIndex: number;
    sentenceIndex?: number;
    ratio?: number;
    autoPlay?: boolean;
  }) => void;
  onPageJump?: (firstSegmentIndex: number) => void;
  onSelectSegment: (index: number, sentenceIndex?: number, sentenceRatio?: number) => void;
  mobileChromeHidden?: boolean;
  onToggleMobileChrome?: () => void;
}

export function BookReaderPage({
  title,
  author,
  segments,
  currentSegmentIndex,
  isPlaying = false,
  currentTime = 0,
  duration = 0,
  selectedSentenceIndex = null,
  fullScreen = false,
  typography,
  hiddenSegmentIndices,
  navigationRevision = 0,
  onPageInfoChange,
  requestedPage,
  onNavigateToPageTarget,
  onPageJump,
  onSelectSegment,
  mobileChromeHidden = false,
  onToggleMobileChrome,
}: BookReaderPageProps) {
  const resolvedTypography = useMemo(
    () => typography ?? resolveReaderTypography(),
    [typography]
  );
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const articleRef = useRef<HTMLElement | null>(null);
  const leftContentRef = useRef<HTMLDivElement | null>(null);
  const rightContentRef = useRef<HTMLDivElement | null>(null);
  const mobileContentRef = useRef<HTMLDivElement | null>(null);

  const [containerSize, setContainerSize] = useState<{ width: number; height: number } | null>(
    null
  );
  const [overflowReductionLines, setOverflowReductionLines] = useState(0);

  useEffect(() => {
    const el = articleRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      if (width <= 0 || height <= 0) return;
      setContainerSize((prev) =>
        prev && prev.width === width && prev.height === height ? prev : { width, height }
      );
      setOverflowReductionLines(0);
    };

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const width = Math.round(entry.contentRect.width);
      const height = Math.round(entry.contentRect.height);
      if (width <= 0 || height <= 0) return;
      setContainerSize((prev) =>
        prev && prev.width === width && prev.height === height ? prev : { width, height }
      );
      setOverflowReductionLines(0);
    });
    observer.observe(el);

    const handleRelayout = () => {
      requestAnimationFrame(measure);
    };
    document.addEventListener("fullscreenchange", handleRelayout);
    window.addEventListener("resize", handleRelayout);

    return () => {
      observer.disconnect();
      document.removeEventListener("fullscreenchange", handleRelayout);
      window.removeEventListener("resize", handleRelayout);
    };
  }, []);

  // Reset overflow reduction when typography or segments change
  const typoKey = `${resolvedTypography.bodySizePx}-${resolvedTypography.lineHeight}-${resolvedTypography.fontOption.id}-${segments.length}`;
  const [lastTypoKey, setLastTypoKey] = useState(typoKey);
  if (lastTypoKey !== typoKey) {
    setLastTypoKey(typoKey);
    if (overflowReductionLines !== 0) {
      setOverflowReductionLines(0);
    }
  }

  const budget = useMemo<PaginationBudget>(() => {
    const bodySize = resolvedTypography.bodySizePx;
    const lineHeight = resolvedTypography.lineHeight;
    const charWidthFactor =
      resolvedTypography.fontOption.id === "merriweather"
        ? 0.45
        : resolvedTypography.fontOption.id === "system"
          ? 0.43
          : 0.415;
    const avgCharWidth = bodySize * charWidthFactor;
    const linePx = bodySize * lineHeight;
    const paragraphGapLines = Math.max(0.28, 14 / linePx);

    if (!containerSize) {
      return {
        maxLinesPerPage: Math.max(6, Math.floor(480 / linePx) - overflowReductionLines),
        firstPageReservedLines: 6,
        charsPerLine: Math.max(30, Math.floor(520 / avgCharWidth)),
        paragraphGapLines,
      };
    }

    const isDesktopSpread = containerSize.width >= 960;
    const columnWidth = isDesktopSpread
      ? containerSize.width / 2 - 96
      : Math.max(220, containerSize.width - 44);
    const charsPerLine = Math.max(26, Math.floor(columnWidth / avgCharWidth));
    // Reserve outer frame + page vertical padding + footer + safety margin
    const reservedVertical = isDesktopSpread ? 148 : 110;
    const availableContentHeight = Math.max(180, containerSize.height - reservedVertical);
    const baseMaxLines = Math.max(6, Math.floor(availableContentHeight / linePx));
    const maxLinesPerPage = Math.max(5, baseMaxLines - overflowReductionLines);

    return {
      maxLinesPerPage,
      firstPageReservedLines: 6,
      charsPerLine,
      paragraphGapLines,
    };
  }, [
    containerSize,
    resolvedTypography.bodySizePx,
    resolvedTypography.lineHeight,
    resolvedTypography.fontOption.id,
    overflowReductionLines,
  ]);

  const pages = useMemo(
    () => paginateBookSegments(segments, budget, hiddenSegmentIndices),
    [segments, budget, hiddenSegmentIndices]
  );

  const activePageIndexFromSegment = useMemo(() => {
    const matchingPages = pages.filter((p) =>
      p.items.some((item) => item.globalIndex === currentSegmentIndex)
    );
    if (matchingPages.length === 0) return 0;
    if (matchingPages.length === 1) return matchingPages[0].pageIndex;

    const activeSeg = segments[currentSegmentIndex];
    if (!activeSeg) return matchingPages[0].pageIndex;

    const fullSentences = splitIntoSentences(activeSeg.text);
    const activeSentenceIdx =
      selectedSentenceIndex !== null && selectedSentenceIndex >= 0
        ? Math.min(selectedSentenceIndex, Math.max(0, fullSentences.length - 1))
        : computeActiveSentenceIndex(fullSentences, currentTime, duration);

    let charOffset = 0;
    for (let i = 0; i < activeSentenceIdx; i += 1) {
      charOffset += fullSentences[i].length;
    }
    const activeSentLen = fullSentences[activeSentenceIdx]?.length ?? 1;
    const sentMidOffset = charOffset + Math.floor(activeSentLen / 2);

    const exactPage = matchingPages.find((p) =>
      p.items.some((item) => {
        if (item.globalIndex !== currentSegmentIndex) return false;
        const start = item.sliceStartOffset;
        const end = start + item.sliceText.length;
        return sentMidOffset >= start && sentMidOffset <= end;
      })
    );

    if (exactPage) return exactPage.pageIndex;

    const nextPage = matchingPages.find((p) =>
      p.items.some(
        (item) =>
          item.globalIndex === currentSegmentIndex &&
          item.sliceStartOffset + item.sliceText.length > charOffset
      )
    );
    return nextPage ? nextPage.pageIndex : matchingPages[matchingPages.length - 1].pageIndex;
  }, [pages, segments, currentSegmentIndex, selectedSentenceIndex, currentTime, duration]);

  const [manualPageIndex, setManualPageIndex] = useState<number | null>(null);
  const [lastSyncedSegment, setLastSyncedSegment] = useState(currentSegmentIndex);
  const [lastNavRevision, setLastNavRevision] = useState(navigationRevision);
  const [lastActivePageFromSeg, setLastActivePageFromSeg] = useState(activePageIndexFromSegment);
  const [lastIsPlaying, setLastIsPlaying] = useState(isPlaying);
  const [lastRequestedSeq, setLastRequestedSeq] = useState<number | null>(null);

  if (lastSyncedSegment !== currentSegmentIndex || lastNavRevision !== navigationRevision) {
    setLastSyncedSegment(currentSegmentIndex);
    setLastNavRevision(navigationRevision);
    if (manualPageIndex !== null) {
      setManualPageIndex(null);
    }
  }

  // While narration is actively playing, follow activePageIndexFromSegment automatically
  // whenever playback starts or crosses into a new page (including inside multi-page segments).
  if (lastIsPlaying !== isPlaying) {
    setLastIsPlaying(isPlaying);
    if (isPlaying && manualPageIndex !== null && !requestedPage) {
      setManualPageIndex(null);
    }
  }

  if (lastActivePageFromSeg !== activePageIndexFromSegment) {
    setLastActivePageFromSeg(activePageIndexFromSegment);
    if (isPlaying && manualPageIndex !== null) {
      setManualPageIndex(null);
    }
  }

  if (requestedPage && requestedPage.seq !== lastRequestedSeq && pages.length > 0) {
    setLastRequestedSeq(requestedPage.seq);
    const targetIdx = Math.min(
      Math.max(0, requestedPage.pageNumber - 1),
      Math.max(0, pages.length - 1)
    );
    setManualPageIndex(targetIdx);
  }

  useEffect(() => {
    if (!requestedPage || pages.length === 0 || !onNavigateToPageTarget) return;
    if (lastRequestedSeq !== requestedPage.seq) return;

    const targetIdx = Math.min(
      Math.max(0, requestedPage.pageNumber - 1),
      Math.max(0, pages.length - 1)
    );
    const page = pages[targetIdx];
    if (!page || page.items.length === 0) return;

    const bodyItems = page.items.filter((it) => it.segment.type !== "heading");
    const candidateItems = bodyItems.length > 0 ? bodyItems : page.items;

    const pageLines: Array<{
      globalIndex: number;
      sentenceIndex: number;
      ratio: number;
    }> = [];
    for (const item of candidateItems) {
      const sentences = item.sliceText
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const count = Math.max(1, sentences.length);
      for (let sIdx = 0; sIdx < count; sIdx++) {
        pageLines.push({
          globalIndex: item.globalIndex,
          sentenceIndex: sIdx,
          ratio: count > 1 ? sIdx / count : 0,
        });
      }
    }

    const reqLine = requestedPage.lineNumber;
    const chosen =
      reqLine && reqLine >= 1 && pageLines.length > 0
        ? pageLines[Math.min(reqLine - 1, pageLines.length - 1)]
        : pageLines[0] ?? {
            globalIndex: candidateItems[0].globalIndex,
            sentenceIndex: 0,
            ratio: 0,
          };

    onNavigateToPageTarget({
      seq: requestedPage.seq,
      pageNumber: targetIdx + 1,
      totalPages: pages.length,
      segmentIndex: chosen.globalIndex,
      sentenceIndex: chosen.sentenceIndex,
      ratio: chosen.ratio,
      autoPlay: requestedPage.autoPlay,
    });
  }, [requestedPage, lastRequestedSeq, pages, onNavigateToPageTarget]);

  const effectivePageIndex = Math.min(
    Math.max(0, manualPageIndex ?? activePageIndexFromSegment),
    Math.max(0, pages.length - 1)
  );

  const spreadIndex = Math.floor(effectivePageIndex / 2);
  const leftPage = pages[spreadIndex * 2] ?? null;
  const rightPage = pages[spreadIndex * 2 + 1] ?? null;
  const mobilePage = pages[effectivePageIndex] ?? null;

  // DOM overflow detection: if any visible page content exceeds its container height,
  // reduce maxLinesPerPage and repaginate so text never clips or overlaps the footer.
  useLayoutEffect(() => {
    if (overflowReductionLines >= 10) return;
    const refs = [leftContentRef.current, rightContentRef.current, mobileContentRef.current];
    const hasOverflow = refs.some(
      (el) => el !== null && el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 2
    );
    if (hasOverflow) {
      const id = requestAnimationFrame(() => {
        setOverflowReductionLines((prev) => Math.min(10, prev + 1));
      });
      return () => cancelAnimationFrame(id);
    }
  }, [pages, effectivePageIndex, overflowReductionLines]);

  useEffect(() => {
    activeRef.current?.scrollIntoView?.({
      behavior: "smooth",
      block: "nearest",
    });
  }, [currentSegmentIndex]);

  useEffect(() => {
    if (onPageInfoChange && pages.length > 0) {
      onPageInfoChange({
        currentPage: effectivePageIndex + 1,
        totalPages: pages.length,
      });
    }
  }, [onPageInfoChange, effectivePageIndex, pages.length]);

  const canGoPrevSpread = spreadIndex > 0;
  const canGoNextSpread = (spreadIndex + 1) * 2 < pages.length;
  const canGoPrevMobile = effectivePageIndex > 0;
  const canGoNextMobile = effectivePageIndex + 1 < pages.length;

  const jumpToPageIndex = (targetIdx: number) => {
    const clamped = Math.min(Math.max(0, targetIdx), Math.max(0, pages.length - 1));
    setManualPageIndex(clamped);
    const targetPage = pages[clamped];
    const firstItem =
      targetPage?.items.find((it) => !hiddenSegmentIndices?.has(it.globalIndex)) ??
      targetPage?.items[0];
    if (firstItem) {
      onPageJump?.(firstItem.globalIndex);
    }
  };

  const renderSegmentBody = (
    item: BookPageItem,
    isActive: boolean
  ) => {
    const { segment, sliceText } = item;
    if (segment.type === "heading") {
      return (
        <div className="py-1.5 text-center">
          <h2
            className="font-[family-name:var(--reader-heading-font)] font-medium leading-[1.28] text-[var(--reader-heading-color)] [overflow-wrap:anywhere]"
            style={{ fontSize: "var(--reader-heading-size)" }}
          >
            <HighlightedSegmentText
              text={sliceText}
              fullText={segment.text}
              sliceStartOffset={item.sliceStartOffset}
              isContinuation={item.isContinuation}
              isActive={isActive}
              currentTime={currentTime}
              duration={duration}
              activeSentenceOverride={isActive ? selectedSentenceIndex : null}
            />
          </h2>
        </div>
      );
    }

    const structured = parseStructuredBlock(sliceText);

    if (structured.kind === "table") {
      return (
        <div
          className={cn(
            "w-full overflow-x-auto rounded-lg border border-[var(--reader-page-border)]",
            isActive && "ring-2 ring-[#cbb7d4]"
          )}
        >
          <table className="w-full border-collapse text-left font-[family-name:var(--reader-ui-font)] text-[12.5px] leading-snug text-[var(--reader-body-color)]">
            <thead>
              <tr className="border-b border-[var(--reader-page-border)] bg-black/[0.04]">
                {structured.headers.map((header, hIdx) => (
                  <th
                    key={hIdx}
                    scope="col"
                    className="px-2.5 py-1.5 font-semibold text-[var(--reader-heading-color)]"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {structured.rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className={cn(
                    "border-b border-[var(--reader-page-border)]/70 last:border-b-0",
                    rIdx % 2 === 1 && "bg-black/[0.015]"
                  )}
                >
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-2.5 py-1.5 align-top">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (structured.kind === "list") {
      const ListTag = structured.ordered ? "ol" : "ul";
      const activeListItemIdx = isActive
        ? computeActiveSentenceIndex(structured.items, currentTime, duration)
        : -1;
      return (
        <ListTag
          className={cn(
            "space-y-1.5 pl-5 font-[family-name:var(--reader-font-family)] text-[var(--reader-body-color)]",
            structured.ordered ? "list-decimal" : "list-disc"
          )}
          style={{
            fontSize: "var(--reader-body-size)",
            lineHeight: "var(--reader-body-line-height)",
          }}
        >
          {structured.items.map((listItem, lIdx) => (
            <li key={lIdx}>
              <HighlightedSegmentText
                text={listItem}
                isActive={isActive && lIdx === activeListItemIdx}
                currentTime={currentTime}
                duration={duration}
              />
            </li>
          ))}
        </ListTag>
      );
    }

    if (structured.kind === "blockquote") {
      return (
        <blockquote
          className="border-l-2 border-[#5b3f63]/50 pl-4 font-[family-name:var(--reader-font-family)] italic text-[var(--reader-body-color)]"
          style={{
            fontSize: "var(--reader-body-size)",
            lineHeight: "var(--reader-body-line-height)",
          }}
        >
          <HighlightedSegmentText
            text={structured.text}
            isActive={isActive}
            currentTime={currentTime}
            duration={duration}
          />
        </blockquote>
      );
    }

    const isDialogue = /^[“"']/.test(sliceText.trim());
    return (
      <p
        className={cn(
          "font-[family-name:var(--reader-font-family)] font-normal text-[var(--reader-body-color)] [overflow-wrap:anywhere]",
          isDialogue && "pl-0.5"
        )}
        style={{
          fontSize: "var(--reader-body-size)",
          lineHeight: "var(--reader-body-line-height)",
        }}
      >
        <HighlightedSegmentText
          text={sliceText}
          fullText={segment.text}
          sliceStartOffset={item.sliceStartOffset}
          isContinuation={item.isContinuation}
          isActive={isActive}
          currentTime={currentTime}
          duration={duration}
          activeSentenceOverride={isActive ? selectedSentenceIndex : null}
        />
      </p>
    );
  };

  const renderPageContent = (
    page: ReaderPageData,
    side: "left" | "right" | "single",
    contentRef: React.RefObject<HTMLDivElement | null>
  ) => {
    const isVeryFirstPage = page.pageIndex === 0;

    return (
      <div
        className={cn(
          "relative flex h-full min-h-0 flex-col justify-between overflow-hidden bg-[var(--reader-page-color)] px-4 py-3.5 text-[var(--reader-body-color)] transition-colors duration-200 sm:px-9 sm:py-6 lg:px-11 lg:py-7",
          side === "left" &&
            "rounded-l-[10px] border-r border-[var(--reader-page-border)] shadow-[inset_-18px_0_28px_-18px_rgba(45,25,38,0.16)]",
          side === "right" &&
            "rounded-r-[10px] shadow-[inset_18px_0_28px_-18px_rgba(45,25,38,0.16)]",
          side === "single" && "rounded-[10px]"
        )}
      >
        <div
          ref={contentRef}
          data-testid={`reader-page-content-${side}`}
          className="min-h-0 flex-1 space-y-3.5 overflow-hidden"
        >
          {isVeryFirstPage && (
            <header className="mb-4 border-b border-[var(--reader-page-border)] pb-4 text-center">
              <div className="flex items-center justify-center gap-3 font-[family-name:var(--reader-ui-font)] text-[11px] font-medium uppercase tracking-[0.22em] text-[var(--reader-muted-color)]">
                <span className="h-px w-8 bg-[var(--reader-page-border)]" />
                <span>{page.sectionTitle}</span>
                <span className="h-px w-8 bg-[var(--reader-page-border)]" />
              </div>
              <h1
                className="mt-2 font-[family-name:var(--reader-heading-font)] font-semibold leading-[1.15] tracking-[-0.015em] text-[var(--reader-heading-color)]"
                style={{ fontSize: "var(--reader-title-size)" }}
              >
                {title}
              </h1>
              {author && (
                <p className="mt-1 font-[family-name:var(--reader-heading-font)] text-sm italic text-[var(--reader-muted-color)]">
                  by {author}
                </p>
              )}
              <div className="mt-2.5 flex items-center justify-center gap-2 text-[#5b3f63]/65">
                <span className="h-px w-10 bg-[var(--reader-page-border)]" />
                <Sparkles className="h-3 w-3" />
                <span className="h-px w-10 bg-[var(--reader-page-border)]" />
              </div>
            </header>
          )}

          {page.items.map((item, itemIdx) => {
            const { segment, globalIndex, isContinuation } = item;
            const isActive = globalIndex === currentSegmentIndex;
            const isHeading = segment.type === "heading";
            const prevSeg = globalIndex > 0 ? segments[globalIndex - 1] : null;
            const isNewSection = Boolean(
              !isContinuation && prevSeg && segment.sectionIndex !== prevSeg.sectionIndex
            );

            return (
              <div key={`${segment.id}-${itemIdx}`} className="space-y-3">
                {isNewSection && !isHeading && (
                  <div className="pb-1 pt-2 text-center">
                    <div className="flex items-center justify-center gap-3 font-[family-name:var(--reader-ui-font)] text-[11px] font-medium uppercase tracking-[0.2em] text-[var(--reader-muted-color)]">
                      <span className="h-px w-8 bg-[var(--reader-page-border)]" />
                      <span>{segment.sectionTitle}</span>
                      <span className="h-px w-8 bg-[var(--reader-page-border)]" />
                    </div>
                  </div>
                )}

                <button
                  ref={isActive && page.pageIndex === effectivePageIndex ? activeRef : undefined}
                  type="button"
                  onClick={(e) => {
                    if (manualPageIndex !== null) {
                      setManualPageIndex(null);
                    }
                    const targetEl = e.target instanceof HTMLElement ? e.target : null;
                    const sentenceEl = targetEl?.closest("[data-sentence-index]");
                    if (sentenceEl) {
                      const sentIdx = Number(sentenceEl.getAttribute("data-sentence-index"));
                      if (Number.isInteger(sentIdx) && sentIdx >= 0) {
                        const sentences = splitIntoSentences(segment.text);
                        const ratio = computeSentenceStartRatio(sentences, sentIdx);
                        onSelectSegment(globalIndex, sentIdx, ratio);
                        return;
                      }
                    }
                    onSelectSegment(globalIndex);
                  }}
                  aria-current={isActive ? "true" : undefined}
                  className="block w-full rounded-md text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5b3f63]"
                >
                  {renderSegmentBody(item, isActive)}
                </button>
              </div>
            );
          })}
        </div>

        {/* Dedicated Reserved Footer Area */}
        <footer
          data-testid={`reader-page-footer-${side}`}
          className="mt-3 flex shrink-0 items-center justify-between border-t border-[var(--reader-page-border)]/50 pt-2.5 font-[family-name:var(--reader-ui-font)] text-[12.5px] tabular-nums text-[var(--reader-muted-color)]"
        >
          {side === "left" ? (
            <>
              <button
                type="button"
                disabled={!canGoPrevSpread}
                onClick={() => jumpToPageIndex(Math.max(0, (spreadIndex - 1) * 2))}
                aria-label="Previous page"
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[12px] font-medium text-[var(--reader-muted-color)] transition-colors hover:bg-black/[0.05] disabled:pointer-events-none disabled:opacity-30"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>{page.displayPageNumber}</span>
              </button>
              <span className="text-[12px] text-[var(--reader-muted-color)]">
                {page.sectionTitle}
              </span>
            </>
          ) : side === "right" ? (
            <>
              <span className="text-[12px] text-[var(--reader-muted-color)]">
                {author || title}
              </span>
              <button
                type="button"
                disabled={!canGoNextSpread}
                onClick={() => jumpToPageIndex((spreadIndex + 1) * 2)}
                aria-label="Next page"
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[12px] font-medium text-[var(--reader-muted-color)] transition-colors hover:bg-black/[0.05] disabled:pointer-events-none disabled:opacity-30"
              >
                <span>{page.displayPageNumber}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={!canGoPrevMobile}
                onClick={() => jumpToPageIndex(Math.max(0, effectivePageIndex - 1))}
                aria-label="Previous page"
                className="inline-flex min-h-[36px] items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[var(--reader-muted-color)] hover:bg-black/[0.05] disabled:opacity-30"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Prev</span>
              </button>
              {onToggleMobileChrome ? (
                <button
                  type="button"
                  onClick={onToggleMobileChrome}
                  aria-label={mobileChromeHidden ? "Show reader controls" : "Hide reader controls"}
                  title={mobileChromeHidden ? "Tap to show controls" : "Tap for distraction-free reading"}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-[var(--reader-muted-color)] transition-colors hover:bg-black/[0.05]"
                >
                  <span>Page {page.displayPageNumber}</span>
                  <span className="text-[10px] opacity-65">
                    · {mobileChromeHidden ? "Show" : "Focus"}
                  </span>
                </button>
              ) : (
                <span>Page {page.displayPageNumber}</span>
              )}
              <button
                type="button"
                disabled={!canGoNextMobile}
                onClick={() =>
                  jumpToPageIndex(Math.min(pages.length - 1, effectivePageIndex + 1))
                }
                aria-label="Next page"
                className="inline-flex min-h-[36px] items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[var(--reader-muted-color)] hover:bg-black/[0.05] disabled:opacity-30"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </footer>
      </div>
    );
  };

  return (
    <article
      ref={articleRef}
      aria-label={`${title} open book reader`}
      style={resolvedTypography.cssVariables as CSSProperties}
      className={cn(
        "mx-auto flex h-full min-h-0 w-full flex-col bg-[#2a1f28] ring-1 ring-white/10 selection:bg-[var(--reamora-reader-selection-bg,rgba(203,183,212,0.65))] selection:text-[var(--reamora-reader-highlight-fg,#211620)]",
        fullScreen
          ? "flex-1 rounded-[12px] p-1.5 shadow-[0_20px_50px_-14px_rgba(10,4,16,0.75)]"
          : "max-w-[1160px] rounded-[14px] p-1 shadow-[0_26px_64px_-16px_rgba(10,4,16,0.75)] sm:rounded-[18px] sm:p-3"
      )}
    >
      {/* Subtle stacked paper-edge border */}
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col bg-[var(--reader-edge-color)] shadow-inner",
          fullScreen ? "rounded-[9px] p-[2px]" : "rounded-[12px] p-[3px]"
        )}
      >
        {/* Desktop Two-Page Spread */}
        <div className="relative hidden min-h-0 flex-1 lg:grid lg:grid-cols-2">
          {leftPage ? (
            renderPageContent(leftPage, "left", leftContentRef)
          ) : (
            <div className="rounded-l-[10px] bg-[var(--reader-page-color)]" />
          )}
          {rightPage ? (
            renderPageContent(rightPage, "right", rightContentRef)
          ) : (
            <div className="flex h-full min-h-0 items-center justify-center rounded-r-[10px] bg-[var(--reader-page-color)] font-[family-name:var(--reader-ui-font)] text-xs italic text-[var(--reader-muted-color)] shadow-[inset_18px_0_28px_-18px_rgba(45,25,38,0.16)]">
              End of book
            </div>
          )}
          {/* Refined central spine crease */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 w-6 -translate-x-1/2 bg-gradient-to-r from-transparent via-[#cbb7a8]/45 to-transparent"
          />
        </div>

        {/* Mobile / Tablet Single-Page Layout */}
        <div className="flex min-h-0 flex-1 flex-col lg:hidden">
          {mobilePage && renderPageContent(mobilePage, "single", mobileContentRef)}
        </div>
      </div>
    </article>
  );
}
