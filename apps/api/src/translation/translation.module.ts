import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SarvamModule } from '../sarvam/sarvam.module.js';
import { SARVAM_PROVIDER } from '../sarvam/sarvam.types.js';
import { SarvamTranslateService } from '../sarvam/translate/sarvam-translate.service.js';

const translationBookIdParamSchema = z.uuid({
  message: 'bookId must be a valid UUID.',
});

const translationIdParamSchema = z.uuid({
  message: 'translationId must be a valid UUID.',
});

const translateSegmentSchema = z.object({
  textSegmentId: z.uuid({ message: 'textSegmentId must be a valid UUID.' }),
  targetLanguage: z.string().trim().min(2).max(32),
  sourceLanguage: z.string().trim().min(2).max(32).optional(),
  mode: z
    .enum(['formal', 'modern-colloquial', 'classic-colloquial', 'code-mixed'])
    .default('formal'),
  speakerGender: z.enum(['Male', 'Female']).optional(),
  model: z.string().trim().min(1).max(128).optional(),
});

export type TranslateSegmentInput = z.infer<typeof translateSegmentSchema>;

export interface TranslationResponse {
  id: string;
  bookId: string;
  textSegmentId: string;
  sourceLanguage: string;
  targetLanguage: string;
  originalText: string;
  translatedText: string;
  provider: string;
  model: string;
  cached: boolean;
  createdAt: string;
}

@Injectable()
export class TranslationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly translator: SarvamTranslateService,
    private readonly configService: ConfigService,
  ) {}

  async translateBookSegment(
    userId: string,
    bookId: string,
    input: TranslateSegmentInput,
  ): Promise<TranslationResponse> {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: { id: bookId, userId, isDeleted: false },
      select: { id: true, language: true },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    const segment = await this.prisma.textSegment.findFirst({
      where: { id: input.textSegmentId, bookId: book.id },
      select: { id: true, text: true },
    });

    if (!segment) {
      throw new NotFoundException({
        code: 'TEXT_SEGMENT_NOT_FOUND',
        message: 'Text segment does not belong to this book.',
      });
    }

    const model =
      input.model ?? this.configService.get<string>('SARVAM_TRANSLATE_MODEL') ?? 'mayura:v1';
    const sourceLanguage = input.sourceLanguage ?? book.language ?? 'en-IN';

    const cached = await this.prisma.translation.findUnique({
      where: {
        textSegmentId_targetLanguage_provider_model: {
          textSegmentId: segment.id,
          targetLanguage: input.targetLanguage,
          provider: SARVAM_PROVIDER,
          model,
        },
      },
    });

    if (cached) {
      return {
        id: cached.id,
        bookId: book.id,
        textSegmentId: segment.id,
        sourceLanguage: cached.sourceLanguage,
        targetLanguage: cached.targetLanguage,
        originalText: segment.text,
        translatedText: cached.translatedText,
        provider: cached.provider,
        model: cached.model,
        cached: true,
        createdAt: cached.createdAt.toISOString(),
      };
    }

    const result = await this.translator.translateText({
      text: segment.text,
      sourceLanguageCode: sourceLanguage,
      targetLanguageCode: input.targetLanguage,
      mode: input.mode,
      speakerGender: input.speakerGender,
      model,
      userId,
      bookId: book.id,
    });

    const saved = await this.prisma.translation.upsert({
      where: {
        textSegmentId_targetLanguage_provider_model: {
          textSegmentId: segment.id,
          targetLanguage: input.targetLanguage,
          provider: SARVAM_PROVIDER,
          model: result.model,
        },
      },
      create: {
        textSegmentId: segment.id,
        sourceLanguage: result.sourceLanguageCode,
        targetLanguage: result.targetLanguageCode,
        translatedText: result.translatedText,
        provider: SARVAM_PROVIDER,
        model: result.model,
      },
      update: {
        translatedText: result.translatedText,
        sourceLanguage: result.sourceLanguageCode,
      },
    });

    return {
      id: saved.id,
      bookId: book.id,
      textSegmentId: segment.id,
      sourceLanguage: saved.sourceLanguage,
      targetLanguage: saved.targetLanguage,
      originalText: segment.text,
      translatedText: saved.translatedText,
      provider: saved.provider,
      model: saved.model,
      cached: false,
      createdAt: saved.createdAt.toISOString(),
    };
  }

  async getTranslation(userId: string, translationId: string): Promise<TranslationResponse> {
    this.prisma.ensureConfigured();

    const row = await this.prisma.translation.findFirst({
      where: {
        id: translationId,
        textSegment: {
          book: {
            userId,
            isDeleted: false,
          },
        },
      },
      include: {
        textSegment: {
          select: {
            bookId: true,
            text: true,
          },
        },
      },
    });

    if (!row) {
      throw new NotFoundException({
        code: 'TRANSLATION_NOT_FOUND',
        message: 'Translation not found.',
      });
    }

    return {
      id: row.id,
      bookId: row.textSegment.bookId,
      textSegmentId: row.textSegmentId,
      sourceLanguage: row.sourceLanguage,
      targetLanguage: row.targetLanguage,
      originalText: row.textSegment.text,
      translatedText: row.translatedText,
      provider: row.provider,
      model: row.model,
      cached: true,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listBookTranslations(userId: string, bookId: string): Promise<TranslationResponse[]> {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: { id: bookId, userId, isDeleted: false },
      select: { id: true },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    const rows = await this.prisma.translation.findMany({
      where: {
        textSegment: { bookId: book.id },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        textSegment: {
          select: {
            bookId: true,
            text: true,
          },
        },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      bookId: row.textSegment.bookId,
      textSegmentId: row.textSegmentId,
      sourceLanguage: row.sourceLanguage,
      targetLanguage: row.targetLanguage,
      originalText: row.textSegment.text,
      translatedText: row.translatedText,
      provider: row.provider,
      model: row.model,
      cached: true,
      createdAt: row.createdAt.toISOString(),
    }));
  }
}

@Controller()
export class TranslationController {
  constructor(private readonly translationService: TranslationService) {}

  @Post('books/:bookId/translate')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Book segment translated successfully')
  translateBookSegment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: translationBookIdParamSchema }) bookId: string,
    @Body({ schema: translateSegmentSchema }) body: TranslateSegmentInput,
  ): Promise<TranslationResponse> {
    return this.translationService.translateBookSegment(user.id, bookId, body);
  }

  @Get('books/:bookId/translations')
  @ResponseMessage('Book translations retrieved successfully')
  listBookTranslations(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: translationBookIdParamSchema }) bookId: string,
  ): Promise<TranslationResponse[]> {
    return this.translationService.listBookTranslations(user.id, bookId);
  }

  @Get('translations/:translationId')
  @ResponseMessage('Translation retrieved successfully')
  getTranslation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('translationId', { schema: translationIdParamSchema }) translationId: string,
  ): Promise<TranslationResponse> {
    return this.translationService.getTranslation(user.id, translationId);
  }
}

@Module({
  imports: [SarvamModule],
  controllers: [TranslationController],
  providers: [TranslationService],
  exports: [TranslationService],
})
export class TranslationModule {}
