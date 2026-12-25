import type { BookNarrationSegment } from "./book-parser";

export interface CompanionContextExcerpt {
  index: number;
  sectionTitle: string;
  pageNumber: number | null;
  text: string;
}

export interface BuildCompanionContextParams {
  segments: BookNarrationSegment[];
  currentSegmentIndex: number;
  furthestSegmentIndex: number;
  spoilerProtectionEnabled: boolean;
  question: string;
}

const MAX_CONTEXT_CHARS = 12000;

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "that",
  "this",
  "with",
  "was",
  "are",
  "but",
  "not",
  "you",
  "from",
  "have",
  "has",
  "had",
  "what",
  "why",
  "how",
  "who",
  "when",
  "where",
  "did",
  "does",
  "about",
  "into",
  "their",
  "they",
  "them",
  "she",
  "her",
  "his",
  "him",
  "its",
  "can",
  "could",
  "would",
  "should",
]);

function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
}

/**
 * Retrieves relevant book segments while strictly enforcing spoiler boundaries.
 * When spoilerProtectionEnabled is true, segments beyond max(current, furthest)
 * are excluded before any scoring or context assembly occurs.
 */
export function buildCompanionContext({
  segments,
  currentSegmentIndex,
  furthestSegmentIndex,
  spoilerProtectionEnabled,
  question,
}: BuildCompanionContextParams): {
  excerpts: CompanionContextExcerpt[];
  allowedMaxIndex: number;
  hasRestrictedFutureContent: boolean;
} {
  if (segments.length === 0) {
    return { excerpts: [], allowedMaxIndex: -1, hasRestrictedFutureContent: false };
  }

  const clampedCurrent = Math.min(Math.max(0, currentSegmentIndex), segments.length - 1);
  const clampedFurthest = Math.min(
    Math.max(clampedCurrent, furthestSegmentIndex),
    segments.length - 1
  );

  const allowedMaxIndex = spoilerProtectionEnabled ? clampedFurthest : segments.length - 1;
  const eligibleSegments = segments.slice(0, allowedMaxIndex + 1);
  const hasRestrictedFutureContent =
    spoilerProtectionEnabled && allowedMaxIndex < segments.length - 1;

  const selectedIndices = new Set<number>();

  // 1. Always include current segment and immediate neighbours within eligible range
  for (let i = Math.max(0, clampedCurrent - 1); i <= Math.min(allowedMaxIndex, clampedCurrent + 1); i++) {
    selectedIndices.add(i);
  }

  // 2. Score remaining eligible segments by keyword overlap with the user's question
  const keywords = extractKeywords(question);
  if (keywords.length > 0) {
    const scored = eligibleSegments
      .filter((seg) => !selectedIndices.has(seg.index))
      .map((seg) => {
        const lower = seg.text.toLowerCase();
        const sectionLower = seg.sectionTitle.toLowerCase();
        let score = 0;
        for (const kw of keywords) {
          if (lower.includes(kw)) score += 2;
          if (sectionLower.includes(kw)) score += 1;
        }
        return { index: seg.index, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.index - b.index);

    for (const item of scored) {
      selectedIndices.add(item.index);
      if (selectedIndices.size >= 10) break;
    }
  } else {
    // Broad question (e.g. summary): include earlier segments in order
    for (let i = 0; i <= allowedMaxIndex && selectedIndices.size < 8; i++) {
      selectedIndices.add(i);
    }
  }

  // 3. Assemble excerpts in chronological reading order within MAX_CONTEXT_CHARS
  const ordered = Array.from(selectedIndices)
    .sort((a, b) => a - b)
    .map((idx) => eligibleSegments[idx])
    .filter(Boolean);

  const excerpts: CompanionContextExcerpt[] = [];
  let totalChars = 0;

  for (const seg of ordered) {
    if (totalChars + seg.text.length > MAX_CONTEXT_CHARS && excerpts.length > 0) {
      break;
    }
    excerpts.push({
      index: seg.index,
      sectionTitle: seg.sectionTitle,
      pageNumber: seg.pageNumber,
      text: seg.text,
    });
    totalChars += seg.text.length;
  }

  return { excerpts, allowedMaxIndex, hasRestrictedFutureContent };
}
