import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  NotFoundException,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DictateService } from '../sarvam/dictate/dictate.service.js';
import { SaarasService } from '../sarvam/saaras/saaras.service.js';
import type {
  DictateAudioResult,
  SaarasTranscribeResult,
} from '../sarvam/sarvam.types.js';
import { SarvamModule } from '../sarvam/sarvam.module.js';

const MAX_AUDIO_UPLOAD_BYTES = 25 * 1024 * 1024;

export interface UploadedAudioFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const transcribeBodySchema = z.object({
  mode: z.enum(['transcribe', 'translate', 'verbatim', 'translit', 'codemix']).default('transcribe'),
  languageCode: z.string().trim().min(2).max(16).optional(),
  keyterms: z.string().trim().max(1000).optional(),
  bookId: z.uuid().optional(),
});

const dictateBodySchema = z.object({
  languageCode: z.string().trim().min(2).max(16).default('en-IN'),
  mode: z.string().trim().min(1).max(32).optional(),
  vocabulary: z.string().trim().max(1500).optional(),
  style: z.string().trim().max(120).optional(),
  context: z.string().trim().max(1000).optional(),
  bookId: z.uuid().optional(),
});

function parseCommaOrJsonTerms(raw?: string): string[] | undefined {
  if (!raw || !raw.trim()) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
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
  ) {}

  async transcribe(
    userId: string,
    file: UploadedAudioFile | undefined,
    body: z.infer<typeof transcribeBodySchema>,
  ): Promise<SaarasTranscribeResult> {
    if (!file || file.buffer.length === 0) {
      throw new BadRequestException({
        code: 'MISSING_AUDIO_FILE',
        message: 'An audio file must be uploaded in field "file".',
      });
    }

    if (body.bookId) {
      await this.assertOwnedBook(userId, body.bookId);
    }

    return this.saaras.transcribeAudio({
      fileBuffer: file.buffer,
      fileName: file.originalname || 'voice.wav',
      mimeType: file.mimetype || 'audio/wav',
      mode: body.mode,
      languageCode: body.languageCode,
      keyterms: parseCommaOrJsonTerms(body.keyterms),
      userId,
      bookId: body.bookId,
    });
  }

  async runDictate(
    userId: string,
    file: UploadedAudioFile | undefined,
    body: z.infer<typeof dictateBodySchema>,
  ): Promise<DictateAudioResult> {
    if (!file || file.buffer.length === 0) {
      throw new BadRequestException({
        code: 'MISSING_AUDIO_FILE',
        message: 'An audio file must be uploaded in field "file".',
      });
    }

    if (body.bookId) {
      await this.assertOwnedBook(userId, body.bookId);
    }

    return this.dictate.dictateAudio({
      fileBuffer: file.buffer,
      fileName: file.originalname || 'dictation.wav',
      mimeType: file.mimetype || 'audio/wav',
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
      where: { id: bookId, userId, isDeleted: false },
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

@Controller('voice')
export class VoiceController {
  constructor(private readonly voiceService: VoiceService) {}

  @Post('transcribe')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_AUDIO_UPLOAD_BYTES },
    }),
  )
  @ResponseMessage('Audio transcribed successfully')
  transcribe(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedAudioFile | undefined,
    @Body({ schema: transcribeBodySchema }) body: z.infer<typeof transcribeBodySchema>,
  ): Promise<SaarasTranscribeResult> {
    return this.voiceService.transcribe(user.id, file, body);
  }

  @Post('dictate')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_AUDIO_UPLOAD_BYTES },
    }),
  )
  @ResponseMessage('Audio dictated successfully')
  dictate(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedAudioFile | undefined,
    @Body({ schema: dictateBodySchema }) body: z.infer<typeof dictateBodySchema>,
  ): Promise<DictateAudioResult> {
    return this.voiceService.runDictate(user.id, file, body);
  }
}

@Module({
  imports: [SarvamModule],
  controllers: [VoiceController],
  providers: [VoiceService],
  exports: [VoiceService],
})
export class VoiceModule {}
