import path from 'node:path';
import { BadRequestException } from '@nestjs/common';
import {
  parseMarkdownToBookSegments,
  sanitizeExtractedMarkdown,
} from './markdown-parser.util.js';
import { extractZipEntries, type ZipEntry } from './zip.util.js';

export type ParsedBookSegment = ReturnType<typeof parseMarkdownToBookSegments>[number];

export interface ExtractedCoverImage {
  buffer: Buffer;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/svg+xml';
  extension: 'jpg' | 'png' | 'webp' | 'svg';
  source: 'embedded' | 'generated';
}

export interface InspectedBookMetadata {
  format: 'PDF' | 'EPUB' | 'TXT';
  title: string | null;
  author: string | null;
  language: string | null;
  publisher: string | null;
  description: string | null;
  pageCount: number | null;
  cover: ExtractedCoverImage | null;
  hasExtractableText: boolean;
}

export interface ExtractedBookDocument {
  title: string;
  author: string | null;
  language: string | null;
  publisher?: string | null;
  description?: string | null;
  markdown: string;
  pageCount: number;
  sectionCount: number;
  segments: ParsedBookSegment[];
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractXmlTagText(xml: string, tagPattern: string): string | null {
  const regex = new RegExp(`<${tagPattern}[^>]*>([\\s\\S]*?)<\\/${tagPattern}>`, 'i');
  const match = xml.match(regex);
  if (!match?.[1]) return null;
  const cleaned = stripTags(match[1]);
  return cleaned || null;
}

function extractAllXmlTagText(xml: string, tagPattern: string): string[] {
  const regex = new RegExp(`<${tagPattern}[^>]*>([\\s\\S]*?)<\\/${tagPattern}>`, 'gi');
  const results: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    if (match[1]) {
      const cleaned = stripTags(match[1]);
      if (cleaned) results.push(cleaned);
    }
  }
  return results;
}

/**
 * Normalizes an author string from document metadata without inventing names:
 * - Strips parenthetical life dates like "(1797-1851)" or "[Author]"
 * - Converts single "Last, First" forms (e.g. "Shelley, Mary") to "First Last"
 */
export function normalizeAuthorDisplayName(raw: string): string {
  let cleaned = raw
    .replace(/\(\s*\d{4}\s*[-–—]\s*(?:\d{4}|present)?\s*\)/gi, '')
    .replace(/\[\s*(?:author|aut|by)\s*\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Convert "Last, First" -> "First Last" when it is a single comma pair and not a suffix like ", Jr."
  const commaParts = cleaned.split(',').map((p) => p.trim()).filter(Boolean);
  if (
    commaParts.length === 2 &&
    !/^(?:jr\.?|sr\.?|ii|iii|iv|phd|md|esq\.?)$/i.test(commaParts[1]) &&
    commaParts[1].split(/\s+/).length <= 3
  ) {
    cleaned = `${commaParts[1]} ${commaParts[0]}`.replace(/\s+/g, ' ').trim();
  }

  return cleaned;
}

function extractEpubPrimaryAuthors(opfXml: string): string | null {
  const creatorRegex = /<(?:dc:)?creator\b([^>]*)>([\s\S]*?)<\/(?:dc:)?creator>/gi;
  const primary: string[] = [];
  const secondary: string[] = [];
  const nonAuthorRoles = new Set(['ill', 'trl', 'edt', 'ctb', 'pbl', 'art', 'bkd', 'nrt']);

  let match: RegExpExecArray | null;
  while ((match = creatorRegex.exec(opfXml)) !== null) {
    const attrs = match[1] ?? '';
    const text = stripTags(match[2] ?? '');
    if (!text) continue;

    const normalized = normalizeAuthorDisplayName(text);
    if (!normalized) continue;

    const roleMatch = attrs.match(/\b(?:opf:)?role\s*=\s*["']([^"']+)["']/i);
    const idMatch = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
    let role = roleMatch?.[1]?.trim().toLowerCase() ?? '';

    if (!role && idMatch?.[1]) {
      const refinesRegex = new RegExp(
        `<meta\\b[^>]*refines\\s*=\\s*["']#${idMatch[1]}["'][^>]*property\\s*=\\s*["']role["'][^>]*>([^<]+)<\\/meta>`,
        'i',
      );
      const refMatch = opfXml.match(refinesRegex);
      if (refMatch?.[1]) {
        role = refMatch[1].trim().toLowerCase();
      }
    }

    if (role && nonAuthorRoles.has(role)) {
      secondary.push(normalized);
    } else {
      primary.push(normalized);
    }
  }

  const chosen = primary.length > 0 ? primary : secondary;
  if (chosen.length === 0) {
    const fallback = extractAllXmlTagText(opfXml, '(?:dc:)?creator').map(normalizeAuthorDisplayName).filter(Boolean);
    return fallback.length > 0 ? fallback.join(', ').slice(0, 255) : null;
  }
  return Array.from(new Set(chosen)).join(', ').slice(0, 255);
}

function detectImageType(
  buf: Buffer,
  hintHref?: string,
  hintMime?: string,
): { mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; extension: 'jpg' | 'png' | 'webp' } | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { mimeType: 'image/png', extension: 'png' };
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }
  const lower = (hintMime || hintHref || '').toLowerCase();
  if (lower.includes('jpeg') || lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }
  if (lower.includes('png') || lower.endsWith('.png')) {
    return { mimeType: 'image/png', extension: 'png' };
  }
  if (lower.includes('webp') || lower.endsWith('.webp')) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }
  return null;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapCoverLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Untitled Book'];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.length > maxCharsPerLine ? `${word.slice(0, maxCharsPerLine - 1)}…` : word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    const last = lines[maxLines - 1];
    if (!last.endsWith('…')) {
      lines[maxLines - 1] = `${last.slice(0, Math.max(1, maxCharsPerLine - 1))}…`;
    }
  }
  return lines;
}

