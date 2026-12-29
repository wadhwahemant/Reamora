import { stripNonNarrativePlaceholders } from "@/features/player/utils/narration-cleanup";

export interface BookNarrationSegment {
  id: string;
  index: number;
  chapterId?: string;
  sectionIndex: number;
  sectionTitle: string;
  pageNumber: number | null;
  type: "heading" | "paragraph";
  text: string;
}

const MAX_TTS_SEGMENT_CHARS = 2200;

export function sanitizeExtractedMarkdown(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/!?\[[^\]]*\]\s*\(\s*data:image\/[\s\S]*?\)/gi, "\n")
    .replace(/!?\[Image\]\s*\([^)]*\)/gi, "\n")
    .replace(/!\[[^\]]*\]\((?:https?:\/\/|data:)[^)]*\)/gi, "\n")
    .replace(/<img[^>]*>/gi, "\n")
    .replace(/data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=\s]+/gi, "\n")
    .replace(/\b[A-Za-z0-9+/]{80,}={0,2}\b/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function cleanBlockText(rawBlock: string): string {
  let text = rawBlock.trim();
  if (!text) return "";

  if (text.includes("<table") || text.includes("<tr") || text.includes("<td")) {
    text = text
      .replace(/<\/?(?:table|thead|tbody|tr)[^>]*>/gi, "\n")
      .replace(/<\/?(?:th|td)[^>]*>/gi, ", ")
      .replace(/<[^>]+>/g, "")
      .replace(/,\s*\n/g, ". ");
  }

  text = stripNonNarrativePlaceholders(text)
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*[•●◦▪▫◆▸►*-]\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/(\*\*|__|\*|_|`|~)/g, "")
    .replace(/^[-*_=.·•\s]{3,}$/gm, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n+/g, " ")
    .trim();

  if (!/[\p{L}\p{N}]/u.test(text)) {
    return "";
  }

  return text;
}

function splitLongParagraph(paragraph: string): string[] {
  if (paragraph.length <= MAX_TTS_SEGMENT_CHARS) {
    return [paragraph];
  }

  const sentences = paragraph.match(/[^.!?।]+[.!?।]+(?:\s+|$)|[^.!?।]+$/g) ?? [paragraph];
  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;

    if (!current) {
      if (trimmed.length <= MAX_TTS_SEGMENT_CHARS) {
        current = trimmed;
      } else {
        let remaining = trimmed;
        while (remaining.length > MAX_TTS_SEGMENT_CHARS) {
          let splitAt = remaining.lastIndexOf(" ", MAX_TTS_SEGMENT_CHARS);
          if (splitAt <= 0) splitAt = MAX_TTS_SEGMENT_CHARS;
          chunks.push(remaining.slice(0, splitAt).trim());
          remaining = remaining.slice(splitAt).trim();
        }
        if (remaining) current = remaining;
      }
    } else if (current.length + 1 + trimmed.length <= MAX_TTS_SEGMENT_CHARS) {
      current = `${current} ${trimmed}`;
    } else {
      chunks.push(current);
      current = trimmed;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}

export function parseMarkdownToBookSegments(
  markdown: string,
  fallbackTitle = "Document"
): BookNarrationSegment[] {
  const sanitized = sanitizeExtractedMarkdown(markdown);
  if (!sanitized) return [];

  const rawBlocks = sanitized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const segments: BookNarrationSegment[] = [];
  let currentSectionTitle = fallbackTitle;
  let sectionIndex = 0;
  let currentPage: number | null = 1;

  for (const block of rawBlocks) {
    const pageMarker = block.match(/^(?:<!--\s*page\s+(\d+)\s*-->|Page\s+(\d+))$/i);
    if (pageMarker) {
      const parsedPage = Number(pageMarker[1] || pageMarker[2]);
      if (Number.isFinite(parsedPage) && parsedPage > 0) {
        currentPage = parsedPage;
      }
      continue;
    }

    const headingMatch = block.match(/^#{1,6}\s+(.+)$/);
    if (headingMatch) {
      const headingText = cleanBlockText(headingMatch[1]);
      if (headingText) {
        sectionIndex += 1;
        currentSectionTitle = headingText;
        segments.push({
          id: `seg-${segments.length}`,
          index: segments.length,
          sectionIndex,
          sectionTitle: currentSectionTitle,
          pageNumber: currentPage,
          type: "heading",
          text: headingText,
        });
      }
      continue;
    }

    const cleanText = cleanBlockText(block);
    if (!cleanText) continue;

    const chunks = splitLongParagraph(cleanText);
    for (const chunk of chunks) {
      segments.push({
        id: `seg-${segments.length}`,
        index: segments.length,
        sectionIndex,
        sectionTitle: currentSectionTitle,
        pageNumber: currentPage,
        type: "paragraph",
        text: chunk,
      });
    }
  }

  return segments;
}
