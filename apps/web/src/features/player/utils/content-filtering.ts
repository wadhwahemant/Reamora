import type { BookNarrationSegment } from "@/lib/book-parser";

export type SkipSectionCategory =
  | "title_page"
  | "author_bio"
  | "copyright_publisher"
  | "dedication"
  | "table_of_contents"
  | "acknowledgements"
  | "preface_foreword"
  | "index_bibliography"
  | "references"
  | "appendices"
  | "intro_summary"
  | "main";

export type ContentFilterBehavior = "skip_narration" | "hide_from_navigation";
export type SkipFrontMatterMode = "manual" | "auto";

export interface ContentFilterPreferences {
  behavior: ContentFilterBehavior;
  skipFrontMatterMode?: SkipFrontMatterMode;
  categories: Record<Exclude<SkipSectionCategory, "main">, boolean>;
}

export const DEFAULT_CONTENT_FILTER_PREFERENCES: ContentFilterPreferences = {
  behavior: "skip_narration",
  skipFrontMatterMode: "manual",
  categories: {
    title_page: true,
    author_bio: true,
    copyright_publisher: true,
    dedication: true,
    table_of_contents: true,
    acknowledgements: true,
    preface_foreword: false,
    index_bibliography: true,
    references: false,
    appendices: false,
    intro_summary: false,
  },
};

export const CONTENT_FILTER_CATEGORY_META: Array<{
  id: Exclude<SkipSectionCategory, "main">;
  label: string;
  description: string;
  group: "front_matter" | "supplementary";
}> = [
  {
    id: "title_page",
    label: "Skip title page",
    description: "Book title pages, cover metadata, and archive headers.",
    group: "front_matter",
  },
  {
    id: "author_bio",
    label: "Skip author biography",
    description: "Author bios, credentials, and 'About the Author' pages.",
    group: "front_matter",
  },
  {
    id: "copyright_publisher",
    label: "Skip copyright & publisher info",
    description: "ISBNs, legal notices, printing history, and publisher imprints.",
    group: "front_matter",
  },
  {
    id: "dedication",
    label: "Skip dedication pages",
    description: "Personal dedications and epigraphs before Chapter 1.",
    group: "front_matter",
  },
  {
    id: "table_of_contents",
    label: "Skip table of contents",
    description: "Printed chapter listings and page-number indexes.",
    group: "front_matter",
  },
  {
    id: "preface_foreword",
    label: "Skip preface & foreword",
    description: "Introductory notes by the author or guest editors.",
    group: "front_matter",
  },
  {
    id: "acknowledgements",
    label: "Skip acknowledgements",
    description: "Thank-you notes to editors, reviewers, and contributors.",
    group: "supplementary",
  },
  {
    id: "intro_summary",
    label: "Skip introductory summaries",
    description: "Standalone front-matter overviews (never skips chapter summaries).",
    group: "front_matter",
  },
  {
    id: "appendices",
    label: "Skip appendices",
    description: "Optional back-matter appendices (educational examples are preserved).",
    group: "supplementary",
  },
  {
    id: "references",
    label: "Skip references",
    description: "Citation lists and endnotes.",
    group: "supplementary",
  },
  {
    id: "index_bibliography",
    label: "Skip index & bibliography",
    description: "Alphabetical term indexes and full-book bibliographies.",
    group: "supplementary",
  },
];

export interface SectionClassification {
  chapterId?: string;
  sectionIndex: number;
  sectionTitle: string;
  category: SkipSectionCategory;
  segmentCount: number;
  firstSegmentIndex: number;
  confidence: "high" | "medium";
}

const EDUCATIONAL_PROTECTION_RE =
  /\b(definition|theorem|proof|lemma|corollary|worked example|example\s+\d+|exercise|practice problem|case study|learning objective|key takeaway|chapter summary|chapter conclusion|formula|equation|figure\s+\d+|diagram)\b/i;

const CHAPTER_HEADING_RE = /^(chapter|part|unit|module|lesson|section)\s+(\d+|[ivxlcdm]+)\b/i;
const NARRATIVE_OPENING_RE = /^(letter|letters|prologue|epilogue|act|scene|book|canto)\s*(\d+|[ivxlcdm]+)?\b/i;

