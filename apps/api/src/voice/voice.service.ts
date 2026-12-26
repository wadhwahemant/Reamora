import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { buildReadableBookWhere } from '../books/book-access.util.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DictateService } from '../sarvam/dictate/dictate.service.js';
import { SaarasService } from '../sarvam/saaras/saaras.service.js';
import type {
  DictateAudioResult,
  SaarasTranscribeResult,
} from '../sarvam/sarvam.types.js';
import { SpeechRateLimiterService } from './speech-rate-limiter.service.js';
import {
  type DictateBodyInput,
  MAX_AUDIO_UPLOAD_BYTES,
  type TranscribeBodyInput,
  type UploadedAudioFile,
  validateUploadedAudioFile,
} from './voice.schemas.js';

function parseCommaOrJsonTerms(raw?: string): string[] | undefined {
  if (!raw || !raw.trim()) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is string => typeof item === 'string' && item.trim().length > 0,
        );
      }
    } catch {
      // Fallback to comma split
    }
  }
  const parts = trimmed
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : undefined;
}

@Injectable()
export class VoiceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly saaras: SaarasService,
    private readonly dictate: DictateService,
    @Optional() private readonly speechRateLimiter?: SpeechRateLimiterService,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  async transcribe(
    userId: string,
    file: UploadedAudioFile | undefined,
    body: TranscribeBodyInput,
  ): Promise<SaarasTranscribeResult> {
    this.speechRateLimiter?.checkAndRecord(userId);

    const maxBytes =
      this.configService?.get<number>('SPEECH_MAX_AUDIO_BYTES') ?? MAX_AUDIO_UPLOAD_BYTES;
    const validated = validateUploadedAudioFile(file, maxBytes);

    if (body.bookId) {
      await this.assertOwnedBook(userId, body.bookId);
    }

    const languageCode = body.languageCode ?? body.language_code;
    const inputAudioCodec =
      body.inputAudioCodec ?? body.input_audio_codec ?? validated.inferredCodec;

    return this.saaras.transcribeAudio({
      fileBuffer: validated.fileBuffer,
      fileName: validated.fileName,
      mimeType: validated.mimeType,
      mode: body.mode,
      languageCode,
      prompt: body.prompt,
      keyterms: parseCommaOrJsonTerms(body.keyterms),
      inputAudioCodec,
      userId,
      bookId: body.bookId,
    });
  }

  async runDictate(
    userId: string,
    file: UploadedAudioFile | undefined,
    body: DictateBodyInput,
  ): Promise<DictateAudioResult> {
    this.speechRateLimiter?.checkAndRecord(userId);

    const maxBytes =
      this.configService?.get<number>('SPEECH_MAX_AUDIO_BYTES') ?? MAX_AUDIO_UPLOAD_BYTES;
    const validated = validateUploadedAudioFile(file, maxBytes);

    if (body.bookId) {
      await this.assertOwnedBook(userId, body.bookId);
    }

    return this.dictate.dictateAudio({
      fileBuffer: validated.fileBuffer,
      fileName: validated.fileName,
      mimeType: validated.mimeType,
      languageCode: body.languageCode,
      mode: body.mode,
      vocabulary: parseCommaOrJsonTerms(body.vocabulary),
      style: body.style,
      context: body.context,
      userId,
      bookId: body.bookId,
    });
  }

  private async assertOwnedBook(userId: string, bookId: string): Promise<void> {
    this.prisma.ensureConfigured();
    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(userId, bookId),
      select: { id: true },
    });
    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Referenced book not found.',
      });
    }
  }
}