/**
 * Generates an editorial 2:3 Reamora fallback cover SVG using the book's title,
 * optional author, and format badge.
 */
export function generateFallbackCoverSvg(params: {
  title: string;
  author?: string | null;
  format: 'PDF' | 'EPUB' | 'TXT';
}): ExtractedCoverImage {
  const safeTitle = params.title.trim() || 'Untitled Book';
  const safeAuthor = params.author?.trim() || null;
  const titleLines = wrapCoverLines(safeTitle, 17, 4);
  const authorLines = safeAuthor ? wrapCoverLines(safeAuthor, 24, 2) : [];

  const titleStartY = 215 - (titleLines.length - 1) * 16;
  const titleTspans = titleLines
    .map(
      (line, idx) =>
        `<tspan x="200" dy="${idx === 0 ? 0 : 38}">${escapeXml(line)}</tspan>`,
    )
    .join('');

  const authorMarkup =
    authorLines.length > 0
      ? `<text x="200" y="${titleStartY + titleLines.length * 38 + 34}" text-anchor="middle" font-family="Inter, system-ui, -apple-system, sans-serif" font-size="16" font-weight="500" fill="#5b3f63">${authorLines
          .map(
            (line, idx) =>
              `<tspan x="200" dy="${idx === 0 ? 0 : 22}">${escapeXml(line)}</tspan>`,
          )
          .join('')}</text>`
      : '';

  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">',
    '  <defs>',
    '    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">',
    '      <stop offset="0%" stop-color="#f7efe6"/>',
    '      <stop offset="55%" stop-color="#efe3d7"/>',
    '      <stop offset="100%" stop-color="#e5d7df"/>',
    '    </linearGradient>',
    '  </defs>',
    '  <rect width="400" height="600" fill="url(#bg)"/>',
    '  <rect x="20" y="20" width="360" height="560" rx="6" fill="none" stroke="#725779" stroke-opacity="0.28" stroke-width="1.5"/>',
    '  <rect x="28" y="28" width="344" height="544" rx="4" fill="none" stroke="#725779" stroke-opacity="0.14" stroke-width="1"/>',
    '  <path d="M160 88 C178 72, 222 72, 240 88" fill="none" stroke="#725779" stroke-opacity="0.45" stroke-width="1.5"/>',
    '  <circle cx="200" cy="76" r="3" fill="#725779" fill-opacity="0.55"/>',
    `  <text x="200" y="${titleStartY}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="30" font-weight="600" fill="#231921">${titleTspans}</text>`,
    authorMarkup ? `  ${authorMarkup}` : '',
    '  <line x1="140" y1="474" x2="260" y2="474" stroke="#725779" stroke-opacity="0.32" stroke-width="1"/>',
    '  <rect x="166" y="494" width="68" height="24" rx="12" fill="#725779" fill-opacity="0.12" stroke="#725779" stroke-opacity="0.3"/>',
    `  <text x="200" y="510" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="11" font-weight="600" letter-spacing="1.4" fill="#5b3f63">${params.format}</text>`,
    '  <text x="200" y="550" text-anchor="middle" font-family="Georgia, serif" font-size="11" letter-spacing="2.2" fill="#77706f">REAMORA</text>',
    '</svg>',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    buffer: Buffer.from(svg, 'utf8'),
    mimeType: 'image/svg+xml',
    extension: 'svg',
    source: 'generated',
  };
}