function isInlineTableOfContentsText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const tocLikeLineCount = lines.filter((l) =>
    /^(chapter|letter|part|book|preface|introduction|prologue|epilogue|section)\b/i.test(l)
  ).length;
  const avgLineLen =
    lines.length > 0 ? lines.reduce((sum, l) => sum + l.length, 0) / lines.length : 0;

  if ((trimmed.match(/\.{3,}\s*\d+/g)?.length ?? 0) >= 2) {
    return true;
  }
  if (tocLikeLineCount >= 3 && avgLineLen <= 55) {
    return true;
  }
  if (/^(table of contents|contents)\b/i.test(trimmed) && lines.length >= 2 && avgLineLen <= 65) {
    return true;
  }

  // Inline single-paragraph TOCs such as "I Introduction II The Machine III The Time Traveller Returns IV ..."
  const seqRomanTokens = ["I", "II", "III", "IV", "V", "VI"];
  let lastPos = -1;
  let seqCount = 0;
  for (const roman of seqRomanTokens) {
    const re = new RegExp(`(?:^|\\s)${roman}(?:\\.|\\s)`, "g");
    re.lastIndex = Math.max(0, lastPos);
    const match = re.exec(trimmed);
    if (!match) break;
    lastPos = match.index + match[0].length;
    seqCount += 1;
  }
  if (seqCount >= 4) {
    // Reject prose containing multiple full sentences
    const sentenceEndCount = (trimmed.match(/[.!?]["”’)]?\s+[A-Z]/g) ?? []).length;
    if (sentenceEndCount <= 1 && trimmed.length < 1800) {
      return true;
    }
  }

  return false;
}

function isImagePlaceholderText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 220) return false;
  return /^\[(?:illustration|image|plate|figure|frontispiece)\b[^\]]*\]$/i.test(trimmed);
}

function hasEducationalContent(title: string, bodyText: string): boolean {
  const combined = `${title}\n${bodyText}`;
  if (EDUCATIONAL_PROTECTION_RE.test(combined)) return true;
  if (/[=∑∫√±×÷≤≥]/.test(bodyText)) return true;
  if (bodyText.includes("|") && /---/.test(bodyText)) return true;
  return false;
}

function classifySingleSection(
  title: string,
  bodyText: string,
  positionRatio: number,
  isFirstSection = false
): { category: SkipSectionCategory; confidence: "high" | "medium" } {
  const normalizedTitle = title.trim().toLowerCase();
  const combined = `${normalizedTitle}\n${bodyText.toLowerCase()}`;

  // Never classify explicit chapters, narrative letters/prologues, or educational sections as skippable
  if (
    CHAPTER_HEADING_RE.test(normalizedTitle) ||
    NARRATIVE_OPENING_RE.test(normalizedTitle) ||
    hasEducationalContent(title, bodyText)
  ) {
    return { category: "main", confidence: "high" };
  }

  const isFront = positionRatio <= 0.3;
  const isBack = positionRatio >= 0.65;

  // Title page / archive front header
  const lines = bodyText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (
    /\b(title\s*page|cover\s*page|half\s*title|frontispiece)\b/i.test(normalizedTitle) ||
    (isFront &&
      /\b(project gutenberg ebook|produced by|updated editions will replace|release date:|most recently updated:)\b/i.test(
        bodyText
      ) &&
      bodyText.length < 2400) ||
    (isFirstSection &&
      bodyText.length < 360 &&
      lines.length <= 6 &&
      lines.every((l) => l.length < 140) &&
      /\b(by\s+[a-z]|edition|published|illustrations?|translated)\b/i.test(bodyText))
  ) {
    return { category: "title_page", confidence: "high" };
  }

  // Copyright & publisher details (semantic + structural ISBN/© cues)
  if (
    /\b(copyright|publisher|imprint|all rights reserved|isbn|library of congress|printed in|transcriber'?s note)\b/i.test(
      normalizedTitle
    ) ||
    (isFront &&
      /©|\ball rights reserved\b|\bisbn[\s:-]*[\d-]{10,}\b/i.test(bodyText) &&
      bodyText.length < 1800)
  ) {
    return { category: "copyright_publisher", confidence: "high" };
  }

  // Table of Contents (heading, dot-leader, inline Roman-numeral, or chapter index list)
  if (
    /\b(table of contents|contents)\b/i.test(normalizedTitle) ||
    (isFront && isInlineTableOfContentsText(bodyText))
  ) {
    return { category: "table_of_contents", confidence: "high" };
  }

  // Dedication
  if (
    /\b(dedication|dedicated to)\b/i.test(normalizedTitle) ||
    (isFront &&
      /^(dedicated to|for my|to my)\b/i.test(bodyText.trim()) &&
      bodyText.length < 400)
  ) {
    return { category: "dedication", confidence: "high" };
  }

  // Author biography
  if (
    /\b(about the author|author biography|author bio|biography)\b/i.test(normalizedTitle) ||
    ((isFront || isBack) &&
      /\b(is the author of|holds a phd|teaches at|lives in)\b/i.test(combined) &&
      bodyText.length < 2200)
  ) {
    return { category: "author_bio", confidence: "high" };
  }

  // Acknowledgements
  if (/\b(acknowledgements?|acknowledgments?)\b/i.test(normalizedTitle)) {
    return { category: "acknowledgements", confidence: "high" };
  }

  // Preface, Foreword & Front-Matter Introduction
  if (
    /\b(preface|foreword|author'?s note|editor'?s note)\b/i.test(normalizedTitle) ||
    (isFront && /\bintroduction\b/i.test(normalizedTitle))
  ) {
    return { category: "preface_foreword", confidence: "high" };
  }

  // Index & Bibliography (back matter)
  if (
    /\b(index|bibliography|works cited|glossary)\b/i.test(normalizedTitle) ||
    (isBack &&
      /\b(bibliography|alphabetical index)\b/i.test(combined))
  ) {
    return { category: "index_bibliography", confidence: "high" };
  }

  // References (back matter)
  if (
    /\b(references|notes and references|citations)\b/i.test(normalizedTitle) &&
    isBack
  ) {
    return { category: "references", confidence: "medium" };
  }

  // Appendices
  if (/\bappendix\b/i.test(normalizedTitle)) {
    return { category: "appendices", confidence: "medium" };
  }

  // Introductory summary (only in front matter, never chapter summaries)
  if (
    isFront &&
    /\b(executive summary|book summary|introductory summary|overview)\b/i.test(
      normalizedTitle
    )
  ) {
    return { category: "intro_summary", confidence: "medium" };
  }

  return { category: "main", confidence: "high" };
}

