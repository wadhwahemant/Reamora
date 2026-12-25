import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AudioSegment } from '../generated/prisma/client.js';
import { DEFAULT_NARRATOR_ID } from '../narrators/narrators.seed.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BulbulService } from '../sarvam/bulbul/bulbul.service.js';
import {
  SarvamEmbeddingsService,
  toPgVectorLiteral,
} from '../sarvam/embeddings/sarvam-embeddings.service.js';
import { SARVAM_PROVIDER } from '../sarvam/sarvam.types.js';
import { StorageService } from '../storage/storage.service.js';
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

  constructor(
    private readonly prisma: PrismaService,
    private readonly bulbul: BulbulService,
    private readonly embeddings: SarvamEmbeddingsService,
    private readonly storage: StorageService,
    private readonly configService: ConfigService,
  ) {}

  async generateSegmentNarration(
    userId: string,
    bookId: string,
    input: GenerateNarrationInput,
  ): Promise<NarrationSegmentResult> {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: { id: bookId, userId, isDeleted: false },
      select: { id: true, userId: true, language: true },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    const textSegment = await this.prisma.textSegment.findFirst({
      where: { id: input.textSegmentId, bookId },
    });

    if (!textSegment) {
      throw new NotFoundException({
        code: 'TEXT_SEGMENT_NOT_FOUND',
        message: 'Text segment does not belong to this book.',
      });
    }

    const userPrefs = await this.prisma.userPreference.findUnique({
      where: { userId },
      select: { narratorId: true, narrationSpeed: true },
    });

    const targetNarratorId = input.narratorId ?? userPrefs?.narratorId ?? DEFAULT_NARRATOR_ID;
    const narrator = await this.prisma.narrator.findUnique({
      where: { id: targetNarratorId },
    });

    if (!narrator || !narrator.isActive) {
      throw new NotFoundException({
        code: 'NARRATOR_NOT_FOUND',
        message: 'Selected narrator is unavailable.',
      });
    }

    const model =
      input.model ?? this.configService.get<string>('SARVAM_TTS_MODEL') ?? 'bulbul:v4-flash';

    const cached = await this.prisma.audioSegment.findUnique({
      where: {
        textSegmentId_narratorId_model: {
          textSegmentId: textSegment.id,
          narratorId: narrator.id,
          model,
        },
      },
    });

    if (cached && cached.generationStatus === 'COMPLETED' && cached.audioStorageKey) {
      this.storage.assertUserOwnsStorageKey(userId, cached.audioStorageKey);
      const signed = await this.storage.createSignedDownloadUrl({
        key: cached.audioStorageKey,
      });
      return this.toResponse(cached, {
        audioUrl: signed.downloadUrl,
        expiresAt: signed.expiresAt,
        cached: true,
      });
    }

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
      const pace = input.speed ?? (userPrefs ? Number(userPrefs.narrationSpeed) : 1.0);
      const tts = await this.bulbul.synthesizeSpeech({
        text: textSegment.text,
        speaker: narrator.providerVoiceId,
        targetLanguageCode: narrator.language || book.language,
        pace,
        model,
        userId,
        bookId: book.id,
      });

      const uploaded = await this.storage.uploadAudioFile({
        userId,
        bookId: book.id,
        audioId: activeRow.id,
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

      return this.toResponse(completed, {
        audioUrl: signed.downloadUrl,
        expiresAt: signed.expiresAt,
        cached: false,
      });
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
  }

  async generateBatchNarration(
    userId: string,
    bookId: string,
    input: BatchNarrationInput,
  ): Promise<NarrationSegmentResult[]> {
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

  async ingestBookSegments(
    userId: string,
    bookId: string,
    input: IngestBookSegmentsInput,
  ): Promise<IngestSegmentsResult> {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: { id: bookId, userId, isDeleted: false },
      select: { id: true, title: true },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    const chapterCache = new Map<number, string>();
    const pageCache = new Map<number, string>();
    const savedSegmentIds: Array<{ id: string; chapterId: string | null; text: string }> = [];

    for (const seg of input.segments) {
      let chapterId: string | null = null;
      if (seg.chapterNumber) {
        const cachedChapterId = chapterCache.get(seg.chapterNumber);
        if (cachedChapterId) {
          chapterId = cachedChapterId;
        } else {
          const ch = await this.prisma.chapter.upsert({
            where: {
              bookId_chapterNumber: {
                bookId: book.id,
                chapterNumber: seg.chapterNumber,
              },
            },
            create: {
              bookId: book.id,
              chapterNumber: seg.chapterNumber,
              title: seg.chapterTitle ?? `Chapter ${seg.chapterNumber}`,
              startPage: seg.pageNumber ?? 1,
              endPage: seg.pageNumber ?? 1,
            },
            update: seg.chapterTitle ? { title: seg.chapterTitle } : {},
            select: { id: true },
          });
          chapterCache.set(seg.chapterNumber, ch.id);
          chapterId = ch.id;
        }
      }

      let pageId: string | null = null;
      if (seg.pageNumber) {
        const cachedPageId = pageCache.get(seg.pageNumber);
        if (cachedPageId) {
          pageId = cachedPageId;
        } else {
          const pg = await this.prisma.page.upsert({
            where: {
              bookId_pageNumber: {
                bookId: book.id,
                pageNumber: seg.pageNumber,
              },
            },
            create: {
              bookId: book.id,
              pageNumber: seg.pageNumber,
              extractedText: seg.text,
            },
            update: {},
            select: { id: true },
          });
          pageCache.set(seg.pageNumber, pg.id);
          pageId = pg.id;
        }
      }

      const wordCount = seg.text.split(/\s+/).filter(Boolean).length;
      const savedSeg = await this.prisma.textSegment.upsert({
        where: {
          bookId_segmentIndex: {
            bookId: book.id,
            segmentIndex: seg.segmentIndex,
          },
        },
        create: {
          bookId: book.id,
          chapterId,
          pageId,
          segmentIndex: seg.segmentIndex,
          text: seg.text,
          wordCount,
          characterCount: seg.text.length,
        },
        update: {
          chapterId,
          pageId,
          text: seg.text,
          wordCount,
          characterCount: seg.text.length,
        },
        select: { id: true, chapterId: true, text: true },
      });

      savedSegmentIds.push(savedSeg);
    }

    let embeddingsGenerated = 0;
    if (input.generateEmbeddings) {
      for (const seg of savedSegmentIds) {
        const emb = await this.embeddings.generateEmbedding({
          text: seg.text,
          title: book.title,
          isQuery: false,
          userId,
          bookId: book.id,
        });
        const vectorLiteral = toPgVectorLiteral(emb.embedding);
        await this.prisma.$executeRaw`
          INSERT INTO book_embeddings (id, book_id, chapter_id, text_segment_id, embedding, embedding_model)
          VALUES (gen_random_uuid(), ${book.id}::uuid, ${seg.chapterId}::uuid, ${seg.id}::uuid, ${vectorLiteral}::vector, ${emb.model})
          ON CONFLICT (text_segment_id, embedding_model)
          DO UPDATE SET embedding = EXCLUDED.embedding
        `;
        embeddingsGenerated += 1;
      }
    }

    return {
      bookId: book.id,
      segmentsSaved: savedSegmentIds.length,
      embeddingsGenerated,
    };
  }

  async listBookChapters(userId: string, bookId: string) {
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

    const chapters = await this.prisma.chapter.findMany({
      where: { bookId: book.id },
      orderBy: { chapterNumber: 'asc' },
    });

    return chapters.map((ch) => ({
      id: ch.id,
      bookId: ch.bookId,
      title: ch.title,
      chapterNumber: ch.chapterNumber,
      startPage: ch.startPage,
      endPage: ch.endPage,
      startSegmentId: ch.startSegmentId,
      endSegmentId: ch.endSegmentId,
    }));
  }

  async listBookSegments(userId: string, bookId: string, chapterId?: string) {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: { id: bookId, userId, isDeleted: false },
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

    return rows.map((seg) => ({
      id: seg.id,
      bookId: seg.bookId,
      chapterId: seg.chapterId,
      chapterTitle: seg.chapter?.title ?? book.title,
      chapterNumber: seg.chapter?.chapterNumber ?? 1,
      pageNumber: seg.page?.pageNumber ?? 1,
      segmentIndex: seg.segmentIndex,
      text: seg.text,
      wordCount: seg.wordCount,
      characterCount: seg.characterCount,
    }));
  }

  private toResponse(
    row: AudioSegment,
    extra: { audioUrl: string | null; expiresAt: string | null; cached: boolean },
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
      createdAt: row.createdAt.toISOString(),
    };
  }
}
