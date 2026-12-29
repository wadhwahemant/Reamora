const GENERIC_PLACEHOLDER_DESC_RE =
  /^(?:blank|empty|none|n\/a|na|untitled|placeholder|image|illustration|figure|diagram|photo|photograph|cover|frontispiece|decorative|ornament|missing|unavailable)(?:\s+\d+)?$/i;

const BRACKETED_MEDIA_PLACEHOLDER_RE =
  /\[\s*(?:illustration|image|figure|fig\.?|diagram|photograph|photo|plate|map|chart|blank\s+image|empty\s+image|no\s+image|cover|frontispiece|img|pic)(?:\s+\d+[a-z]?)?(?:\s*[:\-–—]\s*([^\]\n]*))?\s*\]/gi;

function isMeaningfulMediaCaption(caption?: string): string | null {
  if (!caption) return null;
  const trimmed = caption.trim();
  if (!trimmed || GENERIC_PLACEHOLDER_DESC_RE.test(trimmed)) return null;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 3 && trimmed.length >= 18) {
    return trimmed;
  }
  return null;
}

export function stripNonNarrativePlaceholders(rawText: string): string {
  return rawText
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<img[^>]*>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:nbsp|amp|lt|gt|quot|apos);|&#\d+;/gi, " ")
    .replace(BRACKETED_MEDIA_PLACEHOLDER_RE, (_match, caption: string | undefined) => {
      const meaningful = isMeaningfulMediaCaption(caption);
      return meaningful ? ` ${meaningful} ` : " ";
    })
    .replace(/<\s*(?:illustration|image|figure|diagram|photo|img)\s*>/gi, " ")
    .replace(/【\s*(?:illustration|image|figure|diagram|photo)\s*】/gi, " ")
    .replace(/\[\s*(?:p|pg|page)\.?\s*\d+\s*\]/gi, " ")
    .replace(/^\s*(?:page\s+\d+(?:\s+of\s+\d+)?|[-–—•·\s]*\d{1,4}[-–—•·\s]*)\s*$/gim, " ");
}

/**
 * Prepares displayed book text for natural spoken narration without mutating
 * the original displayed punctuation in the reader.
 *
 * - Strips image/illustration placeholders, HTML/EPUB remnants, page markers, markdown symbols, citation brackets
 * - Normalizes malformed spacing around punctuation
 * - Replaces table pipes / dividers with natural pauses so TTS never pronounces symbols
 */
export function prepareTextForNarration(rawText: string): string {
  let text = stripNonNarrativePlaceholders(rawText).trim();
  if (!text) return "";

  text = text
    // Remove markdown table separator rows
    .replace(/^[\s|:-]+$/gm, " ")
    // Turn pipe-table cell boundaries into natural spoken pauses
    .replace(/\s*\|\s*/g, ", ")
    // Strip markdown heading hashes, blockquotes, bullets, bold/italic/code markers
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*[•●◦▪▫◆▸►*-]\s+/gm, "")
    .replace(/(\*\*|__|\*|_|`|~)/g, "")
    // Strip numeric citation brackets like [12] or [1, 2]
    .replace(/\[\s*\d{1,3}(?:\s*,\s*\d{1,3})*\s*\]/g, "")
    // Strip repeated decorative punctuation (..., ---, ===)
    .replace(/[-_=]{3,}/g, " ")
    .replace(/\.{4,}/g, "...")
    // Collapse repeated exclamation/question marks
    .replace(/!{2,}/g, "!")
    .replace(/\?{2,}/g, "?")
    // Fix space before punctuation introduced by PDF extraction
    .replace(/\s+([,.;:!?])/g, "$1")
    // Ensure a space after punctuation before letters
    .replace(/([,;!?])([A-Za-z0-9])/g, "$1 $2")
    // Clean up leading/trailing stray commas from flattened tables
    .replace(/^,\s*/gm, "")
    .replace(/,\s*,+/g, ",")
    .replace(/\s+/g, " ")
    .trim();

  if (!/[\p{L}\p{N}]/u.test(text)) {
    return "";
  }

  return text;
}

export function hasSpeakableNarrationText(rawText: string): boolean {
  return prepareTextForNarration(rawText).length > 0;
}