function decodePdfStringLiteral(raw: string): string {
  // Handle UTF-16BE BOM (\xFE\xFF)
  const unescaped: number[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === 'n') {
        unescaped.push(10);
        i += 1;
      } else if (next === 'r') {
        unescaped.push(13);
        i += 1;
      } else if (next === 't') {
        unescaped.push(9);
        i += 1;
      } else if (next === '\\' || next === '(' || next === ')') {
        unescaped.push(next.charCodeAt(0));
        i += 1;
      } else if (/[0-7]/.test(next)) {
        const oct = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)?.[0] ?? next;
        unescaped.push(Number.parseInt(oct, 8));
        i += oct.length;
      } else {
        unescaped.push(next.charCodeAt(0));
        i += 1;
      }
    } else {
      unescaped.push(ch.charCodeAt(0) & 0xff);
    }
  }
  const buf = Buffer.from(unescaped);
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < buf.length; i += 2) {
      out += String.fromCharCode((buf[i] << 8) | buf[i + 1]);
    }
    return out.replace(/\0/g, '').trim();
  }
  return buf.toString('utf8').replace(/\0/g, '').trim();
}

function decodePdfHexString(hex: string): string {
  const clean = hex.replace(/\s+/g, '');
  if (clean.length < 2) return '';
  const buf = Buffer.from(clean.length % 2 === 0 ? clean : `${clean}0`, 'hex');
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < buf.length; i += 2) {
      out += String.fromCharCode((buf[i] << 8) | buf[i + 1]);
    }
    return out.replace(/\0/g, '').trim();
  }
  return buf.toString('utf8').replace(/\0/g, '').trim();
}

function extractPdfInfoField(latinText: string, fieldName: string): string | null {
  const literalRegex = new RegExp(`/${fieldName}\\s*\\(((?:\\\\.|[^\\\\)])*)\\)`, 'i');
  const literalMatch = latinText.match(literalRegex);
  if (literalMatch?.[1]) {
    const val = decodePdfStringLiteral(literalMatch[1]);
    if (val) return val;
  }

  const hexRegex = new RegExp(`/${fieldName}\\s*<([0-9a-fA-F\\s]+)>`, 'i');
  const hexMatch = latinText.match(hexRegex);
  if (hexMatch?.[1]) {
    const val = decodePdfHexString(hexMatch[1]);
    if (val) return val;
  }

  return null;
}

function extractEmbeddedPdfCover(buffer: Buffer): ExtractedCoverImage | null {
  // Look for an embedded JPEG stream (/DCTDecode) near the start of the PDF (>= 2 KiB)
  const searchSlice = buffer.subarray(0, Math.min(buffer.length, 4 * 1024 * 1024));
  const jpegStart = searchSlice.indexOf(Buffer.from([0xff, 0xd8, 0xff]));
  if (jpegStart < 0) return null;
  const jpegEnd = searchSlice.indexOf(Buffer.from([0xff, 0xd9]), jpegStart + 3);
  if (jpegEnd <= jpegStart) return null;
  const candidate = searchSlice.subarray(jpegStart, jpegEnd + 2);
  if (candidate.length < 2048 || candidate.length > 5 * 1024 * 1024) {
    return null;
  }
  return {
    buffer: Buffer.from(candidate),
    mimeType: 'image/jpeg',
    extension: 'jpg',
    source: 'embedded',
  };
}

export function inspectPdfMetadataAndCover(buffer: Buffer): InspectedBookMetadata {
  if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new BadRequestException({
      code: 'INVALID_PDF',
      message: 'Uploaded file does not have a valid PDF signature.',
    });
  }

  const latinText = buffer.toString('latin1');
  if (/\/Encrypt\b/.test(latinText)) {
    throw new BadRequestException({
      code: 'ENCRYPTED_PDF',
      message:
        'This PDF is password-protected or encrypted. Please remove the password before uploading.',
    });
  }

  let title = extractPdfInfoField(latinText, 'Title');
  let author = extractPdfInfoField(latinText, 'Author');
  let description = extractPdfInfoField(latinText, 'Subject');
  let language: string | null = null;

  // Fallback to XMP metadata block if present
  const xmpMatch = latinText.match(/<x:xmpmeta[\s\S]*?<\/x:xmpmeta>/i);
  if (xmpMatch?.[0]) {
    const xmp = xmpMatch[0];
    if (!title) title = extractXmlTagText(xmp, 'dc:title');
    if (!author) author = extractXmlTagText(xmp, 'dc:creator');
    if (!description) description = extractXmlTagText(xmp, 'dc:description');
    language = extractXmlTagText(xmp, 'dc:language');
  }

  // Filter out generic PDF producer titles
  if (title && /^(untitled|document\d*|microsoft word|adobe)$/i.test(title.trim())) {
    title = null;
  }

  const countMatches = Array.from(latinText.matchAll(/\/Type\s*\/Pages[\s\S]{0,120}?\/Count\s+(\d+)/g));
  let pageCount: number | null = null;
  for (const m of countMatches) {
    const n = Number.parseInt(m[1], 10);
    if (Number.isFinite(n) && n > 0) {
      pageCount = Math.max(pageCount ?? 0, n);
    }
  }
  if (!pageCount) {
    const singlePages = latinText.match(/\/Type\s*\/Page\b(?!s)/g);
    if (singlePages && singlePages.length > 0) {
      pageCount = singlePages.length;
    }
  }

  const hasExtractableText =
    /\/Font\b/.test(latinText) || /\bBT\b[\s\S]{0,400}?\bTj\b/i.test(latinText) || /\/FlateDecode\b/.test(latinText);

  const cover = extractEmbeddedPdfCover(buffer);

  return {
    format: 'PDF',
    title: title ? title.slice(0, 500) : null,
    author: author ? author.slice(0, 255) : null,
    language: language ? language.slice(0, 32) : null,
    publisher: null,
    description: description ? description.slice(0, 5000) : null,
    pageCount,
    cover,
    hasExtractableText,
  };
}

