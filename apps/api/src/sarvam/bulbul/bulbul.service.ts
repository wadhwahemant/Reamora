import { BadGatewayException, BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SarvamHttpService } from '../sarvam-http.service.js';
import {
  BULBUL_MAX_CHARS,
  type BulbulSynthesizeInput,
  type BulbulSynthesizeResult,
} from '../sarvam.types.js';

interface SarvamTtsResponse {
  request_id?: string;
  audios?: string[];
}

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

/**
 * Prepares prose for natural spoken TTS synthesis by removing markdown syntax,
 * HTML/EPUB markup, image/illustration placeholders, stray punctuation noise,
 * bullet points, slashes, and non-spoken symbol clusters.
 */
export function sanitizeTextForSpeech(raw: string): string {
  const withoutPlaceholders = raw
    .replace(/data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=\s]+/gi, ' ')
    .replace(/!?\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<img[^>]*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:nbsp|amp|lt|gt|quot|apos);|&#\d+;/gi, ' ')
    .replace(BRACKETED_MEDIA_PLACEHOLDER_RE, (_match, caption: string | undefined) => {
      const meaningful = isMeaningfulMediaCaption(caption);
      return meaningful ? ` ${meaningful} ` : ' ';
    })
    .replace(/<\s*(?:illustration|image|figure|diagram|photo|img)\s*>/gi, ' ')
    .replace(/【\s*(?:illustration|image|figure|diagram|photo)\s*】/gi, ' ')
    .replace(/\[\s*(?:p|pg|page)\.?\s*\d+\s*\]/gi, ' ')
    .replace(/\[\s*\d{1,3}(?:\s*,\s*\d{1,3})*\s*\]/g, ' ');

  const cleaned = withoutPlaceholders
    .replace(/^\s*(?:page\s+\d+(?:\s+of\s+\d+)?|[-–—•·\s]*\d{1,4}[-–—•·\s]*)\s*$/gim, ' ')
    .replace(/^[#>*•●◦▪▫◆▸►~\-_=]+/gm, ' ')
    .replace(/[#*_`~|•●◦▪▫◆▸►]/g, ' ')
    // Replace numeric list markers like "1. Topic" -> "1, Topic" so TTS pauses naturally instead of reading "dot"
    .replace(/(^|\s)(\d+)\.\s+(?=[\p{L}])/gu, '$1$2, ')
    // Normalize standalone slashes between words
    .replace(/\s+\/\s+/g, ', ')
    // Collapse repeating dots/dashes and isolated punctuation tokens
    .replace(/\.{2,}/g, '.')
    .replace(/-{2,}/g, ', ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  if (!/[\p{L}\p{N}]/u.test(cleaned)) {
    return '';
  }

  return cleaned;
}

export function splitTextForBulbul(text: string, maxChars = BULBUL_MAX_CHARS): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return [];
  }
  if (normalized.length <= maxChars) {
    return [normalized];
  }

  const chunks: string[] = [];
  let cursor = 0;

  while (cursor < normalized.length) {
    const remaining = normalized.slice(cursor);
    if (remaining.length <= maxChars) {
      chunks.push(remaining.trim());
      break;
    }

    const window = remaining.slice(0, maxChars);
    const sentenceBreak = Math.max(
      window.lastIndexOf('. '),
      window.lastIndexOf('! '),
      window.lastIndexOf('? '),
      window.lastIndexOf('। '),
    );
    const wordBreak = window.lastIndexOf(' ');
    const splitAt =
      sentenceBreak > maxChars * 0.4
        ? sentenceBreak + 1
        : wordBreak > maxChars * 0.4
          ? wordBreak
          : maxChars;

    chunks.push(remaining.slice(0, splitAt).trim());
    cursor += splitAt;
    while (cursor < normalized.length && normalized[cursor] === ' ') {
      cursor += 1;
    }
  }

  return chunks.filter((chunk) => chunk.length > 0);
}

@Injectable()
export class BulbulService {
  private readonly logger = new Logger(BulbulService.name);

  constructor(
    private readonly sarvamHttp: SarvamHttpService,
    private readonly configService: ConfigService,
  ) {}

  async synthesizeSpeech(input: BulbulSynthesizeInput): Promise<BulbulSynthesizeResult> {
    const text = sanitizeTextForSpeech(input.text);
    if (!text) {
      throw new BadRequestException({
        code: 'EMPTY_TTS_TEXT',
        message: 'Text for narration synthesis contains no speakable content.',
      });
    }

    if (text.length > BULBUL_MAX_CHARS) {
      throw new BadRequestException({
        code: 'TTS_TEXT_TOO_LONG',
        message: `Text exceeds Bulbul ${BULBUL_MAX_CHARS}-character limit for a single audio segment.`,
      });
    }

    const model =
      input.model ?? this.configService.get<string>('SARVAM_TTS_MODEL') ?? 'bulbul:v4-flash';
    const languageCode = input.targetLanguageCode ?? 'en-IN';
    const clampVal = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
    const pace = clampVal(Number.isFinite(input.pace) ? (input.pace as number) : 1.0, 0.5, 2.0);
    const pitch =
      input.pitch !== undefined && Number.isFinite(input.pitch)
        ? clampVal(input.pitch, -1.0, 1.0)
        : undefined;
    const loudness =
      input.loudness !== undefined && Number.isFinite(input.loudness)
        ? clampVal(input.loudness, 0.5, 2.0)
        : undefined;
    const temperature =
      input.temperature !== undefined && Number.isFinite(input.temperature)
        ? clampVal(input.temperature, 0.01, 1.0)
        : undefined;
    const startedAt = Date.now();

    try {
      const response = await this.sarvamHttp.postJson<SarvamTtsResponse>('/text-to-speech', {
        text,
        language_code: languageCode,
        model,
        speaker: input.speaker,
        pace,
        ...(pitch !== undefined ? { pitch } : {}),
        ...(loudness !== undefined ? { loudness } : {}),
        ...(temperature !== undefined ? { temperature } : {}),
        ...(input.enablePreprocessing !== undefined
          ? { enable_preprocessing: input.enablePreprocessing }
          : {}),
        output_audio_codec: 'mp3',
        ...(input.speechSampleRate ? { speech_sample_rate: input.speechSampleRate } : {}),
      });

      const base64Audio = response.audios?.[0];
      if (!base64Audio) {
        throw new BadGatewayException({
          code: 'BULBUL_EMPTY_AUDIO',
          message: 'Sarvam Bulbul returned an empty audio payload.',
        });
      }

      const audioBuffer = Buffer.from(base64Audio, 'base64');
      if (audioBuffer.length === 0) {
        throw new BadGatewayException({
          code: 'BULBUL_INVALID_AUDIO',
          message: 'Sarvam Bulbul audio payload could not be decoded.',
        });
      }

      const latencyMs = Date.now() - startedAt;
      await this.sarvamHttp.recordAiLog({
        userId: input.userId,
        bookId: input.bookId,
        feature: 'TTS',
        model,
        status: 'SUCCESS',
        inputUnits: text.length,
        outputUnits: audioBuffer.length,
        latencyMs,
        metadata: {
          speaker: input.speaker,
          languageCode,
          requestId: response.request_id ?? null,
        },
      });

      return {
        audioBuffer,
        contentType: 'audio/mpeg',
        model,
        speaker: input.speaker,
        languageCode,
        characterCount: text.length,
        latencyMs,
      };
    } catch (error) {
      const safeErrorMessage = (error instanceof Error ? error.message : String(error))
        .replace(/api[-_]?subscription[-_]?key[^\s]*/gi, '[redacted]')
        .slice(0, 500);
      this.logger.warn(
        `Bulbul TTS failed (model=${model}, lang=${languageCode}, speaker=${input.speaker}, len=${text.length}, pace=${pace}, pitch=${pitch ?? 'unset'}, loudness=${loudness ?? 'unset'}, temp=${temperature ?? 'unset'}): ${safeErrorMessage}`,
      );
      const safeErrorMessage = (error instanceof Error ? error.message : String(error))
        .replace(/api[-_]?subscription[-_]?key[^\s]*/gi, '[redacted]')
        .slice(0, 500);
      await this.sarvamHttp.recordAiLog({
        userId: input.userId,
        bookId: input.bookId,
        feature: 'TTS',
        model,
        status: 'FAILED',
        inputUnits: text.length,
        latencyMs: Date.now() - startedAt,
        errorMessage: safeErrorMessage,
      });
      throw error;
    }
  }
}
