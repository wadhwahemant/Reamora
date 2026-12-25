export interface ParsedSegmentCandidate {
  segmentIndex: number;
  chapterNumber: number;
  chapterTitle: string;
  pageNumber: number;
  type: 'heading' | 'paragraph';
  text: string;
}

const MAX_TTS_SEGMENT_CHARS = 2200;

/**
 * Strips embedded base64 images, markdown image/link syntax, decorative dividers,
 * HTML tags, and non-spoken markdown markers from Document AI markdown output.
 */
export function sanitizeExtractedMarkdown(raw: string): string {
  return (
    raw
      .replace(/\r\n/g, '\n')
      // Strip multiline or inline data-URI images and markdown image blocks
      .replace(/!?\[[^\]]*\]\s*\(\s*data:image\/[\s\S]*?\)/gi, '\n')
      .replace(/!?\[Image\]\s*\([^)]*\)/gi, '\n')
      .replace(/!\[[^\]]*\]\((?:https?:\/\/|data:)[^)]*\)/gi, '\n')
      .replace(/<img[^>]*>/gi, '\n')
      .replace(/data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=\s]+/gi, '\n')
      // Strip huge unbroken base64 strings that lack word boundaries
      .replace(/\b[A-Za-z0-9+/]{80,}={0,2}\b/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
}

/**
 * Cleans an individual block for clean reader typography and natural spoken narration,
 * removing markdown noise (`##`, `**`, backticks, bullet dots, bare URLs) and
 * skipping punctuation-only or non-verbal artifacts.
 */
export function cleanBlockText(rawBlock: string): string {
  let text = rawBlock.trim();
  if (!text) return '';

  // Remove HTML table tags cleanly
  if (text.includes('<table') || text.includes('<tr') || text.includes('<td')) {
    text = text
      .replace(/<\/?(?:table|thead|tbody|tr)[^>]*>/gi, '\n')
      .replace(/<\/?(?:th|td)[^>]*>/gi, ', ')
      .replace(/<[^>]+>/g, '')
      .replace(/,\s*\n/g, '. ');
  }

  text = text
    // Strip inline heading hashes anywhere inside blocks
    .replace(/^#{1,6}\s+/gm, '')
    // Strip blockquote markers and decorative bullet symbols
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[•●◦▪▫◆▸►*-]\s+/gm, '')
    // Convert markdown links [label](url) -> label and strip bare URLs
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/gi, '')
    // Strip bold/italic/code markers and stray markdown symbols
    .replace(/(\*\*|__|\*|_|`|~)/g, '')
    // Strip standalone horizontal rules or repeating punctuation lines
    .replace(/^[-*_=.·•\s]{3,}$/gm, '')
    // Collapse excess whitespace while preserving readable sentence breaks
    .replace(/[ \t]+/g, ' ')
    .replace(/\n+/g, ' ')
    .trim();

  // Require at least some spoken alphabetic or numeric characters
  if (!/[\p{L}\p{N}]/u.test(text)) {
    return '';
  }

  return text;
}

function splitLongParagraph(paragraph: string): string[] {
  if (paragraph.length <= MAX_TTS_SEGMENT_CHARS) {
    return [paragraph];
  }

  const sentences = paragraph.match(/[^.!?।]+[.!?।]+(?:\s+|$)|[^.!?।]+$/g) ?? [paragraph];
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;

    if (!current) {
      if (trimmed.length <= MAX_TTS_SEGMENT_CHARS) {
        current = trimmed;
      } else {
        let remaining = trimmed;
        while (remaining.length > MAX_TTS_SEGMENT_CHARS) {
          let splitAt = remaining.lastIndexOf(' ', MAX_TTS_SEGMENT_CHARS);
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
  fallbackTitle = 'Document',
): ParsedSegmentCandidate[] {
  const sanitized = sanitizeExtractedMarkdown(markdown);
  if (!sanitized) return [];

  const rawBlocks = sanitized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const segments: ParsedSegmentCandidate[] = [];
  let currentSectionTitle = fallbackTitle;
  let chapterNumber = 1;
  let currentPage = 1;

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
    if (headingMatch?.[1]) {
      const headingText = cleanBlockText(headingMatch[1]);
      if (headingText) {
        if (segments.length > 0) {
          chapterNumber += 1;
        }
        currentSectionTitle = headingText.slice(0, 500);
        segments.push({
          segmentIndex: segments.length,
          chapterNumber,
          chapterTitle: currentSectionTitle,
          pageNumber: currentPage,
          type: 'heading',
          text: headingText,
        });
      }
      continue;
    }

    const cleanText = cleanBlockText(block);
    if (!cleanText) continue;

    for (const chunk of splitLongParagraph(cleanText)) {
      segments.push({
        segmentIndex: segments.length,
        chapterNumber,
        chapterTitle: currentSectionTitle,
        pageNumber: currentPage,
        type: 'paragraph',
        text: chunk,
      });
    }
  }

  return segments;
}