export function decodeTextBuffer(buffer: Buffer): string {
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return buffer.subarray(2).toString('utf16le').replace(/^\uFEFF/, '');
  }
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    const swapped = Buffer.alloc(buffer.length - 2);
    for (let i = 2; i + 1 < buffer.length; i += 2) {
      swapped[i - 2] = buffer[i + 1];
      swapped[i - 1] = buffer[i];
    }
    return swapped.toString('utf16le').replace(/^\uFEFF/, '');
  }
  if (buffer.includes(0x00)) {
    throw new BadRequestException({
      code: 'INVALID_TXT',
      message: 'Uploaded TXT file appears to contain binary data.',
    });
  }
  return buffer.toString('utf8').replace(/^\uFEFF/, '');
}

export function inspectTxtMetadata(buffer: Buffer): InspectedBookMetadata {
  const raw = decodeTextBuffer(buffer).replace(/\r\n/g, '\n');
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new BadRequestException({
      code: 'EMPTY_TXT_CONTENT',
      message: 'The uploaded TXT file contains no readable text.',
    });
  }

  const headLines = trimmed.split('\n').slice(0, 30);
  let title: string | null = null;
  let author: string | null = null;
  let language: string | null = null;

  for (const line of headLines) {
    const clean = line.trim();
    if (!clean) continue;
    if (!title) {
      const titleMatch = clean.match(/^(?:Title|Book\s*Title)\s*:\s*(.+)$/i);
      if (titleMatch?.[1]) {
        title = titleMatch[1].trim().slice(0, 500);
        continue;
      }
      const mdTitle = clean.match(/^#\s+(.+)$/);
      if (mdTitle?.[1]) {
        title = mdTitle[1].trim().slice(0, 500);
        continue;
      }
    }
    if (!author) {
      const authorMatch = clean.match(/^(?:Author|Written\s+by)\s*:\s*(.+)$/i);
      if (authorMatch?.[1]) {
        author = authorMatch[1].trim().slice(0, 255);
        continue;
      }
      const byMatch = clean.match(/^by\s+([A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+){0,4})$/);
      if (byMatch?.[1] && title) {
        author = byMatch[1].trim().slice(0, 255);
        continue;
      }
    }
    if (!language) {
      const langMatch = clean.match(/^Language\s*:\s*(.+)$/i);
      if (langMatch?.[1]) {
        language = langMatch[1].trim().slice(0, 32);
      }
    }
  }

  return {
    format: 'TXT',
    title,
    author,
    language,
    publisher: null,
    description: null,
    pageCount: Math.max(1, Math.ceil(trimmed.length / 2200)),
    cover: null,
    hasExtractableText: true,
  };
}

