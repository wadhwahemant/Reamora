import type { BookNarrationSegment } from "@/lib/book-parser";

export type SkipSectionCategory =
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

export interface ContentFilterPreferences {
  behavior: ContentFilterBehavior;
  categories: Record<Exclude<SkipSectionCategory, "main">, boolean>;
}

export const DEFAULT_CONTENT_FILTER_PREFERENCES: ContentFilterPreferences = {
  behavior: "skip_narration",
  categories: {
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
  positionRatio: number
): { category: SkipSectionCategory; confidence: "high" | "medium" } {
  const normalizedTitle = title.trim().toLowerCase();
  const combined = `${normalizedTitle}\n${bodyText.toLowerCase()}`;

  // Never classify explicit chapters or educational sections as supplementary/skippable
  if (CHAPTER_HEADING_RE.test(normalizedTitle) || hasEducationalContent(title, bodyText)) {
    return { category: "main", confidence: "high" };
  }

  const isFront = positionRatio <= 0.3;
  const isBack = positionRatio >= 0.65;

  // Copyright & publisher details (semantic + structural ISBN/© cues)
  if (
    /\b(copyright|publisher|imprint|all rights reserved|isbn|library of congress|printed in)\b/i.test(
      normalizedTitle
    ) ||
    (isFront &&
      /©|\ball rights reserved\b|\bisbn[\s:-]*[\d-]{10,}\b/i.test(bodyText) &&
      bodyText.length < 1800)
  ) {
    return { category: "copyright_publisher", confidence: "high" };
  }

  // Table of Contents (heading or dot-leader/page-number list structure in front matter)
  if (
    /\b(table of contents|contents)\b/i.test(normalizedTitle) ||
    (isFront &&
      (bodyText.match(/\.{3,}\s*\d+/g)?.length ?? 0) >= 2)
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

  // Preface & Foreword
  if (/\b(preface|foreword|author'?s note)\b/i.test(normalizedTitle)) {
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
  table_of_contents: "Skip Table of Contents",
  preface_foreword: "Skip Preface",
  copyright_publisher: "Skip Copyright Info",
  dedication: "Skip Dedication",
  acknowledgements: "Skip Acknowledgements",
  author_bio: "Skip Author Biography",
  index_bibliography: "Skip Index",
  references: "Skip References",
  appendices: "Skip Appendix",
  intro_summary: "Skip Intro",
};

export interface ActiveSkippableSection {
  category: Exclude<SkipSectionCategory, "main">;
  label: string;
  nextMainIndex: number;
}

/**
 * Returns a contextual Netflix-style skip target when `currentIndex` is inside a
 * recognized non-story section and a subsequent `"main"` story segment exists.
 */
export function getActiveSkippableSection(
  segments: BookNarrationSegment[],
  currentIndex: number
): ActiveSkippableSection | null {
  const current = segments[currentIndex];
  if (!current) return null;

  const { categoryBySegmentIndex } = classifyBookSegments(segments);
  const currentCategory = categoryBySegmentIndex[currentIndex];
  if (!currentCategory || currentCategory === "main") {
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

export function classifyBookSegments(segments: BookNarrationSegment[]): {
  sections: SectionClassification[];
  categoryBySegmentIndex: SkipSectionCategory[];
} {
  if (segments.length === 0) {
    return { sections: [], categoryBySegmentIndex: [] };
  }

  const grouped = new Map<
    number,
    {
      sectionIndex: number;
      sectionTitle: string;
      firstSegmentIndex: number;
      texts: string[];
      segmentIndices: number[];
    }
  >();

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const existing = grouped.get(seg.sectionIndex);
    if (!existing) {
      grouped.set(seg.sectionIndex, {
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

  for (const group of grouped.values()) {
    const positionRatio = group.firstSegmentIndex / Math.max(1, segments.length - 1);
    const bodyText = group.texts.join("\n");
    const { category, confidence } = classifySingleSection(
      group.sectionTitle,
      bodyText,
      positionRatio
    );

    sections.push({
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
