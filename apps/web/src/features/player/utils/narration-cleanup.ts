/**
 * Prepares displayed book text for natural spoken narration without mutating
 * the original displayed punctuation in the reader.
 *
 * - Strips extraction artifacts (page markers, markdown symbols, citation brackets)
 * - Normalizes malformed spacing around punctuation
 * - Replaces table pipes / dividers with natural pauses so TTS never pronounces symbols
 */
export function prepareTextForNarration(rawText: string): string {
  let text = rawText.trim();
  if (!text) return "";

  text = text
    // Remove HTML comments / page markers
    .replace(/<!--[\s\S]*?-->/g, " ")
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
    .replace(/\[\s*\d+(?:\s*,\s*\d+)*\s*\]/g, "")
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

  return text;
}