export function inspectEpubMetadataAndCover(buffer: Buffer): InspectedBookMetadata {
  let entries: ZipEntry[];
  try {
    entries = extractZipEntries(buffer);
  } catch {
    throw new BadRequestException({
      code: 'INVALID_EPUB',
      message: 'Uploaded EPUB file is not a valid ZIP/EPUB archive.',
    });
  }

  const byPath = new Map<string, ZipEntry>();
  for (const entry of entries) {
    byPath.set(entry.fileName.replace(/\\/g, '/').replace(/^\/+/, ''), entry);
  }

  let opfPath: string | null = null;
  const containerEntry = byPath.get('META-INF/container.xml');
  if (containerEntry) {
    const containerXml = containerEntry.content.toString('utf8');
    const rootfileMatch = containerXml.match(/full-path\s*=\s*["']([^"']+\.opf)["']/i);
    if (rootfileMatch?.[1]) {
      opfPath = rootfileMatch[1].replace(/^\/+/, '');
    }
  }
  if (!opfPath) {
    const fallbackOpf = entries.find((e) => e.fileName.toLowerCase().endsWith('.opf'));
    opfPath = fallbackOpf ? fallbackOpf.fileName.replace(/\\/g, '/').replace(/^\/+/, '') : null;
  }

  let title: string | null = null;
  let author: string | null = null;
  let language: string | null = null;
  let publisher: string | null = null;
  let description: string | null = null;
  let cover: ExtractedCoverImage | null = null;
  let spineCount = 0;

  if (opfPath && byPath.has(opfPath)) {
    const opfXml = byPath.get(opfPath)!.content.toString('utf8');
    const opfDir = path.posix.dirname(opfPath);
    const resolvedDir = opfDir === '.' ? '' : opfDir;

    title = extractXmlTagText(opfXml, '(?:dc:)?title');
    author = extractEpubPrimaryAuthors(opfXml);
    language = extractXmlTagText(opfXml, '(?:dc:)?language');
    publisher = extractXmlTagText(opfXml, '(?:dc:)?publisher');
    description = extractXmlTagText(opfXml, '(?:dc:)?description');

    interface ManifestItem {
      id: string;
      href: string;
      mediaType: string;
      properties: string;
    }
    const manifestItems: ManifestItem[] = [];
    const manifestById = new Map<string, ManifestItem>();
    const itemRegex = /<item\b([^>]+?)\/?>/gi;
    let itemMatch: RegExpExecArray | null;
    while ((itemMatch = itemRegex.exec(opfXml)) !== null) {
      const attrs = itemMatch[1];
      const idMatch = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
      const hrefMatch = attrs.match(/\bhref\s*=\s*["']([^"']+)["']/i);
      const mediaMatch = attrs.match(/\bmedia-type\s*=\s*["']([^"']+)["']/i);
      const propMatch = attrs.match(/\bproperties\s*=\s*["']([^"']+)["']/i);
      if (idMatch?.[1] && hrefMatch?.[1]) {
        const item: ManifestItem = {
          id: idMatch[1],
          href: normalizeArchivePath(resolvedDir, hrefMatch[1]),
          mediaType: mediaMatch?.[1] ?? '',
          properties: propMatch?.[1] ?? '',
        };
        manifestItems.push(item);
        manifestById.set(item.id, item);
      }
    }

    spineCount = (opfXml.match(/<itemref\b/gi) ?? []).length;

    // Locate cover image: EPUB 3 properties="cover-image", then EPUB 2 <meta name="cover">, then heuristic
    let coverItem: ManifestItem | undefined = manifestItems.find((item) =>
      /\bcover-image\b/i.test(item.properties),
    );
    if (!coverItem) {
      const metaMatch =
        opfXml.match(/<meta\b[^>]*name\s*=\s*["']cover["'][^>]*content\s*=\s*["']([^"']+)["'][^>]*\/?>/i) ||
        opfXml.match(/<meta\b[^>]*content\s*=\s*["']([^"']+)["'][^>]*name\s*=\s*["']cover["'][^>]*\/?>/i);
      if (metaMatch?.[1]) {
        coverItem = manifestById.get(metaMatch[1]);
      }
    }
    if (!coverItem) {
      coverItem = manifestItems.find(
        (item) =>
          item.mediaType.toLowerCase().startsWith('image/') &&
          (/cover/i.test(item.id) || /cover/i.test(item.href)),
      );
    }

    if (coverItem && byPath.has(coverItem.href)) {
      const coverEntry = byPath.get(coverItem.href)!;
      const detected = detectImageType(
        coverEntry.content,
        coverItem.href,
        coverItem.mediaType,
      );
      if (detected) {
        cover = {
          buffer: coverEntry.content,
          mimeType: detected.mimeType,
          extension: detected.extension,
          source: 'embedded',
        };
      }
    }
  }

  return {
    format: 'EPUB',
    title: title ? title.slice(0, 500) : null,
    author,
    language: language ? language.slice(0, 32) : null,
    publisher: publisher ? publisher.slice(0, 255) : null,
    description: description ? description.slice(0, 5000) : null,
    pageCount: spineCount > 0 ? spineCount : null,
    cover,
    hasExtractableText: true,
  };
}

export function inspectBookFile(
  buffer: Buffer,
  fileName: string,
): InspectedBookMetadata {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.epub')) {
    return inspectEpubMetadataAndCover(buffer);
  }
  if (lower.endsWith('.pdf')) {
    return inspectPdfMetadataAndCover(buffer);
  }
  if (lower.endsWith('.txt')) {
    return inspectTxtMetadata(buffer);
  }
  throw new BadRequestException({
    code: 'UNSUPPORTED_FILE_TYPE',
    message: 'Only PDF (.pdf), EPUB (.epub), and TXT (.txt) files are supported.',
  });
}

function normalizeArchivePath(baseDir: string, href: string): string {
  const cleanHref = decodeURIComponent(href.split('#')[0].split('?')[0]).trim();
  const joined = baseDir ? path.posix.join(baseDir, cleanHref) : cleanHref;
  return path.posix.normalize(joined).replace(/^\/+/, '');
}

function extractChapterFromHtml(
  html: string,
  fallbackChapterTitle: string,
): { chapterTitle: string; paragraphs: string[] } {
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const contentHtml = (bodyMatch?.[1] ?? html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ');

  const headingMatch = contentHtml.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
  const titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const headingText = headingMatch?.[1] ? stripTags(headingMatch[1]) : '';
  const titleText = titleTagMatch?.[1] ? stripTags(titleTagMatch[1]) : '';
  const chapterTitle = headingText || titleText || fallbackChapterTitle;

  // Convert block tags to paragraph separators
  const blockSeparated = contentHtml
    .replace(/<\/(p|div|h[1-6]|li|blockquote|section|article|tr)>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n');

  const rawText = decodeHtmlEntities(blockSeparated.replace(/<[^>]+>/g, ''));
  const paragraphs = rawText
    .split(/\n{2,}/)
    .map((p) => p.replace(/[ \t]+/g, ' ').replace(/\n/g, ' ').trim())
    .filter((p) => p.length > 0);

  return {
    chapterTitle,
    paragraphs,
  };
}

/**
 * Extracts text, metadata, and chapter structure from an EPUB (.epub) archive.
 */
export function extractEpubBook(
  buffer: Buffer,
  fallbackTitle: string,
): ExtractedBookDocument {
  let entries: ZipEntry[];
  try {
    entries = extractZipEntries(buffer);
  } catch {
    throw new BadRequestException({
      code: 'INVALID_EPUB',
      message: 'Uploaded EPUB file is not a valid ZIP/EPUB archive.',
    });
  }

  const byPath = new Map<string, ZipEntry>();
  for (const entry of entries) {
    byPath.set(entry.fileName.replace(/\\/g, '/').replace(/^\/+/, ''), entry);
  }

  // 1. Locate OPF package path via META-INF/container.xml
  let opfPath: string | null = null;
  const containerEntry = byPath.get('META-INF/container.xml');
  if (containerEntry) {
    const containerXml = containerEntry.content.toString('utf8');
    const rootfileMatch = containerXml.match(/full-path\s*=\s*["']([^"']+\.opf)["']/i);
    if (rootfileMatch?.[1]) {
      opfPath = rootfileMatch[1].replace(/^\/+/, '');
    }
  }
  if (!opfPath) {
    const fallbackOpf = entries.find((e) => e.fileName.toLowerCase().endsWith('.opf'));
    opfPath = fallbackOpf ? fallbackOpf.fileName.replace(/\\/g, '/').replace(/^\/+/, '') : null;
  }

  let title = fallbackTitle;
  let author: string | null = null;
  let language: string | null = null;
  let publisher: string | null = null;
  let description: string | null = null;
  const spineEntries: ZipEntry[] = [];

  if (opfPath && byPath.has(opfPath)) {
    const opfXml = byPath.get(opfPath)!.content.toString('utf8');
    const opfDir = path.posix.dirname(opfPath);
    const resolvedDir = opfDir === '.' ? '' : opfDir;

    title = extractXmlTagText(opfXml, '(?:dc:)?title') || fallbackTitle;
    author = extractEpubPrimaryAuthors(opfXml);
    language = extractXmlTagText(opfXml, '(?:dc:)?language');
    publisher = extractXmlTagText(opfXml, '(?:dc:)?publisher');
    description = extractXmlTagText(opfXml, '(?:dc:)?description');

    // Parse manifest id -> href
    const manifestHrefById = new Map<string, string>();
    const itemRegex = /<item\b([^>]+?)\/?>/gi;
    let itemMatch: RegExpExecArray | null;
    while ((itemMatch = itemRegex.exec(opfXml)) !== null) {
      const attrs = itemMatch[1];
      const idMatch = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
      const hrefMatch = attrs.match(/\bhref\s*=\s*["']([^"']+)["']/i);
      if (idMatch?.[1] && hrefMatch?.[1]) {
        manifestHrefById.set(idMatch[1], normalizeArchivePath(resolvedDir, hrefMatch[1]));
      }
    }

    // Parse spine reading order
    const itemrefRegex = /<itemref\b([^>]+?)\/?>/gi;
    let refMatch: RegExpExecArray | null;
    while ((refMatch = itemrefRegex.exec(opfXml)) !== null) {
      const attrs = refMatch[1];
      const idrefMatch = attrs.match(/\bidref\s*=\s*["']([^"']+)["']/i);
      if (!idrefMatch?.[1]) continue;
      const targetPath = manifestHrefById.get(idrefMatch[1]);
      if (targetPath && byPath.has(targetPath)) {
        spineEntries.push(byPath.get(targetPath)!);
      }
    }
  }

  // Fallback if OPF/spine was missing or empty
  const chapterFiles =
    spineEntries.length > 0
      ? spineEntries
      : entries
          .filter((e) => /\.(xhtml|html|htm)$/i.test(e.fileName))
          .sort((a, b) => a.fileName.localeCompare(b.fileName));

  const markdownParts: string[] = [`# ${title}`];
  const segments: ParsedBookSegment[] = [];
  let chapterNum = 0;

  for (const fileEntry of chapterFiles) {
    const html = fileEntry.content.toString('utf8');
    const { chapterTitle, paragraphs } = extractChapterFromHtml(
      html,
      `Chapter ${chapterNum + 1}`,
    );
    if (paragraphs.length === 0) continue;

    chapterNum += 1;
    markdownParts.push(`## ${chapterTitle}\n\n${paragraphs.join('\n\n')}`);

    for (const para of paragraphs) {
      // Skip duplicate heading paragraph if identical to chapterTitle
      if (para === chapterTitle && segments.some((s) => s.chapterNumber === chapterNum)) {
        continue;
      }
      segments.push({
        segmentIndex: segments.length,
        type: 'paragraph',
        text: para,
        pageNumber: chapterNum,
        chapterNumber: chapterNum,
        chapterTitle,
      });
    }
  }

  if (segments.length === 0) {
    throw new BadRequestException({
      code: 'EMPTY_EPUB_CONTENT',
      message: 'No readable text chapters could be extracted from this EPUB file.',
    });
  }

  return {
    title,
    author,
    language,
    publisher,
    description,
    markdown: sanitizeExtractedMarkdown(markdownParts.join('\n\n')),
    pageCount: Math.max(1, chapterNum),
    sectionCount: Math.max(1, chapterNum),
    segments,
  };
}

const TXT_EXPLICIT_HEADING_RE =
  /^(?:CHAPTER|Chapter|LETTER|Letter|BOOK|Book|PART|Part|VOLUME|Volume)\s+(?:[IVXLCDM]+|\d+|One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Eleven|Twelve|Thirteen|Fourteen|Fifteen|Sixteen|Seventeen|Eighteen|Nineteen|Twenty|[A-Z][a-z]+)\b(?:\s*(?:[.:—–-]+|\s)\s*.+)?$/;
const TXT_ROMAN_WITH_TITLE_RE = /^[IVXLCDM]{1,7}\.\s+[A-Z0-9“"'].*$/;
const TXT_ROMAN_HEADING_RE = /^(?:[IVXLCDM]{1,7}\.|[IVXLCDM]{2,7})$/;
const TXT_NAMED_SECTION_RE =
  /^(?:PROLOGUE|EPILOGUE|INTRODUCTION|PREFACE|FOREWORD|AFTERWORD)(?:\s*[.:—–-]\s*.*)?$/i;

function isTxtHeadingBlock(singleLine: string, rawMultiline?: string): boolean {
  if (!singleLine || singleLine.length > 110) return false;
  if (/^[“"']/.test(singleLine)) return false;
  if (TXT_EXPLICIT_HEADING_RE.test(singleLine)) return true;
  if (TXT_ROMAN_WITH_TITLE_RE.test(singleLine)) {
    // Reject full prose sentences that happen to start with "I. "
    return !/[.!?]\s+[A-Z]/.test(singleLine) || singleLine.length <= 75;
  }
  if (rawMultiline) {
    const lines = rawMultiline
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (
      lines.length === 2 &&
      /^[IVXLCDM]{1,7}\.?$/.test(lines[0]) &&
      lines[1].length <= 80 &&
      !/^[“"']/.test(lines[1]) &&
      !/[.!?]\s+[A-Z]/.test(lines[1])
    ) {
      return true;
    }
  }
  if (/[!?]$/.test(singleLine)) return false;
  return (
    TXT_ROMAN_HEADING_RE.test(singleLine) ||
    TXT_NAMED_SECTION_RE.test(singleLine)
  );
}

function isLikelySubtitleBlock(singleLine: string): boolean {
  if (!singleLine || singleLine.length > 90) return false;
  if (isTxtHeadingBlock(singleLine)) return false;
  if (/^[“"']/.test(singleLine)) return false;
  if (/[.!?]\s+[A-Z]/.test(singleLine)) return false;
  if (/[.!?]$/.test(singleLine) && singleLine.split(/\s+/).length > 8) return false;
  return true;
}

function looksLikeTocBlock(rawBlock: string): boolean {
  const lines = rawBlock
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return false;
  let tocLineCount = 0;
  for (const line of lines) {
    if (
      /^(?:CHAPTER|Chapter|BOOK|Book|PART|Part|[IVXLCDM]{1,7}\.?)\s+/.test(line) ||
      /\.{2,}\s*\d+$/.test(line) ||
      /^(?:Introduction|Preface|Epilogue|Prologue|Foreword|Afterword)$/i.test(line)
    ) {
      tocLineCount += 1;
    }
  }
  return tocLineCount >= Math.max(2, Math.floor(lines.length * 0.5));
}

/**
 * Normalizes plain-text books (including Project Gutenberg TXT editions) into
 * structured markdown with conservative chapter headings and unwrapped paragraphs.
 */
export function normalizeTxtToStructuredMarkdown(
  rawText: string,
  fallbackTitle?: string,
): string {
  const normalized = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\[\s*Illustration\s*\]/gi, '')
    .replace(/\[\s*Transcriber(?:'s|’s)?\s+Note:[\s\S]*?\]/gi, '')
    .trim();

  if (!normalized) return '';

  const rawPairs = normalized
    .split(/\n{2,}/)
    .map((raw) => ({
      raw: raw.trim(),
      single: raw.replace(/[ \t]*\n[ \t]*/g, ' ').replace(/\s+/g, ' ').trim(),
    }))
    .filter((p) => p.single.length > 0);

  const outputBlocks: string[] = [];
  let inTocBlock = false;
  let tocSkippedCount = 0;
  let seenFirstChapter = false;

  for (let i = 0; i < rawPairs.length; i += 1) {
    const { raw, single } = rawPairs[i];

    // Preserve standalone "CONTENTS" as an explicit front-matter heading so
    // content-filtering classifies it as `table_of_contents` for Skip Intro.
    if (!seenFirstChapter && /^CONTENTS\.?$/i.test(single)) {
      outputBlocks.push('## Contents');
      inTocBlock = true;
      tocSkippedCount = 0;
      continue;
    }

    if (inTocBlock) {
      tocSkippedCount += 1;
      // Keep multi-line TOC lists inside the Contents section (do not drop them, do not promote them to chapters)
      if (looksLikeTocBlock(raw)) {
        outputBlocks.push(single);
        continue;
      }
      const nextSingle = rawPairs[i + 1]?.single ?? '';
      const nextNextSingle = rawPairs[i + 2]?.single ?? '';
      const nextRaw = rawPairs[i + 1]?.raw ?? '';
      const headingFollowedByProse =
        isTxtHeadingBlock(single, raw) &&
        !looksLikeTocBlock(nextRaw) &&
        (nextSingle.length > 100 ||
          (isLikelySubtitleBlock(nextSingle) && nextNextSingle.length > 100));

      if (headingFollowedByProse || single.length > 260 || tocSkippedCount > 45) {
        inTocBlock = false;
      } else {
        outputBlocks.push(single);
        continue;
      }
    }

    if (
      !seenFirstChapter &&
      fallbackTitle &&
      outputBlocks.length === 0 &&
      single.toLowerCase() === fallbackTitle.toLowerCase()
    ) {
      continue;
    }

    if (isTxtHeadingBlock(single, raw)) {
      seenFirstChapter = true;
      let heading = single.replace(/\]$/, '').trim();
      const next = rawPairs[i + 1];
      if (next && isLikelySubtitleBlock(next.single)) {
        heading = `${heading} — ${next.single}`;
        i += 1;
      }
      outputBlocks.push(`## ${heading}`);
      continue;
    }

    outputBlocks.push(single);
  }

  return outputBlocks.join('\n\n');
}

/**
 * Extracts structured chapters and readable segments from a plain-text (.txt) book.
 */
export function extractTxtBook(
  buffer: Buffer,
  fallbackTitle: string,
): ExtractedBookDocument {
  const inspected = inspectTxtMetadata(buffer);
  const raw = decodeTextBuffer(buffer).replace(/\r\n/g, '\n');
  const trimmed = raw.trim();

  if (!trimmed) {
    throw new BadRequestException({
      code: 'EMPTY_TXT_CONTENT',
      message: 'The uploaded TXT file contains no readable text.',
    });
  }

  const resolvedTitle = inspected.title || fallbackTitle;
  const structuredMarkdown = normalizeTxtToStructuredMarkdown(trimmed, resolvedTitle);
  const cleanedMarkdown = sanitizeExtractedMarkdown(structuredMarkdown);
  const parsed = parseMarkdownToBookSegments(cleanedMarkdown, resolvedTitle);

  if (parsed.length === 0) {
    throw new BadRequestException({
      code: 'EMPTY_TXT_CONTENT',
      message: 'No readable paragraphs could be extracted from this TXT file.',
    });
  }

  // Assign synthetic page numbers (~6 segments per page) for consistent reader navigation
  const segments: ParsedBookSegment[] = parsed.map((seg, idx) => ({
    ...seg,
    segmentIndex: idx,
    pageNumber: Math.floor(idx / 6) + 1,
  }));

  const distinctChapters = new Set(segments.map((s) => s.chapterNumber));
  const lastPage = segments[segments.length - 1]?.pageNumber ?? 1;

  return {
    title: resolvedTitle,
    author: inspected.author,
    language: inspected.language,
    markdown: cleanedMarkdown,
    pageCount: lastPage,
    sectionCount: Math.max(1, distinctChapters.size),
    segments,
  };
}