const SKIP_BUTTON_LABELS: Record<Exclude<SkipSectionCategory, "main">, string> = {
  title_page: "Skip to story",
  table_of_contents: "Skip to story",
  preface_foreword: "Skip to story",
  copyright_publisher: "Skip to story",
  dedication: "Skip to story",
  acknowledgements: "Skip to story",
  author_bio: "Skip to story",
  index_bibliography: "Skip to story",
  references: "Skip to story",
  appendices: "Skip to story",
  intro_summary: "Skip to story",
};

export interface ActiveSkippableSection {
  category: Exclude<SkipSectionCategory, "main">;
  label: string;
  nextMainIndex: number;
}

/**
 * Returns a contextual "Skip to story" target when `currentIndex` is inside a
 * confidently recognized front-matter / non-story section and a subsequent `"main"`
 * narrative segment exists.
 */
export function getActiveSkippableSection(
  segments: BookNarrationSegment[],
  currentIndex: number
): ActiveSkippableSection | null {
  const current = segments[currentIndex];
  if (!current) return null;

  const { sections, categoryBySegmentIndex } = classifyBookSegments(segments);
  const currentCategory = categoryBySegmentIndex[currentIndex];
  if (!currentCategory || currentCategory === "main") {
    return null;
  }

  const currentKey = current.chapterId ? `id:${current.chapterId}` : `sec:${current.sectionIndex}`;
  const currentSection = sections.find(
    (s) => (s.chapterId ? `id:${s.chapterId}` : `sec:${s.sectionIndex}`) === currentKey
  );
  if (currentSection && currentSection.confidence !== "high") {
    return null;
  }

  for (let i = currentIndex + 1; i < segments.length; i += 1) {
    if (categoryBySegmentIndex[i] === "main") {
      return {
        category: currentCategory,
        label: SKIP_BUTTON_LABELS[currentCategory],
        nextMainIndex: i,
      };
    }
  }

  return null;
}

export function findStoryStartIndex(segments: BookNarrationSegment[]): number {
  if (segments.length === 0) return 0;
  const { sections, categoryBySegmentIndex } = classifyBookSegments(segments);
  if (categoryBySegmentIndex[0] === "main") return 0;
  const firstSection = sections[0];
  if (firstSection && firstSection.confidence !== "high") return 0;
  const idx = categoryBySegmentIndex.findIndex((cat) => cat === "main");
  return idx >= 0 ? idx : 0;
}

/**
 * Locates the first eligible body segment on the second page of actual story content
 * (excluding front matter such as title pages, copyright, biographies, indexes, and TOC).
 */
