function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ["Untitled Book"];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.length > maxChars ? `${word.slice(0, maxChars - 1)}…` : word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

export function buildFallbackBookCoverDataUrl(
  title: string,
  author?: string | null,
  formatLabel = "BOOK"
): string {
  const titleLines = wrapLines(title || "Untitled Book", 17, 4);
  const authorLines = author?.trim() ? wrapLines(author.trim(), 24, 2) : [];
  const startY = 215 - (titleLines.length - 1) * 16;

  const tspans = titleLines
    .map((line, i) => `<tspan x="200" dy="${i === 0 ? 0 : 38}">${escapeXml(line)}</tspan>`)
    .join("");

  const authorMarkup =
    authorLines.length > 0
      ? `<text x="200" y="${startY + titleLines.length * 38 + 34}" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="16" font-weight="500" fill="#5b3f63">${authorLines
          .map((l, i) => `<tspan x="200" dy="${i === 0 ? 0 : 22}">${escapeXml(l)}</tspan>`)
          .join("")}</text>`
      : "";

  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">',
    '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">',
    '<stop offset="0%" stop-color="#f7efe6"/><stop offset="55%" stop-color="#efe3d7"/><stop offset="100%" stop-color="#e5d7df"/>',
    "</linearGradient></defs>",
    '<rect width="400" height="600" fill="url(#bg)"/>',
    '<rect x="20" y="20" width="360" height="560" rx="6" fill="none" stroke="#725779" stroke-opacity="0.28" stroke-width="1.5"/>',
    `<text x="200" y="${startY}" text-anchor="middle" font-family="Georgia, serif" font-size="30" font-weight="600" fill="#231921">${tspans}</text>`,
    authorMarkup,
    '<line x1="140" y1="474" x2="260" y2="474" stroke="#725779" stroke-opacity="0.32" stroke-width="1"/>',
    `<text x="200" y="510" text-anchor="middle" font-family="Inter, sans-serif" font-size="11" font-weight="600" letter-spacing="1.4" fill="#5b3f63">${escapeXml(formatLabel)}</text>`,
    '<text x="200" y="550" text-anchor="middle" font-family="Georgia, serif" font-size="11" letter-spacing="2.2" fill="#77706f">REAMORA</text>',
    "</svg>",
  ]
    .filter(Boolean)
    .join("");

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
