import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { buildReadableBookWhere } from '../books/book-access.util.js';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SarvamModule } from '../sarvam/sarvam.module.js';
import { SARVAM_PROVIDER } from '../sarvam/sarvam.types.js';
import { SarvamTranslateService } from '../sarvam/translate/sarvam-translate.service.js';

export const SUPPORTED_TRANSLATION_LANGUAGES = [
  { code: 'en-IN', name: 'English', nativeName: 'English' },
  { code: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'bn-IN', name: 'Bengali', nativeName: 'বাংলা' },
  { code: 'gu-IN', name: 'Gujarati', nativeName: 'ગુજરાતી' },
  { code: 'kn-IN', name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  { code: 'ml-IN', name: 'Malayalam', nativeName: 'മലയാളം' },
  { code: 'mr-IN', name: 'Marathi', nativeName: 'मराठी' },
  { code: 'od-IN', name: 'Odia', nativeName: 'ଓଡ଼ିଆ' },
  { code: 'pa-IN', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'ta-IN', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'te-IN', name: 'Telugu', nativeName: 'తెలుగు' },
] as const;

const SUPPORTED_CODES = new Set<string>(SUPPORTED_TRANSLATION_LANGUAGES.map((l) => l.code));

const translationBookIdParamSchema = z.uuid({
  message: 'bookId must be a valid UUID.',
});

const translationIdParamSchema = z.uuid({
  message: 'translationId must be a valid UUID.',
});

const targetLangParamSchema = z.string().trim().min(2).max(32);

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

const translateChapterSchema = z.object({
  targetLanguage: z.string().trim().min(2).max(32),
  chapterNumber: z.coerce.number().int().min(1).optional(),
  maxSegments: z.coerce.number().int().min(1).max(40).default(12),
  mode: z
    .enum(['formal', 'modern-colloquial', 'classic-colloquial', 'code-mixed'])
    .default('formal'),
  model: z.string().trim().min(1).max(128).optional(),
});

const listTranslatedSegmentsQuerySchema = z.object({
  targetLanguage: z.string().trim().min(2).max(32),
});

export type TranslateSegmentInput = z.infer<typeof translateSegmentSchema>;
export type TranslateChapterInput = z.infer<typeof translateChapterSchema>;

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

export interface BookTranslationVersionSummary {
  targetLanguage: string;
  languageName: string;
  translatedSegments: number;
  totalSegments: number;
  progressPercentage: number;
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
  provider: string;
  model: string;
  compatibleNarrators: Array<{
    id: string;
    name: string;
    language: string;
    genderLabel: string | null;
    description: string | null;
  }>;
}

@Injectable()
export class TranslationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly translator: SarvamTranslateService,
    private readonly configService: ConfigService,
  ) {}

  getSupportedLanguages() {
    return SUPPORTED_TRANSLATION_LANGUAGES;
  }

  private getDefaultModel(): string {
    return this.configService.get<string>('SARVAM_TRANSLATE_MODEL') ?? 'sarvam-translate:v1';
  }

  async translateBookSegment(
    userId: string,
    bookId: string,
    input: TranslateSegmentInput,
  ): Promise<TranslationResponse> {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(userId, bookId),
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

    const model = input.model ?? this.getDefaultModel();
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

  async translateBookChapter(
    userId: string,
    bookId: string,
    input: TranslateChapterInput,
  ): Promise<{
    bookId: string;
    targetLanguage: string;
    chapterNumber: number | null;
    translatedSegments: number;
    totalSegments: number;
    progressPercentage: number;
    cachedCount: number;
    newlyTranslatedCount: number;
    status: 'IN_PROGRESS' | 'COMPLETED';
    compatibleNarrators: BookTranslationVersionSummary['compatibleNarrators'];
  }> {
    this.prisma.ensureConfigured();

    if (!SUPPORTED_CODES.has(input.targetLanguage)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_TRANSLATION_LANGUAGE',
        message: `Language "${input.targetLanguage}" is not currently supported.`,
      });
    }

    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(userId, bookId),
      select: { id: true, language: true },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    const model = input.model ?? this.getDefaultModel();
    const sourceLanguage = book.language || 'en-IN';

    const segmentWhere = input.chapterNumber
      ? {
          bookId: book.id,
          chapter: { chapterNumber: input.chapterNumber },
        }
      : { bookId: book.id };

    const targetSegments = await this.prisma.textSegment.findMany({
      where: segmentWhere,
      orderBy: { segmentIndex: 'asc' },
      select: { id: true, text: true },
    });

    const totalBookSegments = await this.prisma.textSegment.count({
      where: { bookId: book.id },
    });

    const existingForTargets = await this.prisma.translation.findMany({
      where: {
        targetLanguage: input.targetLanguage,
        provider: SARVAM_PROVIDER,
        model,
        textSegmentId: { in: targetSegments.map((s) => s.id) },
      },
      select: { textSegmentId: true },
    });
    const existingSet = new Set(existingForTargets.map((t) => t.textSegmentId));

    let cachedCount = existingSet.size;
    let newlyTranslatedCount = 0;

    for (const seg of targetSegments) {
      if (existingSet.has(seg.id)) continue;
      if (newlyTranslatedCount >= input.maxSegments) break;

      const result = await this.translator.translateText({
        text: seg.text,
        sourceLanguageCode: sourceLanguage,
        targetLanguageCode: input.targetLanguage,
        mode: input.mode,
        model,
        userId,
        bookId: book.id,
      });

      await this.prisma.translation.upsert({
        where: {
          textSegmentId_targetLanguage_provider_model: {
            textSegmentId: seg.id,
            targetLanguage: input.targetLanguage,
            provider: SARVAM_PROVIDER,
            model: result.model,
          },
        },
        create: {
          textSegmentId: seg.id,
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
      newlyTranslatedCount += 1;
    }

    const totalTranslated = await this.prisma.translation.count({
      where: {
        targetLanguage: input.targetLanguage,
        provider: SARVAM_PROVIDER,
        model,
        textSegment: { bookId: book.id },
      },
    });

    const progressPercentage =
      totalBookSegments > 0
        ? Math.min(100, Math.round((totalTranslated / totalBookSegments) * 100))
        : 0;
    const status =
      totalBookSegments > 0 && totalTranslated >= totalBookSegments
        ? 'COMPLETED'
        : 'IN_PROGRESS';

    const compatibleNarrators = await this.prisma.narrator.findMany({
      where: { language: input.targetLanguage, isActive: true },
      select: { id: true, name: true, language: true, genderLabel: true, description: true },
    });

    return {
      bookId: book.id,
      targetLanguage: input.targetLanguage,
      chapterNumber: input.chapterNumber ?? null,
      translatedSegments: totalTranslated,
      totalSegments: totalBookSegments,
      progressPercentage,
      cachedCount,
      newlyTranslatedCount,
      status,
      compatibleNarrators,
    };
  }

  async getBookTranslationSummary(
    userId: string,
    bookId: string,
  ): Promise<{ bookId: string; sourceLanguage: string; versions: BookTranslationVersionSummary[] }> {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(userId, bookId),
      select: { id: true, language: true },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    const model = this.getDefaultModel();
    const totalSegments = await this.prisma.textSegment.count({
      where: { bookId: book.id },
    });

    const grouped = await this.prisma.translation.groupBy({
      by: ['targetLanguage'],
      where: {
        provider: SARVAM_PROVIDER,
        model,
        textSegment: { bookId: book.id },
      },
      _count: { _all: true },
    });

    const narrators = await this.prisma.narrator.findMany({
      where: { isActive: true },
      select: { id: true, name: true, language: true, genderLabel: true, description: true },
    });

    const versions: BookTranslationVersionSummary[] = grouped.map((g) => {
      const langMeta = SUPPORTED_TRANSLATION_LANGUAGES.find((l) => l.code === g.targetLanguage);
      const count = g._count._all;
      const pct = totalSegments > 0 ? Math.min(100, Math.round((count / totalSegments) * 100)) : 0;
      return {
        targetLanguage: g.targetLanguage,
        languageName: langMeta?.name ?? g.targetLanguage,
        translatedSegments: count,
        totalSegments,
        progressPercentage: pct,
        status: totalSegments > 0 && count >= totalSegments ? 'COMPLETED' : 'IN_PROGRESS',
        provider: SARVAM_PROVIDER,
        model,
        compatibleNarrators: narrators.filter((n) => n.language === g.targetLanguage),
      };
    });

    return {
      bookId: book.id,
      sourceLanguage: book.language || 'en-IN',
      versions,
    };
  }

  async getTranslatedSegmentsMap(
    userId: string,
    bookId: string,
    targetLanguage: string,
  ): Promise<Record<string, string>> {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(userId, bookId),
      select: { id: true },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    const model = this.getDefaultModel();
    const rows = await this.prisma.translation.findMany({
      where: {
        targetLanguage,
        provider: SARVAM_PROVIDER,
        model,
        textSegment: { bookId: book.id },
      },
      select: { textSegmentId: true, translatedText: true },
    });

    const map: Record<string, string> = {};
    for (const r of rows) {
      map[r.textSegmentId] = r.translatedText;
    }
    return map;
  }

  async deleteBookTranslation(
    userId: string,
    bookId: string,
    targetLanguage: string,
  ): Promise<{ bookId: string; targetLanguage: string; deletedCount: number }> {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: { id: bookId, userId, isDeleted: false },
      select: { id: true },
    });

    if (!book) {
      throw new ForbiddenException({
        code: 'TRANSLATION_DELETE_FORBIDDEN',
        message: 'Only the book owner can delete cached translations for this book.',
      });
    }

    const result = await this.prisma.translation.deleteMany({
      where: {
        targetLanguage,
        textSegment: { bookId: book.id },
      },
    });

    return { bookId: book.id, targetLanguage, deletedCount: result.count };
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
      where: buildReadableBookWhere(userId, bookId),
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

  @Get('translation/languages')
  @ResponseMessage('Supported translation languages retrieved')
  getSupportedLanguages() {
    return this.translationService.getSupportedLanguages();
  }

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

  @Post('books/:bookId/translations/chapter')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Chapter translated successfully')
  translateBookChapter(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: translationBookIdParamSchema }) bookId: string,
    @Body({ schema: translateChapterSchema }) body: TranslateChapterInput,
  ) {
    return this.translationService.translateBookChapter(user.id, bookId, body);
  }

  @Get('books/:bookId/translations/summary')
  @ResponseMessage('Book translation summary retrieved')
  getBookTranslationSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: translationBookIdParamSchema }) bookId: string,
  ) {
    return this.translationService.getBookTranslationSummary(user.id, bookId);
  }

  @Get('books/:bookId/translations/segments')
  @ResponseMessage('Translated segments map retrieved')
  getTranslatedSegmentsMap(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: translationBookIdParamSchema }) bookId: string,
    @Query({ schema: listTranslatedSegmentsQuerySchema }) query: { targetLanguage: string },
  ) {
    return this.translationService.getTranslatedSegmentsMap(
      user.id,
      bookId,
      query.targetLanguage,
    );
  }

  @Delete('books/:bookId/translations/:targetLanguage')
  @ResponseMessage('Book translation deleted')
  deleteBookTranslation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: translationBookIdParamSchema }) bookId: string,
    @Param('targetLanguage', { schema: targetLangParamSchema }) targetLanguage: string,
  ) {
    return this.translationService.deleteBookTranslation(user.id, bookId, targetLanguage);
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
