import { Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { buildReadableBookWhere } from '../books/book-access.util.js';
import { CacheService } from '../cache/cache.module.js';
import { cleanBlockText } from '../doc-ai/markdown-parser.util.js';
import type { AudioSegment } from '../generated/prisma/client.js';
import { DEFAULT_NARRATOR_ID } from '../narrators/narrators.seed.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BulbulService, sanitizeTextForSpeech } from '../sarvam/bulbul/bulbul.service.js';
import {
  SarvamEmbeddingsService,
  toPgVectorLiteral,
} from '../sarvam/embeddings/sarvam-embeddings.service.js';
import { SarvamLlmService } from '../sarvam/llm/sarvam-llm.service.js';
import { SARVAM_PROVIDER } from '../sarvam/sarvam.types.js';
import { StorageService } from '../storage/storage.service.js';
import {
  DEFAULT_EMOTION_ANALYSIS,
  EMOTION_ANALYSIS_VERSION,
  type EmotionAnalysisResult,
} from './emotion-analysis.schemas.js';
import {
  EmotionAnalysisService,
  type SegmentContextItem,
} from './emotion-analysis.service.js';
import { mapEmotionToBulbulDelivery } from './emotion-delivery-mapper.js';
import type {
  BatchNarrationInput,
  GenerateNarrationInput,
  IngestBookSegmentsInput,
  IngestSegmentsResult,
  NarrationSegmentResult,
} from './narration.schemas.js';

@Injectable()
export class NarrationService {
  private readonly logger = new Logger(NarrationService.name);
  private readonly inFlightSegmentGenerations = new Map<
    string,
    Promise<NarrationSegmentResult>
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly bulbul: BulbulService,
    private readonly embeddings: SarvamEmbeddingsService,
    private readonly storage: StorageService,
    private readonly configService: ConfigService,
    @Optional() @Inject(CacheService) private readonly cache?: CacheService,
    @Optional() @Inject(SarvamLlmService) private readonly llm?: SarvamLlmService,
    @Optional() @Inject(EmotionAnalysisService) private readonly emotionAnalysis?: EmotionAnalysisService,
  ) {}

  async generateSegmentNarration(
    userId: string,
    bookId: string,
    input: GenerateNarrationInput,
  ): Promise<NarrationSegmentResult> {
    this.prisma.ensureConfigured();

    const [book, textSegment, userPrefs, explicitNarrator] = await Promise.all([
      this.prisma.book.findFirst({
        where: buildReadableBookWhere(userId, bookId),
        select: { id: true, title: true, userId: true, language: true },
      }),
      this.prisma.textSegment.findFirst({
        where: { id: input.textSegmentId, bookId },
      }),
      this.prisma.userPreference.findUnique({
        where: { userId },
        select: { narratorId: true, narrationSpeed: true },
      }),
      input.narratorId
        ? this.prisma.narrator.findUnique({
            where: { id: input.narratorId },
          })
        : Promise.resolve(null),
    ]);

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    if (!textSegment) {
      throw new NotFoundException({
        code: 'TEXT_SEGMENT_NOT_FOUND',
        message: 'Text segment does not belong to this book.',
      });
    }

    const targetNarratorId = input.narratorId ?? userPrefs?.narratorId ?? DEFAULT_NARRATOR_ID;
    let narrator =
      explicitNarrator ??
      (await this.prisma.narrator.findUnique({
        where: { id: targetNarratorId },
      }));

    if (!narrator || !narrator.isActive) {
      throw new NotFoundException({
        code: 'NARRATOR_NOT_FOUND',
        message: 'Selected narrator is unavailable.',
      });
    }

    const bookLanguage = book.language || 'en-IN';
    const bookLangPrefix = bookLanguage.toLowerCase().split('-')[0];
    const requestedLang = input.language?.trim();
    const requestedLangPrefix = requestedLang?.toLowerCase().split('-')[0];

    let translationText: string | null = null;
    let targetLanguage = bookLanguage;

    if (requestedLang && requestedLangPrefix && requestedLangPrefix !== bookLangPrefix) {
      const translatedRow = await this.prisma.translation?.findFirst({
        where: {
          textSegmentId: textSegment.id,
          targetLanguage: requestedLang,
        },
        select: { translatedText: true },
      });
      if (translatedRow?.translatedText?.trim()) {
        translationText = translatedRow.translatedText.trim();
        targetLanguage = requestedLang;
      }
    }

    const targetLangPrefix = targetLanguage.toLowerCase().split('-')[0];
    const narratorLangPrefix = (narrator.language || '').toLowerCase().split('-')[0];

    // If no explicit narrator was passed and the user's default narrator speaks a different
    // language than the active target language, prefer an active narrator matching it.
    if (!input.narratorId && narratorLangPrefix && narratorLangPrefix !== targetLangPrefix) {
      const compatible = await this.prisma.narrator.findFirst({
        where: { isActive: true, language: targetLanguage },
        orderBy: { createdAt: 'asc' },
      });
      if (compatible) {
        narrator = compatible;
      }
    }

    const model =
      input.model ?? this.configService.get<string>('SARVAM_TTS_MODEL') ?? 'bulbul:v4-flash';
    const effectiveText = translationText ?? textSegment.text;
    const speakableText = sanitizeTextForSpeech(effectiveText);
    if (!speakableText) {
      return {
        id: `skipped-${textSegment.id}`,
        bookId: book.id,
        chapterId: textSegment.chapterId ?? null,
        textSegmentId: textSegment.id,
        narratorId: narrator.id,
        provider: SARVAM_PROVIDER,
        model,
        generationStatus: 'SKIPPED',
        characterCount: 0,
        storageKey: null,
        audioUrl: null,
        streamUrl: null,
        expiresAt: null,
        cached: false,
        createdAt: new Date().toISOString(),
      };
    }
    const baseSpeed = input.speed ?? (userPrefs ? Number(userPrefs.narrationSpeed) : 1.0);
    const speedKey = baseSpeed.toFixed(2);
    const deliverySignature = `${targetLanguage}:${speedKey}:${EMOTION_ANALYSIS_VERSION}:expressive-v3`;

    const urlCacheKey = `narration:url:v3:${userId}:${textSegment.id}:${narrator.id}:${model}:${targetLanguage}:${speedKey}:${EMOTION_ANALYSIS_VERSION}`;
    const fastCached = await this.cache?.getJson<NarrationSegmentResult>(urlCacheKey);
    if (fastCached) {
      return {
        ...fastCached,
        cached: true,
      };
    }

    const sigKey = `narration:sig:v3:${textSegment.id}:${narrator.id}:${model}`;
    const [cachedSig, cached] = await Promise.all([
      this.cache?.getJson<{
        signature: string;
        emotion?: NarrationSegmentResult['emotion'];
        deliveryParams?: {
          pace: number;
          pitch: number;
          loudness: number;
          temperature: number;
        };
      }>(sigKey) ?? Promise.resolve(null),
      this.prisma.audioSegment.findUnique({
        where: {
          textSegmentId_narratorId_model: {
            textSegmentId: textSegment.id,
            narratorId: narrator.id,
            model,
          },
        },
      }),
    ]);

    const isFallbackStorageKey = Boolean(cached?.audioStorageKey?.includes('-fb.'));
    const isV3StorageKey = Boolean(
      cached?.audioStorageKey?.includes('-ev3.') && !isFallbackStorageKey,
    );
    const hasMatchingCachedSig = Boolean(
      cachedSig &&
        cachedSig.signature === deliverySignature &&
        cachedSig.emotion?.source !== 'fallback' &&
        cachedSig.deliveryParams !== undefined,
    );
    const signatureCompatible = cachedSig
      ? hasMatchingCachedSig
      : !this.cache || isV3StorageKey;

    if (
      cached &&
      cached.generationStatus === 'COMPLETED' &&
      cached.audioStorageKey &&
      signatureCompatible
    ) {
      this.storage.assertUserOwnsStorageKey(book.userId, cached.audioStorageKey);
      const signed = await this.storage.createSignedDownloadUrl({
        key: cached.audioStorageKey,
      });
      const hitResult = this.toResponse(cached, {
        audioUrl: signed.downloadUrl,
        expiresAt: signed.expiresAt,
        cached: true,
        ...(cachedSig?.emotion ? { emotion: cachedSig.emotion } : {}),
      });
      await this.cache?.setJson(urlCacheKey, hitResult, 720);
      if (cachedSig?.deliveryParams) {
        await this.cache?.setJson(
          sigKey,
          {
            signature: deliverySignature,
            ...(cachedSig.emotion ? { emotion: cachedSig.emotion } : {}),
            deliveryParams: cachedSig.deliveryParams,
          },
          86_400,
        );
      }
      return hitResult;
    }

    const existingInFlight = this.inFlightSegmentGenerations.get(urlCacheKey);
    if (existingInFlight) {
      return existingInFlight;
    }

    const generationPromise = (async (): Promise<NarrationSegmentResult> => {
      const activeRow = await this.prisma.audioSegment.upsert({
        where: {
          textSegmentId_narratorId_model: {
            textSegmentId: textSegment.id,
            narratorId: narrator.id,
            model,
          },
        },
        create: {
          bookId: book.id,
          chapterId: textSegment.chapterId,
          textSegmentId: textSegment.id,
          narratorId: narrator.id,
          provider: SARVAM_PROVIDER,
          model,
          characterCount: textSegment.characterCount,
          generationStatus: 'GENERATING',
        },
        update: {
          generationStatus: 'GENERATING',
          errorMessage: null,
        },
      });

      try {
        const emotionResult = await this.resolveSegmentEmotion(
          userId,
          book.id,
          book.title,
          { ...textSegment, text: effectiveText },
        );
        const delivery = mapEmotionToBulbulDelivery(
          effectiveText,
          emotionResult.analysis,
          baseSpeed,
        );

        const tts = await this.bulbul.synthesizeSpeech({
          text: delivery.preparedText,
          speaker: narrator.providerVoiceId,
          targetLanguageCode: targetLanguage,
          pace: delivery.pace,
          pitch: delivery.pitch,
          loudness: delivery.loudness,
          temperature: delivery.temperature,
          enablePreprocessing: delivery.enablePreprocessing,
          model,
          userId,
          bookId: book.id,
        });

        const audioIdSuffix = emotionResult.source === 'fallback' ? 'fb' : 'ev3';
        const uploaded = await this.storage.uploadAudioFile({
          userId: book.userId,
          bookId: book.id,
          audioId: `${activeRow.id}-${audioIdSuffix}`,
          body: tts.audioBuffer,
          contentType: tts.contentType,
          extension: 'mp3',
          upsert: true,
        });

        const completed = await this.prisma.audioSegment.update({
          where: { id: activeRow.id },
          data: {
            audioStorageKey: uploaded.storageKey,
            characterCount: tts.characterCount,
            generationStatus: 'COMPLETED',
            errorMessage: null,
          },
        });

        const signed = await this.storage.createSignedDownloadUrl({
          key: uploaded.storageKey,
        });

        const emotionMeta = {
          emotion: emotionResult.analysis.emotion,
          intensity: emotionResult.analysis.intensity,
          delivery: emotionResult.analysis.delivery,
          isDialogue: emotionResult.analysis.is_dialogue,
          speaker: emotionResult.analysis.speaker,
          source: emotionResult.source,
        };
        const createdResult = this.toResponse(completed, {
          audioUrl: signed.downloadUrl,
          expiresAt: signed.expiresAt,
          cached: false,
          emotion: emotionMeta,
        });
        const deliveryParams = {
          pace: delivery.pace,
          pitch: delivery.pitch,
          loudness: delivery.loudness,
          temperature: delivery.temperature,
        };
        await Promise.all([
          this.cache?.setJson(urlCacheKey, createdResult, 720),
          this.cache?.setJson(
            sigKey,
            { signature: deliverySignature, emotion: emotionMeta, deliveryParams },
            86_400,
          ),
        ]);
        return createdResult;
      } catch (error) {
        const errMessage = error instanceof Error ? error.message : 'TTS generation failed';
        await this.prisma.audioSegment
          .update({
            where: { id: activeRow.id },
            data: {
              generationStatus: 'FAILED',
              errorMessage: errMessage.slice(0, 1000),
            },
          })
          .catch((updateErr) => {
            this.logger.warn(
              `Failed updating audio segment status to FAILED: ${
                updateErr instanceof Error ? updateErr.message : String(updateErr)
              }`,
            );
          });
        throw error;
      }
    })();

    this.inFlightSegmentGenerations.set(urlCacheKey, generationPromise);
    try {
      return await generationPromise;
    } finally {
      this.inFlightSegmentGenerations.delete(urlCacheKey);
    }
  }

  async generateBatchNarration(
    userId: string,
    bookId: string,
    input: BatchNarrationInput,
  ): Promise<NarrationSegmentResult[]> {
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

    // Pre-analyze the batch in a single windowed Sarvam 105B call for continuity and cache warmth
    if (this.emotionAnalysis && typeof this.prisma.textSegment?.findMany === 'function') {
      try {
        const segRows = await this.prisma.textSegment.findMany({
          where: { bookId, id: { in: input.textSegmentIds } },
          orderBy: { segmentIndex: 'asc' },
          select: { id: true, segmentIndex: true, text: true },
        });
        if (segRows.length > 1) {
          await this.emotionAnalysis.analyzeSegmentBatch({
            bookId,
            segments: segRows,
            userId,
          });
        }
      } catch (err) {
        this.logger.warn(
          `Batch emotion pre-analysis skipped: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    const results: NarrationSegmentResult[] = [];
    for (const textSegmentId of input.textSegmentIds) {
      const item = await this.generateSegmentNarration(userId, bookId, {
        textSegmentId,
        narratorId: input.narratorId,
        model: input.model,
        speed: input.speed,
      });
      results.push(item);
    }
    return results;
  }

  private async resolveSegmentEmotion(
    userId: string,
    bookId: string,
    bookTitle: string | undefined,
    textSegment: { id: string; segmentIndex?: number; text: string },
  ): Promise<EmotionAnalysisResult> {
    if (!this.emotionAnalysis) {
      return {
        analysis: { ...DEFAULT_EMOTION_ANALYSIS },
        source: 'fallback',
        latencyMs: 0,
      };
    }

    const targetIdx = typeof textSegment.segmentIndex === 'number' ? textSegment.segmentIndex : 0;
    let previousSegments: SegmentContextItem[] = [];
    let lookaheadTargets: SegmentContextItem[] = [
      { id: textSegment.id, segmentIndex: targetIdx, text: textSegment.text },
    ];
    let nextSegments: SegmentContextItem[] = [];

    if (
      typeof textSegment.segmentIndex === 'number' &&
      typeof this.prisma.textSegment?.findMany === 'function'
    ) {
      try {
        const windowRows = await this.prisma.textSegment.findMany({
          where: {
            bookId,
            segmentIndex: {
              gte: Math.max(0, targetIdx - 2),
              lte: targetIdx + 4,
            },
          },
          orderBy: { segmentIndex: 'asc' },
          select: { id: true, segmentIndex: true, text: true },
        });

        if (windowRows.length > 0) {
          previousSegments = windowRows.filter((r) => r.segmentIndex < targetIdx);
          const forwardRows = windowRows.filter((r) => r.segmentIndex >= targetIdx);
          if (forwardRows.length > 1) {
            // Pre-analyze target + up to 3 lookahead segments in one LLM call
            lookaheadTargets = forwardRows.slice(0, 4);
            nextSegments = forwardRows.slice(4, 5);
          }
        }
      } catch (err) {
        this.logger.warn(
          `Failed loading context window for emotion analysis: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    if (lookaheadTargets.length > 1) {
      const batchResults = await this.emotionAnalysis.analyzeSegmentBatch({
        bookId,
        bookTitle,
        segments: lookaheadTargets,
        previousSegments,
        nextSegments,
        userId,
      });
      return (
        batchResults[0] ?? {
          analysis: { ...DEFAULT_EMOTION_ANALYSIS },
          source: 'fallback',
          latencyMs: 0,
        }
      );
    }

    return this.emotionAnalysis.analyzeSegment({
      bookId,
      bookTitle,
      target: lookaheadTargets[0],
      previousSegments,
      nextSegments,
      userId,
    });
  }

  async ingestBookSegments(
    userId: string,
    bookId: string,
    input: IngestBookSegmentsInput & { asyncEmbeddings?: boolean },
  ): Promise<IngestSegmentsResult> {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(userId, bookId),
      select: { id: true, title: true },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    // 1. Batch-create chapters
    const uniqueChapters = new Map<number, { title: string; startPage: number; endPage: number }>();
    for (const seg of input.segments) {
      if (!seg.chapterNumber) continue;
      const existing = uniqueChapters.get(seg.chapterNumber);
      const pageNum = seg.pageNumber ?? 1;
      if (!existing) {
        uniqueChapters.set(seg.chapterNumber, {
          title: seg.chapterTitle ?? `Chapter ${seg.chapterNumber}`,
          startPage: pageNum,
          endPage: pageNum,
        });
      } else {
        existing.startPage = Math.min(existing.startPage, pageNum);
        existing.endPage = Math.max(existing.endPage, pageNum);
      }
    }

    if (uniqueChapters.size > 0 && typeof this.prisma.chapter?.createMany === 'function') {
      await this.prisma.chapter.createMany({
        data: Array.from(uniqueChapters.entries()).map(([chapterNumber, meta]) => ({
          bookId: book.id,
          chapterNumber,
          title: meta.title,
          startPage: meta.startPage,
          endPage: meta.endPage,
        })),
        skipDuplicates: true,
      });
    }

    const chapterRows =
      uniqueChapters.size > 0 && typeof this.prisma.chapter?.findMany === 'function'
        ? await this.prisma.chapter.findMany({
            where: { bookId: book.id },
            select: { id: true, chapterNumber: true },
          })
        : [];
    const chapterIdByNumber = new Map(chapterRows.map((c) => [c.chapterNumber, c.id]));

    // 2. Batch-create pages
    const uniquePages = new Map<number, string>();
    for (const seg of input.segments) {
      if (seg.pageNumber && !uniquePages.has(seg.pageNumber)) {
        uniquePages.set(seg.pageNumber, seg.text);
      }
    }

    if (uniquePages.size > 0 && typeof this.prisma.page?.createMany === 'function') {
      await this.prisma.page.createMany({
        data: Array.from(uniquePages.entries()).map(([pageNumber, extractedText]) => ({
          bookId: book.id,
          pageNumber,
          extractedText,
        })),
        skipDuplicates: true,
      });
    }

    const pageRows =
      uniquePages.size > 0 && typeof this.prisma.page?.findMany === 'function'
        ? await this.prisma.page.findMany({
            where: { bookId: book.id },
            select: { id: true, pageNumber: true },
          })
        : [];
    const pageIdByNumber = new Map(pageRows.map((p) => [p.pageNumber, p.id]));

    // 3. Batch-insert text segments cleanly in one DB roundtrip per chunk
    if (typeof this.prisma.textSegment.createMany === 'function') {
      await this.prisma.textSegment.createMany({
        data: input.segments.map((seg) => ({
          bookId: book.id,
          chapterId: seg.chapterNumber ? (chapterIdByNumber.get(seg.chapterNumber) ?? null) : null,
          pageId: seg.pageNumber ? (pageIdByNumber.get(seg.pageNumber) ?? null) : null,
          segmentIndex: seg.segmentIndex,
          text: seg.text,
          wordCount: seg.text.split(/\s+/).filter(Boolean).length,
          characterCount: seg.text.length,
        })),
        skipDuplicates: true,
      });
    }

    // 3b. Re-link existing segments to updated chapter IDs when re-processing an existing book.
    // Preserves segment IDs (and existing audio/progress/embedding links) while fixing chapter boundaries.
    if (
      chapterIdByNumber.size > 0 &&
      typeof this.prisma.textSegment.updateMany === 'function'
    ) {
      const indicesByChapterId = new Map<string, number[]>();
      for (const seg of input.segments) {
        if (!seg.chapterNumber) continue;
        const targetChapterId = chapterIdByNumber.get(seg.chapterNumber);
        if (!targetChapterId) continue;
        const list = indicesByChapterId.get(targetChapterId);
        if (list) {
          list.push(seg.segmentIndex);
        } else {
          indicesByChapterId.set(targetChapterId, [seg.segmentIndex]);
        }
      }

      for (const [targetChapterId, segmentIndices] of indicesByChapterId.entries()) {
        await this.prisma.textSegment.updateMany({
          where: {
            bookId: book.id,
            segmentIndex: { in: segmentIndices },
            OR: [{ chapterId: null }, { chapterId: { not: targetChapterId } }],
          },
          data: { chapterId: targetChapterId },
        });
      }
    }

    const savedRows = await this.prisma.textSegment.findMany({
      where: {
        bookId: book.id,
        segmentIndex: { in: input.segments.map((s) => s.segmentIndex) },
      },
      orderBy: { segmentIndex: 'asc' },
      select: { id: true, chapterId: true, text: true },
    });

    let embeddingsGenerated = 0;
    if (input.generateEmbeddings && savedRows.length > 0) {
      if (input.asyncEmbeddings) {
        void this.indexSegmentsInBackground(userId, book.id, book.title, savedRows).catch((err) => {
          this.logger.warn(
            `Background embedding generation failed for book ${book.id}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        });
      } else {
        embeddingsGenerated = await this.indexSegmentsInBackground(
          userId,
          book.id,
          book.title,
          savedRows,
        );
      }
    }

    await this.cache?.deleteByPrefix(`book:${userId}:`);

    return {
      bookId: book.id,
      segmentsSaved: savedRows.length,
      embeddingsGenerated,
    };
  }

  async indexSegmentsInBackground(
    userId: string,
    bookId: string,
    bookTitle: string,
    segments: Array<{ id: string; chapterId: string | null; text: string }>,
  ): Promise<number> {
    const batchSize = 16;
    let totalIndexed = 0;

    for (let i = 0; i < segments.length; i += batchSize) {
      const slice = segments.slice(i, i + batchSize);
      const batchRes = await this.embeddings.generateEmbeddingsBatch({
        texts: slice.map((s) => s.text),
        title: bookTitle,
        userId,
        bookId,
      });

      await Promise.all(
        slice.map((seg, idx) => {
          const vectorLiteral = toPgVectorLiteral(batchRes.embeddings[idx]);
          return this.prisma.$executeRaw`
            INSERT INTO book_embeddings (id, book_id, chapter_id, text_segment_id, embedding, embedding_model)
            VALUES (gen_random_uuid(), ${bookId}::uuid, ${seg.chapterId}::uuid, ${seg.id}::uuid, ${vectorLiteral}::vector, ${batchRes.model})
            ON CONFLICT (text_segment_id, embedding_model)
            DO UPDATE SET embedding = EXCLUDED.embedding
          `;
        }),
      );

      totalIndexed += slice.length;
    }

    return totalIndexed;
  }

  async listBookChapters(userId: string, bookId: string) {
    this.prisma.ensureConfigured();

    const cacheKey = `book:${userId}:chapters:${bookId}`;
    const cachedChapters = await this.cache?.getJson<
      Array<{
        id: string;
        bookId: string;
        title: string;
        chapterNumber: number;
        startPage: number;
        endPage: number;
        startSegmentId: string | null;
        endSegmentId: string | null;
      }>
    >(cacheKey);
    if (cachedChapters) {
      return cachedChapters;
    }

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

    const chapters = await this.prisma.chapter.findMany({
      where: { bookId: book.id },
      orderBy: { chapterNumber: 'asc' },
    });

    const formatted = chapters.map((ch) => ({
      id: ch.id,
      bookId: ch.bookId,
      title: ch.title,
      chapterNumber: ch.chapterNumber,
      startPage: ch.startPage,
      endPage: ch.endPage,
      startSegmentId: ch.startSegmentId,
      endSegmentId: ch.endSegmentId,
    }));

    await this.cache?.setJson(cacheKey, formatted, 300);
    return formatted;
  }

  async listBookSegments(userId: string, bookId: string, chapterId?: string) {
    this.prisma.ensureConfigured();

    const cacheKey = `book:${userId}:segments:${bookId}:${chapterId ?? 'all'}`;
    const cachedSegments = await this.cache?.getJson<
      Array<{
        id: string;
        bookId: string;
        chapterId: string | null;
        chapterTitle: string;
        chapterNumber: number;
        pageNumber: number;
        segmentIndex: number;
        text: string;
        wordCount: number;
        characterCount: number;
      }>
    >(cacheKey);
    if (cachedSegments) {
      return cachedSegments;
    }

    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(userId, bookId),
      select: { id: true, title: true },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    const rows = await this.prisma.textSegment.findMany({
      where: {
        bookId: book.id,
        ...(chapterId ? { chapterId } : {}),
      },
      orderBy: { segmentIndex: 'asc' },
      include: {
        chapter: { select: { title: true, chapterNumber: true } },
        page: { select: { pageNumber: true } },
      },
    });

    const cleanedSegments = rows
      .map((seg) => {
        const cleanedText = cleanBlockText(seg.text);
        if (!cleanedText || cleanedText.includes('data:image/')) {
          return null;
        }
        return {
          id: seg.id,
          bookId: seg.bookId,
          chapterId: seg.chapterId,
          chapterTitle: cleanBlockText(seg.chapter?.title ?? book.title) || book.title,
          chapterNumber: seg.chapter?.chapterNumber ?? 1,
          pageNumber: seg.page?.pageNumber ?? 1,
          segmentIndex: seg.segmentIndex,
          text: cleanedText,
          wordCount: seg.wordCount,
          characterCount: cleanedText.length,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    await this.cache?.setJson(cacheKey, cleanedSegments, 300);
    return cleanedSegments;
  }

  async explainSegmentForListening(
    userId: string,
    bookId: string,
    segmentId: string,
    narratorId?: string,
  ): Promise<{
    segmentId: string;
    explanation: string;
    audioUrl: string | null;
    narratorName: string | null;
  }> {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(userId, bookId),
      select: { id: true, title: true, language: true },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    const segment = await this.prisma.textSegment.findFirst({
      where: { id: segmentId, bookId: book.id },
      select: { id: true, text: true },
    });

    if (!segment) {
      throw new NotFoundException({
        code: 'TEXT_SEGMENT_NOT_FOUND',
        message: 'Text segment not found.',
      });
    }

    if (!this.llm) {
      throw new NotFoundException({
        code: 'LLM_UNAVAILABLE',
        message: 'Sarvam 105B service is not available.',
      });
    }

    const completion = await this.llm.generateCompletion({
      userId,
      bookId: book.id,
      temperature: 0.4,
      maxTokens: 700,
      reasoningEffort: 'none',
      messages: [
        {
          role: 'system',
          content:
            `You are Reamora's AI listening assistant explaining a passage from "${book.title}". ` +
            'Rewrite and clarify the passage into smooth, warm, easy-to-understand spoken prose (3 to 5 clear sentences). ' +
            'Do NOT use markdown headers, bullet points, asterisks, URLs, or symbol formatting because this text will be read aloud naturally.',
        },
        {
          role: 'user',
          content: cleanBlockText(segment.text) || segment.text,
        },
      ],
    });

    const narrator = await this.prisma.narrator.findUnique({
      where: { id: narratorId ?? DEFAULT_NARRATOR_ID },
    });

    let audioUrl: string | null = null;
    if (narrator) {
      const tts = await this.bulbul.synthesizeSpeech({
        text: completion.content.slice(0, 2400),
        speaker: narrator.providerVoiceId,
        targetLanguageCode: narrator.language || book.language,
        userId,
        bookId: book.id,
      });

      const uploaded = await this.storage.uploadAudioFile({
        userId,
        bookId: book.id,
        audioId: `explain-${segment.id}-${narrator.id}`,
        body: tts.audioBuffer,
        contentType: tts.contentType,
        extension: 'mp3',
        upsert: true,
      });

      const signed = await this.storage.createSignedDownloadUrl({
        key: uploaded.storageKey,
      });
      audioUrl = signed.downloadUrl;
    }

    return {
      segmentId: segment.id,
      explanation: completion.content,
      audioUrl,
      narratorName: narrator?.name ?? null,
    };
  }

  private toResponse(
    row: AudioSegment,
    extra: {
      audioUrl: string | null;
      expiresAt: string | null;
      cached: boolean;
      emotion?: NarrationSegmentResult['emotion'];
    },
  ): NarrationSegmentResult {
    return {
      id: row.id,
      bookId: row.bookId,
      chapterId: row.chapterId,
      textSegmentId: row.textSegmentId,
      narratorId: row.narratorId,
      provider: row.provider,
      model: row.model,
      generationStatus: row.generationStatus,
      characterCount: row.characterCount,
      storageKey: row.audioStorageKey,
      audioUrl: extra.audioUrl,
      streamUrl:
        row.generationStatus === 'COMPLETED' && row.audioStorageKey
          ? `/api/v1/audio/${row.id}/stream`
          : null,
      expiresAt: extra.expiresAt,
      cached: extra.cached,
      ...(extra.emotion ? { emotion: extra.emotion } : {}),
      createdAt: row.createdAt.toISOString(),
    };
  }
}
