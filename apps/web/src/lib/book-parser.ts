export interface BookNarrationSegment {
  id: string;
  index: number;
  sectionIndex: number;
  sectionTitle: string;
  pageNumber: number | null;
  type: "heading" | "paragraph";
  text: string;
}

const MAX_TTS_SEGMENT_CHARS = 2200; // Safely below Sarvam Bulbul's 2,500-char REST limit

/**
 * Splits a long paragraph into sentence-aligned chunks <= MAX_TTS_SEGMENT_CHARS
 * without discarding or rewriting any original text.
 */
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
        // Hard-split extremely long unbroken text at word boundary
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

/**
 * Converts Sarvam Document AI Markdown output into ordered, TTS-ready segments
 * preserving headings, paragraphs, reading order, and original wording.
 */
export function parseMarkdownToBookSegments(
  markdown: string,
  fallbackTitle = "Document"
): BookNarrationSegment[] {
  const normalized = markdown.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const rawBlocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const segments: BookNarrationSegment[] = [];
  let currentSectionTitle = fallbackTitle;
  let sectionIndex = 0;
  let currentPage: number | null = 1;

  for (const block of rawBlocks) {
    // Detect optional page marker comments or labels if present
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
      const headingText = headingMatch[1].trim();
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

    // Strip HTML table tags to readable text if Sarvam emitted <table> for complex tables
    const cleanText = block.includes("<table")
      ? block
          .replace(/<\/?(?:table|thead|tbody|tr)[^>]*>/gi, "\n")
          .replace(/<\/?(?:th|td)[^>]*>/gi, " ")
          .replace(/<[^>]+>/g, "")
          .replace(/[ \t]+/g, " ")
          .trim()
      : block;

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
