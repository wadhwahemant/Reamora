import type { BookNarrationSegment } from "./book-parser";
import { cosineSimilarity, getBookVectors } from "./vector-store";
import { embedQuery } from "@/services/embeddings.service";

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

export interface BuildSemanticCompanionContextParams extends BuildCompanionContextParams {
  bookId: string;
  topK?: number;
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

function assembleExcerpts(
  eligibleSegments: BookNarrationSegment[],
  selectedIndices: Set<number>
): CompanionContextExcerpt[] {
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

  return excerpts;
}

/**
 * Keyword-based fallback retrieval with strict spoiler boundary enforcement.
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
  retrievalMode: "semantic" | "keyword";
} {
  if (segments.length === 0) {
    return {
      excerpts: [],
      allowedMaxIndex: -1,
      hasRestrictedFutureContent: false,
      retrievalMode: "keyword",
    };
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

  for (
    let i = Math.max(0, clampedCurrent - 1);
    i <= Math.min(allowedMaxIndex, clampedCurrent + 1);
    i++
  ) {
    selectedIndices.add(i);
  }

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
    for (let i = 0; i <= allowedMaxIndex && selectedIndices.size < 8; i++) {
      selectedIndices.add(i);
    }
  }

  return {
    excerpts: assembleExcerpts(eligibleSegments, selectedIndices),
    allowedMaxIndex,
    hasRestrictedFutureContent,
    retrievalMode: "keyword",
  };
}

/**
 * Semantic RAG retrieval using stored Sarvam `embeddinggemma-2` vectors in IndexedDB.
 * Enforces `furthestSegmentIndex` spoiler boundary BEFORE similarity ranking,
 * and falls back gracefully to keyword retrieval if vectors are unavailable.
 */
export async function buildSemanticCompanionContext({
  bookId,
  segments,
  currentSegmentIndex,
  furthestSegmentIndex,
  spoilerProtectionEnabled,
  question,
  topK = 6,
}: BuildSemanticCompanionContextParams): Promise<{
  excerpts: CompanionContextExcerpt[];
  allowedMaxIndex: number;
  hasRestrictedFutureContent: boolean;
  retrievalMode: "semantic" | "keyword";
}> {
  if (segments.length === 0) {
    return {
      excerpts: [],
      allowedMaxIndex: -1,
      hasRestrictedFutureContent: false,
      retrievalMode: "keyword",
    };
  }

  const clampedCurrent = Math.min(Math.max(0, currentSegmentIndex), segments.length - 1);
  const clampedFurthest = Math.min(
    Math.max(clampedCurrent, furthestSegmentIndex),
    segments.length - 1
  );

  // Enforce spoiler boundary BEFORE any vector lookup or similarity ranking
  const allowedMaxIndex = spoilerProtectionEnabled ? clampedFurthest : segments.length - 1;
  const eligibleSegments = segments.slice(0, allowedMaxIndex + 1);
  const hasRestrictedFutureContent =
    spoilerProtectionEnabled && allowedMaxIndex < segments.length - 1;

  try {
    const storedVectors = await getBookVectors(bookId);
    const eligibleVectors = storedVectors.filter((v) => v.segmentIndex <= allowedMaxIndex);

    if (eligibleVectors.length === 0) {
      return buildCompanionContext({
        segments,
        currentSegmentIndex,
        furthestSegmentIndex,
        spoilerProtectionEnabled,
        question,
      });
    }

    const queryVector = await embedQuery(question);

    const ranked = eligibleVectors
      .map((vec) => ({
        index: vec.segmentIndex,
        score: cosineSimilarity(queryVector, vec.embedding),
      }))
      .sort((a, b) => b.score - a.score);

    const selectedIndices = new Set<number>();

    // Include current reading position & immediate neighbours within allowedMaxIndex
    for (
      let i = Math.max(0, clampedCurrent - 1);
      i <= Math.min(allowedMaxIndex, clampedCurrent + 1);
      i++
    ) {
      selectedIndices.add(i);
    }

    // Add top-K semantically similar passages (plus +1 neighbour when helpful)
    for (const item of ranked.slice(0, topK)) {
      if (item.index <= allowedMaxIndex) {
        selectedIndices.add(item.index);
        if (item.index + 1 <= allowedMaxIndex && selectedIndices.size < topK + 4) {
          selectedIndices.add(item.index + 1);
        }
      }
    }

    return {
      excerpts: assembleExcerpts(eligibleSegments, selectedIndices),
      allowedMaxIndex,
      hasRestrictedFutureContent,
      retrievalMode: "semantic",
    };
  } catch {
    return buildCompanionContext({
      segments,
      currentSegmentIndex,
      furthestSegmentIndex,
      spoilerProtectionEnabled,
      question,
    });
  }
}
