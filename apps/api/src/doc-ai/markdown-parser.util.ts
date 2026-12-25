export interface ParsedSegmentCandidate {
  segmentIndex: number;
  chapterNumber: number;
  chapterTitle: string;
  pageNumber: number;
  type: 'heading' | 'paragraph';
  text: string;
}

const MAX_TTS_SEGMENT_CHARS = 2200;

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
  const normalized = markdown.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const rawBlocks = normalized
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
      const headingText = headingMatch[1].trim();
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

    const cleanText = block.includes('<table')
      ? block
          .replace(/<\/?(?:table|thead|tbody|tr)[^>]*>/gi, '\n')
          .replace(/<\/?(?:th|td)[^>]*>/gi, ' ')
          .replace(/<[^>]+>/g, '')
          .replace(/[ \t]+/g, ' ')
          .trim()
      : block;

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