export function findSecondStoryPageSegmentIndex(
  segments: BookNarrationSegment[]
): number | null {
  if (segments.length < 2) return null;
  const storyStart = findStoryStartIndex(segments);
  const { categoryBySegmentIndex } = classifyBookSegments(segments);
  const firstStoryPage = segments[storyStart]?.pageNumber;

  let cumulativeChars = 0;
  for (let i = storyStart; i < segments.length; i += 1) {
    const seg = segments[i];
    if (categoryBySegmentIndex[i] !== "main") continue;
    const isBody = seg.type !== "heading" && seg.text.trim().length > 0;
    const onLaterPage =
      typeof firstStoryPage === "number" &&
      typeof seg.pageNumber === "number" &&
      seg.pageNumber > firstStoryPage;

    if (onLaterPage && isBody) {
      return i;
    }
    if (i > storyStart && isBody && cumulativeChars >= 1200) {
      return i;
    }
    cumulativeChars += seg.text.length;
  }

  // Fallback: if the story is very short, return the first body segment after storyStart
  for (let i = storyStart + 1; i < segments.length; i += 1) {
    if (categoryBySegmentIndex[i] === "main" && segments[i].type !== "heading") {
      return i;
    }
  }
  return null;
}

export function classifyBookSegments(segments: BookNarrationSegment[]): {
  sections: SectionClassification[];
  categoryBySegmentIndex: SkipSectionCategory[];
} {
  if (segments.length === 0) {
    return { sections: [], categoryBySegmentIndex: [] };
  }

  const grouped = new Map<
    string,
    {
      chapterId?: string;
      sectionIndex: number;
      sectionTitle: string;
      firstSegmentIndex: number;
      texts: string[];
      segmentIndices: number[];
    }
  >();

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const key = seg.chapterId ? `id:${seg.chapterId}` : `sec:${seg.sectionIndex}`;
    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, {
        chapterId: seg.chapterId,
        sectionIndex: seg.sectionIndex,
        sectionTitle: seg.sectionTitle || `Section ${seg.sectionIndex}`,
        firstSegmentIndex: i,
        texts: [seg.text],
        segmentIndices: [i],
      });
    } else {
      existing.texts.push(seg.text);
      existing.segmentIndices.push(i);
    }
  }

  const sections: SectionClassification[] = [];
  const categoryBySegmentIndex: SkipSectionCategory[] = new Array(segments.length).fill("main");

  let sectionOrder = 0;
  for (const group of grouped.values()) {
    const positionRatio = group.firstSegmentIndex / Math.max(1, segments.length - 1);
    const bodyText = group.texts.join("\n");
    const { category, confidence } = classifySingleSection(
      group.sectionTitle,
      bodyText,
      positionRatio,
      sectionOrder === 0
    );
    sectionOrder += 1;

    sections.push({
      chapterId: group.chapterId,
      sectionIndex: group.sectionIndex,
      sectionTitle: group.sectionTitle,
      category,
      segmentCount: group.segmentIndices.length,
      firstSegmentIndex: group.firstSegmentIndex,
      confidence,
    });

    for (const idx of group.segmentIndices) {
      categoryBySegmentIndex[idx] = category;
    }
  }

  // Segment-level detection for mixed sections (e.g. a front-matter TOC or image placeholder
  // bundled inside a section titled "Epilogue" or "Chapter 1" alongside real narrative)
  for (let i = 0; i < segments.length; i += 1) {
    if (categoryBySegmentIndex[i] !== "main") continue;
    const segRatio = i / Math.max(1, segments.length - 1);
    if (segRatio <= 0.35 && isInlineTableOfContentsText(segments[i].text)) {
      categoryBySegmentIndex[i] = "table_of_contents";
    } else if (isImagePlaceholderText(segments[i].text)) {
      categoryBySegmentIndex[i] = "title_page";
    }
  }

  return { sections, categoryBySegmentIndex };
}

export function buildSkippedSegmentSet(
  categoryBySegmentIndex: SkipSectionCategory[],
  prefs: ContentFilterPreferences
): Set<number> {
  const skipped = new Set<number>();
  for (let i = 0; i < categoryBySegmentIndex.length; i++) {
    const cat = categoryBySegmentIndex[i];
    if (cat !== "main" && prefs.categories[cat]) {
      skipped.add(i);
    }
  }
  return skipped;
}

export function findNextEligibleSegmentIndex(
  startIndex: number,
  totalSegments: number,
  skippedIndices?: Set<number>
): number | null {
  for (let i = Math.max(0, startIndex); i < totalSegments; i++) {
    if (!skippedIndices?.has(i)) return i;
  }
  return null;
}

export function findPreviousEligibleSegmentIndex(
  startIndex: number,
  skippedIndices?: Set<number>
): number | null {
  for (let i = startIndex; i >= 0; i--) {
    if (!skippedIndices?.has(i)) return i;
  }
  return null;
}
