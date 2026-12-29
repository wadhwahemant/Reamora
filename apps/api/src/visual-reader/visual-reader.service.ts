import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import {
  BadRequestException,
  HttpException,
  InternalServerErrorException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  StreamableFile,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { buildReadableBookWhere } from '../books/book-access.util.js';
import type { EnvConfig } from '../config/env.schema.js';
import { cleanBlockText } from '../doc-ai/markdown-parser.util.js';
import type {
  Prisma,
  VisualCharacterReference,
  VisualScene,
  VisualSession,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SarvamLlmService } from '../sarvam/llm/sarvam-llm.service.js';
import { StorageService } from '../storage/storage.service.js';
import {
  detectImageFormatFromBytes,
  GeminiImageService,
  type GeminiReferenceImageInput,
} from './gemini-image.service.js';
import { CloudflareImageError, CloudflareImageService } from './cloudflare-image.service.js';
import {
  buildCharacterPortraitPrompt,
  buildChapterAnalysisMessages,
  buildExpandScenesMessages,
  buildSceneIllustrationPrompt,
  extractAndValidateChapterAnalysisJson,
  type ScenePromptCharacterInput,
} from './visual-prompt-builder.js';
import { VisualReaderRateLimiterService } from './visual-reader-rate-limiter.service.js';
import {
  type AnalyzeChapterRequestInput,
  type ExpandSessionScenesInput,
  type GenerateCharacterReferenceInput,
  type GenerateSceneImageInput,
  type GetVisualContextQuery,
  isEducationalOrNonFictionBook,
  MAX_SCENES_PER_CHAPTER,
  slugifyCharacterKey,
  type UpdateSessionStyleInput,
  VISUAL_READER_AI_NOTICE,
  type VisualArtStyleValue,
  type VisualAspectRatioValue,
  type VisualCharacterReferenceDto,
  type VisualReaderContextResponse,
  type VisualSceneDto,
  type VisualSessionDto,
} from './visual-reader.schemas.js';

type VisualSessionWithRelations = VisualSession & {
  scenes: VisualScene[];
  sessionCharacters: Array<{
    roleInChapter: string | null;
    sortOrder: number;
    characterRef: VisualCharacterReference;
  }>;
};

interface ResolvedChapterData {
  chapterId: string | null;
  chapterNumber: number;
  chapterTitle: string;
  chapterText: string;
  wordCount: number;
  summaryPreview: string;
  previousChapterContext: string | null;
  sourceSegments: Array<{ id: string; text: string }>;
}

export function deriveContiguousSceneSegmentIds(
  scenes: Array<{ scene_number: number; end_segment_index: number }>,
  sourceSegments: Array<{ id: string }>,
): Map<number, string[]> {
  const result = new Map<number, string[]>();
  let previousEnd = -1;

  for (let index = 1; index < scenes.length; index += 1) {
    if (scenes[index].scene_number <= scenes[index - 1].scene_number) {
      throw new BadRequestException({
        code: 'CHAPTER_ANALYSIS_OUT_OF_ORDER_SCENES',
        message: 'Chapter analysis returned scenes out of chronological order. Please retry.',
      });
    }
  }

  for (const scene of scenes) {
    const end = scene.end_segment_index;
    const start = previousEnd + 1;
    if (!Number.isInteger(end) || end < 0 || end >= sourceSegments.length) {
      throw new BadRequestException({ code: 'CHAPTER_ANALYSIS_INVALID_SOURCE_SEGMENT_INDEX', message: `Chapter analysis returned out-of-range end_segment_index for scene ${scene.scene_number}: ${end}. Please retry.` });
    }
    if (end <= previousEnd) {
      throw new BadRequestException({ code: 'CHAPTER_ANALYSIS_NON_INCREASING_SOURCE_SEGMENT_INDEX', message: `Chapter analysis returned a non-increasing end_segment_index for scene ${scene.scene_number}: ${end} after ${previousEnd}. Please retry.` });
    }
    result.set(scene.scene_number, sourceSegments.slice(start, end + 1).map((segment) => segment.id));
    previousEnd = end;
  }
  if (scenes.length === 0 || previousEnd !== sourceSegments.length - 1) {
    throw new BadRequestException({ code: 'CHAPTER_ANALYSIS_INCOMPLETE_SOURCE_COVERAGE', message: 'Chapter analysis did not cover the complete selected chapter text. Please retry.' });
  }
  return result;
}

function resolveExtensionFromKey(key: string): { ext: string; mimeType: string } {
  const lower = key.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
    return { ext: 'jpg', mimeType: 'image/jpeg' };
  }
  if (lower.endsWith('.webp')) {
    return { ext: 'webp', mimeType: 'image/webp' };
  }
  return { ext: 'png', mimeType: 'image/png' };
}

function sanitizeDownloadBase(raw: string, fallback: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || fallback;
}

@Injectable()
export class VisualReaderService {
  private readonly logger = new Logger(VisualReaderService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly sarvamLlm: SarvamLlmService,
    private readonly geminiImage: GeminiImageService,
    private readonly rateLimiter: VisualReaderRateLimiterService,
    @Optional() private readonly configService?: ConfigService<EnvConfig, true>,
    @Optional() private readonly cloudflareImage?: CloudflareImageService,
  ) {}

  private getMaxCharacterRefsPerChapter(): number {
    return (
      this.configService?.get('VISUAL_READER_MAX_CHARACTER_REFS_PER_CHAPTER', { infer: true }) ?? 3
    );
  }

  private async resolveAccessibleBook(
    userId: string,
    bookId: string,
    options?: { isAdmin?: boolean },
  ) {
    this.prisma.ensureConfigured();
    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(userId, bookId, options),
      select: {
        id: true,
        userId: true,
        title: true,
        author: true,
        genre: true,
        licenseInfo: true,
        source: true,
        catalogueStatus: true,
        accessTier: true,
        coverUrl: true,
      },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'The requested book was not found or is not accessible.',
      });
    }

    return book;
  }

  private async resolveChapterData(
    bookId: string,
    bookTitle: string,
    query: { chapterId?: string; chapterNumber?: number; chapterTitle?: string },
  ): Promise<ResolvedChapterData> {
    let chapter = query.chapterId
      ? await this.prisma.chapter.findFirst({
          where: { id: query.chapterId, bookId },
        })
      : query.chapterNumber !== undefined
        ? await this.prisma.chapter.findFirst({
            where: { bookId, chapterNumber: query.chapterNumber },
          })
        : null;

    if (!chapter && !query.chapterId && query.chapterNumber === undefined) {
      chapter = await this.prisma.chapter.findFirst({
        where: { bookId },
        orderBy: { chapterNumber: 'asc' },
      });
    }

    let rawSegments: Array<{ id: string; text: string; segmentIndex: number }> = [];
    const targetChapterNumber = chapter?.chapterNumber ?? query.chapterNumber ?? 1;
    const targetChapterTitle =
      cleanBlockText(chapter?.title ?? query.chapterTitle ?? '') ||
      `Chapter ${targetChapterNumber}`;

    if (chapter) {
      rawSegments = await this.prisma.textSegment.findMany({
        where: { bookId, chapterId: chapter.id },
        orderBy: { segmentIndex: 'asc' },
        select: { id: true, text: true, segmentIndex: true },
      });

      if (rawSegments.length === 0 && chapter.startPage <= chapter.endPage) {
        rawSegments = await this.prisma.textSegment.findMany({
          where: {
            bookId,
            page: {
              pageNumber: {
                gte: chapter.startPage,
                lte: chapter.endPage,
              },
            },
          },
          orderBy: { segmentIndex: 'asc' },
          select: { id: true, text: true, segmentIndex: true },
        });
      }
    } else {
      rawSegments = await this.prisma.textSegment.findMany({
        where: { bookId },
        orderBy: { segmentIndex: 'asc' },
        take: 140,
        select: { id: true, text: true, segmentIndex: true },
      });
    }

    const cleanedParagraphs = rawSegments
      .map((seg) => cleanBlockText(seg.text))
      .filter((text) => Boolean(text && !text.includes('data:image/')));

    const chapterText = cleanedParagraphs.join('\n\n').trim();
    const sourceSegments = rawSegments
      .map((seg) => ({ id: seg.id, text: cleanBlockText(seg.text) }))
      .filter((seg) => Boolean(seg.text && !seg.text.includes('data:image/')));
    const wordCount = chapterText
      ? chapterText.split(/\s+/).filter(Boolean).length
      : 0;
    const summaryPreview =
      chapterText.slice(0, 320).trim() + (chapterText.length > 320 ? '...' : '');

    let previousChapterContext: string | null = null;
    if (targetChapterNumber > 1) {
      const prevChapter = await this.prisma.chapter.findFirst({
        where: { bookId, chapterNumber: targetChapterNumber - 1 },
        select: { id: true, title: true },
      });
      if (prevChapter) {
        const prevSegs = await this.prisma.textSegment.findMany({
          where: { bookId, chapterId: prevChapter.id },
          orderBy: { segmentIndex: 'desc' },
          take: 4,
          select: { text: true },
        });
        const prevTail = prevSegs
          .reverse()
          .map((s) => cleanBlockText(s.text))
          .filter(Boolean)
          .join(' ')
          .slice(0, 1000)
          .trim();
        if (prevTail) {
          previousChapterContext = `Preceding chapter "${prevChapter.title}": ${prevTail}`;
        }
      }
    }

    return {
      chapterId: chapter?.id ?? null,
      chapterNumber: targetChapterNumber,
      chapterTitle: targetChapterTitle || bookTitle,
      chapterText,
      wordCount,
      summaryPreview,
      previousChapterContext,
      sourceSegments,
    };
  }

  private async resolveSignedAssetUrl(storageKey: string | null): Promise<string | null> {
    if (!storageKey) return null;
    if (storageKey.startsWith('http://') || storageKey.startsWith('https://')) {
      return storageKey;
    }
    if (!this.storage.isConfigured()) {
      return null;
    }
    try {
      const signed = await this.storage.createSignedDownloadUrl({ key: storageKey });
      return signed.downloadUrl;
    } catch (err) {
      this.logger.warn(
        `Unable to sign visual asset URL: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
  }

  private async toCharacterDto(
    ref: VisualCharacterReference,
    roleInChapter: string | null = null,
  ): Promise<VisualCharacterReferenceDto> {
    return {
      id: ref.id,
      bookId: ref.bookId,
      characterKey: ref.characterKey,
      name: ref.name,
      appearance: ref.appearance,
      facialStructure: ref.facialStructure,
      complexion: ref.complexion,
      hair: ref.hair,
      approximateAge: ref.approximateAge,
      clothing: ref.clothing,
      bodyProportions: ref.bodyProportions,
      distinctiveFeatures: ref.distinctiveFeatures,
      accessories: ref.accessories,
      roleInChapter,
      artStyle: ref.artStyle,
      isMajorCharacter: ref.isMajorCharacter,
      generationStatus: ref.generationStatus,
      generationModel: ref.generationModel,
      imageUrl: await this.resolveSignedAssetUrl(ref.imageStorageKey),
      errorMessage: ref.errorMessage,
      createdAt: ref.createdAt.toISOString(),
      updatedAt: ref.updatedAt.toISOString(),
    };
  }

  private async toSceneDto(bookId: string, scene: VisualScene): Promise<VisualSceneDto> {
    return {
      id: scene.id,
      sessionId: scene.sessionId,
      sceneNumber: scene.sceneNumber,
      title: scene.title,
      description: scene.description,
      sourceContext: scene.sourceContext,
      sourceSegmentIds: scene.sourceSegmentIds,
      locationId: scene.locationId,
      locationName: scene.locationName,
      locationDescription: scene.locationDescription,
      characterKeys: scene.characterKeys,
      characterNames: scene.characterNames,
      cameraDirection: scene.cameraDirection,
      lighting: scene.lighting,
      composition: scene.composition,
      aspectRatio: scene.aspectRatio === '2:3' ? '2:3' : '16:9',
      imageSize: scene.imageSize === '2K' ? '2K' : '1K',
      artStyleOverride: scene.artStyleOverride,
      generationModel: scene.generationModel,
      generationStatus: scene.generationStatus,
      imageUrl: await this.resolveSignedAssetUrl(scene.imageStorageKey),
      downloadPath: `/books/${bookId}/visual-reader/scenes/${scene.id}/download`,
      isSaved: scene.isSaved,
      savedAt: scene.savedAt ? scene.savedAt.toISOString() : null,
      errorMessage: scene.errorMessage,
      createdAt: scene.createdAt.toISOString(),
      updatedAt: scene.updatedAt.toISOString(),
    };
  }

  private async toSessionDto(session: VisualSessionWithRelations): Promise<VisualSessionDto> {
    const characters = await Promise.all(
      session.sessionCharacters
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((sc) => this.toCharacterDto(sc.characterRef, sc.roleInChapter)),
    );

    const scenes = await Promise.all(
      session.scenes
        .sort((a, b) => a.sceneNumber - b.sceneNumber)
        .map((scene) => this.toSceneDto(session.bookId, scene)),
    );

    return {
      id: session.id,
      bookId: session.bookId,
      chapterId: session.chapterId,
      chapterNumber: session.chapterNumber,
      chapterTitle: session.chapterTitle,
      artStyle: session.artStyle,
      sceneCount: session.sceneCount,
      maxScenesPerChapter: MAX_SCENES_PER_CHAPTER,
      resolution: session.resolution === 'RES_2K' ? '2K' : '1K',
      status: session.status,
      subjectType: session.subjectType,
      chapterSummary: session.chapterSummary,
      visualDirection:
        (session.visualDirectionJson as VisualSessionDto['visualDirection']) ?? null,
      locations: Array.isArray(session.locationsJson)
        ? (session.locationsJson as VisualSessionDto['locations'])
        : [],
      analysisModel: session.analysisModel,
      imageModel: session.imageModel,
      errorMessage: session.errorMessage,
      characters,
      scenes,
      aiNotice: VISUAL_READER_AI_NOTICE,
      createdAt: session.createdAt.toISOString(),
      updatedAt: session.updatedAt.toISOString(),
    };
  }

  private async loadFullSessionOrThrow(userId: string, bookId: string, sessionId: string) {
    const session = await this.prisma.visualSession.findFirst({
      where: { id: sessionId, userId, bookId },
      include: {
        scenes: { orderBy: { sceneNumber: 'asc' } },
        sessionCharacters: {
          orderBy: { sortOrder: 'asc' },
          include: { characterRef: true },
        },
      },
    });

    if (!session) {
      throw new NotFoundException({
        code: 'VISUAL_SESSION_NOT_FOUND',
        message: 'The requested Visual Reader session was not found.',
      });
    }

    return session;
  }

  async getContext(
    userId: string,
    bookId: string,
    query: GetVisualContextQuery,
    options?: { isAdmin?: boolean },
  ): Promise<VisualReaderContextResponse> {
    const book = await this.resolveAccessibleBook(userId, bookId, options);
    const chapter = await this.resolveChapterData(book.id, book.title, {
      chapterId: query.chapterId,
      chapterNumber: query.chapterNumber,
    });

    const chapterWhere: Prisma.VisualSessionWhereInput = chapter.chapterId
      ? {
          userId,
          bookId: book.id,
          OR: [{ chapterId: chapter.chapterId }, { chapterNumber: chapter.chapterNumber }],
        }
      : {
          userId,
          bookId: book.id,
          chapterNumber: chapter.chapterNumber,
        };

    const contextOperation = async <T>(name: string, operation: () => Promise<T>): Promise<T> => {
      try {
        return await operation();
      } catch (error) {
        this.logger.error(
          `Visual Reader context operation failed: ${name} (${error instanceof Error ? error.name : 'unknown'})`,
        );
        throw error;
      }
    };

    const [sessions, bookCharRefs, coverUrl, usage] = await Promise.all([
      contextOperation('visual sessions', () => this.prisma.visualSession.findMany({
        where: chapterWhere,
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          scenes: { orderBy: { sceneNumber: 'asc' } },
          sessionCharacters: {
            orderBy: { sortOrder: 'asc' },
            include: { characterRef: true },
          },
        },
      })),
      contextOperation('book character references', () => this.prisma.visualCharacterReference.findMany({
        where: { userId, bookId: book.id },
        orderBy: { updatedAt: 'desc' },
        take: 25,
      })),
      contextOperation('book cover signing', () => this.resolveSignedAssetUrl(book.coverUrl)),
      contextOperation('daily image usage', () => this.rateLimiter.getDailyUsageSummary(userId)),
    ]);

    const activeRaw = sessions[0] ?? null;

    return {
      book: {
        id: book.id,
        title: book.title,
        author: book.author,
        genre: book.genre,
        licenseInfo: book.licenseInfo,
        source: book.source,
        coverUrl,
      },
      chapter: {
        chapterId: chapter.chapterId,
        chapterNumber: chapter.chapterNumber,
        chapterTitle: chapter.chapterTitle,
        summaryPreview: chapter.summaryPreview,
        wordCount: chapter.wordCount,
        isNonFictionOrEducational: isEducationalOrNonFictionBook(
          book.genre,
          activeRaw?.subjectType,
        ),
      },
      activeSession: activeRaw ? await this.toSessionDto(activeRaw) : null,
      previousSessions: sessions.map((s) => ({
        id: s.id,
        artStyle: s.artStyle,
        sceneCount: s.sceneCount,
        completedScenes: s.scenes.filter((sc) => sc.generationStatus === 'COMPLETED').length,
        status: s.status,
        imageModel: s.imageModel,
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
      })),
      bookCharacters: await Promise.all(bookCharRefs.map((ref) => this.toCharacterDto(ref))),
      modelConfig: this.geminiImage.getModelConfigurationSummary(),
      usage: {
        ...usage,
        maxScenesPerChapter: MAX_SCENES_PER_CHAPTER,
      },
      aiNotice: VISUAL_READER_AI_NOTICE,
    };
  }

  async getSession(
    userId: string,
    bookId: string,
    sessionId: string,
    options?: { isAdmin?: boolean },
  ): Promise<VisualSessionDto> {
    await this.resolveAccessibleBook(userId, bookId, options);
    const session = await this.loadFullSessionOrThrow(userId, bookId, sessionId);
    return this.toSessionDto(session);
  }

  async analyzeChapter(
    userId: string,
    bookId: string,
    input: AnalyzeChapterRequestInput,
    options?: { isAdmin?: boolean },
  ): Promise<VisualSessionDto> {
    const book = await this.resolveAccessibleBook(userId, bookId, options);
    this.rateLimiter.checkRateLimit(userId);

    const chapter = await this.resolveChapterData(book.id, book.title, {
      chapterId: input.chapterId,
      chapterNumber: input.chapterNumber,
      chapterTitle: input.chapterTitle,
    });

    if (!chapter.chapterText || chapter.wordCount < 20) {
      throw new BadRequestException({
        code: 'CHAPTER_TEXT_EMPTY',
        message: 'This chapter does not have enough extracted story text to visualise.',
      });
    }

    if (input.idempotencyKey) {
      const existingByKey = await this.prisma.visualSession.findFirst({
        where: { userId, idempotencyKey: input.idempotencyKey },
        include: {
          scenes: { orderBy: { sceneNumber: 'asc' } },
          sessionCharacters: {
            orderBy: { sortOrder: 'asc' },
            include: { characterRef: true },
          },
        },
      });
      if (existingByKey) {
        return this.toSessionDto(existingByKey);
      }
    }

    const selectedModel = this.geminiImage.resolveRequestedModel({
      model: input.imageModel,
    });

    if (!input.forceNew) {
      const existingMatching = await this.prisma.visualSession.findFirst({
        where: {
          userId,
          bookId: book.id,
          ...(chapter.chapterId
            ? { chapterId: chapter.chapterId }
            : { chapterNumber: chapter.chapterNumber }),
          artStyle: input.artStyle,
          sceneCount: input.sceneCount,
          status: { in: ['READY_FOR_GENERATION', 'COMPLETED', 'PARTIAL'] },
        },
        orderBy: { createdAt: 'desc' },
        include: {
          scenes: { orderBy: { sceneNumber: 'asc' } },
          sessionCharacters: {
            orderBy: { sortOrder: 'asc' },
            include: { characterRef: true },
          },
        },
      });
      if (existingMatching) {
        return this.toSessionDto(existingMatching);
      }
    }

    const lockKey = `analyze:${userId}:${book.id}:${chapter.chapterId ?? chapter.chapterNumber}`;
    const releaseLock = this.rateLimiter.acquireJobLock(lockKey);

    try {
      const existingCharsForBook = await this.prisma.visualCharacterReference.findMany({
        where: { userId, bookId: book.id, artStyle: input.artStyle },
        orderBy: { updatedAt: 'desc' },
        take: 12,
      });

      const messages = buildChapterAnalysisMessages({
        bookTitle: book.title,
        bookAuthor: book.author,
        bookGenre: book.genre,
        chapterTitle: chapter.chapterTitle,
        chapterNumber: chapter.chapterNumber,
        chapterText: chapter.chapterText,
        sourceSegments: chapter.sourceSegments,
        previousChapterContext: chapter.previousChapterContext,
        existingCharacters: existingCharsForBook.map((c) => ({
          characterKey: c.characterKey,
          name: c.name,
          appearance: c.appearance,
          clothing: c.clothing,
          distinctiveFeatures: c.distinctiveFeatures,
        })),
        artStyle: input.artStyle,
        sceneCount: input.sceneCount,
      });

      const startedAt = Date.now();
      const completion = await this.sarvamLlm.generateCompletion({
        userId,
        bookId: book.id,
        temperature: 0.35,
        maxTokens: 3500,
        reasoningEffort: 'none',
        messages,
      });

      const analyzed = extractAndValidateChapterAnalysisJson(completion.content, {
        bookTitle: book.title,
        bookAuthor: book.author,
        chapterTitle: chapter.chapterTitle,
        expectedMinScenes: Math.min(3, input.sceneCount),
        expectedMaxScenes: input.sceneCount,
      });

      const derivedSceneSegmentIds = deriveContiguousSceneSegmentIds(analyzed.scenes, chapter.sourceSegments);

      const locationById = new Map(
        analyzed.locations.map((loc) => [loc.id || slugifyCharacterKey(loc.name), loc]),
      );

      const resolutionEnum = input.resolution === '2K' ? 'RES_2K' : 'RES_1K';
      const maxMajorRefs = this.getMaxCharacterRefsPerChapter();
      let majorCount = 0;

      const createdSessionId = await this.prisma.$transaction(async (tx) => {
        const session = await tx.visualSession.create({
          data: {
            userId,
            bookId: book.id,
            chapterId: chapter.chapterId,
            chapterNumber: chapter.chapterNumber,
            chapterTitle: analyzed.chapter.title || chapter.chapterTitle,
            artStyle: input.artStyle,
            sceneCount: analyzed.scenes.length,
            resolution: resolutionEnum,
            status: 'READY_FOR_GENERATION',
            subjectType: analyzed.chapter.subject_type,
            chapterSummary: analyzed.chapter.summary,
            visualDirectionJson: analyzed.visual_direction as unknown as Prisma.InputJsonValue,
            locationsJson: analyzed.locations.map((l) => ({
              id: l.id || slugifyCharacterKey(l.name),
              name: l.name,
              description: l.description,
            })) as unknown as Prisma.InputJsonValue,
            analysisModel: completion.model,
            imageModel: selectedModel,
            idempotencyKey: input.idempotencyKey ?? null,
          },
        });

        const keyToRefId = new Map<string, { id: string; name: string }>();

        for (let idx = 0; idx < analyzed.characters.length; idx += 1) {
          const ch = analyzed.characters[idx];
          const characterKey = slugifyCharacterKey(ch.id || ch.name);
          const wantsMajor = ch.is_major !== false && majorCount < maxMajorRefs;
          if (wantsMajor) majorCount += 1;

          const existingRef = await tx.visualCharacterReference.findUnique({
            where: {
              userId_bookId_artStyle_characterKey: {
                userId,
                bookId: book.id,
                artStyle: input.artStyle,
                characterKey,
              },
            },
          });

          const savedRef = existingRef
            ? await tx.visualCharacterReference.update({
                where: { id: existingRef.id },
                data: {
                  isMajorCharacter: existingRef.isMajorCharacter || wantsMajor,
                  appearance: existingRef.appearance || ch.appearance,
                  facialStructure: existingRef.facialStructure || ch.facial_structure || null,
                  complexion: existingRef.complexion || ch.complexion || null,
                  hair: existingRef.hair || ch.hair || null,
                  approximateAge: existingRef.approximateAge || ch.approximate_age || null,
                  clothing: existingRef.clothing || ch.clothing,
                  bodyProportions: existingRef.bodyProportions || ch.body_proportions || null,
                  distinctiveFeatures:
                    existingRef.distinctiveFeatures || ch.distinctive_features || null,
                  accessories: existingRef.accessories || ch.accessories || null,
                },
              })
            : await tx.visualCharacterReference.create({
                data: {
                  userId,
                  bookId: book.id,
                  firstSessionId: session.id,
                  characterKey,
                  name: ch.name,
                  appearance: ch.appearance,
                  facialStructure: ch.facial_structure || null,
                  complexion: ch.complexion || null,
                  hair: ch.hair || null,
                  approximateAge: ch.approximate_age || null,
                  clothing: ch.clothing,
                  bodyProportions: ch.body_proportions || null,
                  distinctiveFeatures: ch.distinctive_features || null,
                  accessories: ch.accessories || null,
                  artStyle: input.artStyle,
                  isMajorCharacter: wantsMajor,
                },
              });

          keyToRefId.set(characterKey, { id: savedRef.id, name: savedRef.name });
          keyToRefId.set(ch.name.toLowerCase(), { id: savedRef.id, name: savedRef.name });

          await tx.visualSessionCharacter.upsert({
            where: {
              sessionId_characterRefId: {
                sessionId: session.id,
                characterRefId: savedRef.id,
              },
            },
            create: {
              sessionId: session.id,
              characterRefId: savedRef.id,
              roleInChapter: ch.role_in_chapter || null,
              sortOrder: idx,
            },
            update: {
              roleInChapter: ch.role_in_chapter || null,
              sortOrder: idx,
            },
          });
        }

        for (const sc of analyzed.scenes) {
          const loc = sc.location_id ? locationById.get(sc.location_id) : undefined;
          const matchedKeys: string[] = [];
          const matchedNames: string[] = [];

          for (const rawChar of sc.characters_present) {
            const slug = slugifyCharacterKey(rawChar);
            const found = keyToRefId.get(slug) ?? keyToRefId.get(rawChar.toLowerCase());
            if (found) {
              matchedKeys.push(slug);
              matchedNames.push(found.name);
            } else {
              matchedKeys.push(slug);
              matchedNames.push(rawChar);
            }
          }

          await tx.visualScene.create({
            data: {
              sessionId: session.id,
              sceneNumber: sc.scene_number,
              title: sc.title,
              description: sc.description,
              sourceContext: sc.source_context,
              sourceSegmentIds: derivedSceneSegmentIds.get(sc.scene_number) ?? [],
              locationId: sc.location_id || null,
              locationName: loc?.name ?? null,
              locationDescription: loc?.description ?? null,
              characterKeys: matchedKeys,
              characterNames: matchedNames,
              cameraDirection: sc.camera_direction,
              lighting: sc.lighting,
              composition: sc.composition,
              imagePrompt: sc.image_prompt,
              aspectRatio: sc.recommended_aspect_ratio === '2:3' ? '2:3' : '16:9',
              imageSize: input.resolution,
            },
          });
        }

        if (input.idempotencyKey) {
          await tx.visualGenerationReceipt.createMany({
            data: [
              {
                userId,
                idempotencyKey: input.idempotencyKey,
                sessionId: session.id,
                operation: 'ANALYZE_CHAPTER',
              },
            ],
            skipDuplicates: true,
          });
        }

        return session.id;
      });

      this.logger.log(
        `Analyzed chapter ${chapter.chapterNumber} for book ${book.id} via ${completion.model} (${analyzed.scenes.length} scenes, ${analyzed.characters.length} characters, ${Date.now() - startedAt}ms).`,
      );

      const full = await this.loadFullSessionOrThrow(userId, book.id, createdSessionId);
      return this.toSessionDto(full);
    } finally {
      releaseLock();
    }
  }

  async generateCharacterReference(
    userId: string,
    bookId: string,
    sessionId: string,
    characterId: string,
    input: GenerateCharacterReferenceInput,
    options?: { isAdmin?: boolean },
  ): Promise<VisualSessionDto> {
    const book = await this.resolveAccessibleBook(userId, bookId, options);
    this.rateLimiter.checkRateLimit(userId);
    await this.rateLimiter.assertWithinDailyQuota(userId);

    const session = await this.loadFullSessionOrThrow(userId, book.id, sessionId);
    const charRef = session.sessionCharacters.find((sc) => sc.characterRefId === characterId)?.characterRef;
    if (!charRef) {
      throw new NotFoundException({
        code: 'VISUAL_CHARACTER_NOT_FOUND',
        message: 'Character reference does not belong to this Visual Reader session.',
      });
    }

    const lockKey = `char:${userId}:${charRef.id}`;
    const releaseLock = this.rateLimiter.acquireJobLock(lockKey);
    const previousStorageKey = charRef.imageStorageKey;

    try {
      const targetModel = this.geminiImage.resolveRequestedModel({
        model: input.imageModel ?? session.imageModel,
        allowExplicitFallback: input.allowExplicitFallback,
        fallbackModel: input.fallbackModel,
      });

      const prompt = buildCharacterPortraitPrompt({
        bookTitle: book.title,
        bookAuthor: book.author,
        bookGenre: book.genre,
        subjectType: session.subjectType,
        artStyle: charRef.artStyle,
        visualDirection:
          (session.visualDirectionJson as VisualSessionDto['visualDirection']) ?? null,
        character: {
          characterKey: charRef.characterKey,
          name: charRef.name,
          appearance: charRef.appearance,
          facialStructure: charRef.facialStructure,
          complexion: charRef.complexion,
          hair: charRef.hair,
          approximateAge: charRef.approximateAge,
          clothing: charRef.clothing,
          bodyProportions: charRef.bodyProportions,
          distinctiveFeatures: charRef.distinctiveFeatures,
          accessories: charRef.accessories,
          hasReferenceImage: false,
        },
      });

      const generated = await this.geminiImage.generateImage({
        prompt,
        aspectRatio: '2:3',
        imageSize: '1K',
        model: targetModel,
        allowExplicitFallback: input.allowExplicitFallback,
        fallbackModel: input.fallbackModel,
        userId,
        bookId: book.id,
        feature: 'VISUAL_CHARACTER_REF',
        metadata: {
          sessionId: session.id,
          characterId: charRef.id,
          characterKey: charRef.characterKey,
          artStyle: charRef.artStyle,
        },
      });

      const revision = `v${Date.now()}-${randomUUID().slice(0, 6)}`;
      const uploaded = await this.storage.uploadVisualCharacterImage({
        userId,
        bookId: book.id,
        characterRefId: charRef.id,
        revision,
        body: generated.imageBuffer,
        contentType: generated.mimeType,
        extension: generated.extension,
      });

      await this.prisma.visualCharacterReference.update({
        where: { id: charRef.id },
        data: {
          imageStorageKey: uploaded.storageKey,
          generationModel: generated.modelUsed,
          generationStatus: 'COMPLETED',
          errorMessage: null,
        },
      });

      if (previousStorageKey && previousStorageKey !== uploaded.storageKey) {
        await this.storage.deleteOwnedObjects(userId, [previousStorageKey]).catch(() => undefined);
      }

      const refreshed = await this.loadFullSessionOrThrow(userId, book.id, session.id);
      return this.toSessionDto(refreshed);
    } catch (error) {
      // Preserve existing valid reference portrait until replacement succeeds
      if (!previousStorageKey) {
        await this.prisma.visualCharacterReference
          .update({
            where: { id: charRef.id },
            data: {
              generationStatus: 'FAILED',
              errorMessage: error instanceof Error ? error.message.slice(0, 500) : String(error),
            },
          })
          .catch(() => undefined);
      }
      throw error;
    } finally {
      releaseLock();
    }
  }

  async generateSceneImage(
    userId: string,
    bookId: string,
    sessionId: string,
    sceneId: string,
    input: GenerateSceneImageInput,
    options?: { isAdmin?: boolean },
  ): Promise<VisualSessionDto> {
    this.logger.log(JSON.stringify({ operation: 'visual_scene_generation_started', bookId, sessionId, sceneId }));
    const book = await this.resolveAccessibleBook(userId, bookId, options);
    this.rateLimiter.checkRateLimit(userId);
    await this.rateLimiter.assertWithinDailyQuota(userId);

    const session = await this.loadFullSessionOrThrow(userId, book.id, sessionId);
    const scene = session.scenes.find((s) => s.id === sceneId);
    if (!scene) {
      throw new NotFoundException({
        code: 'VISUAL_SCENE_NOT_FOUND',
        message: 'Visual scene was not found in this session.',
      });
    }

    const lockKey = `scene:${userId}:${scene.id}`;
    const releaseLock = this.rateLimiter.acquireJobLock(lockKey);
    const previousStorageKey = scene.imageStorageKey;

    try {
      const targetModel = this.geminiImage.resolveRequestedModel({
        model: input.imageModel ?? session.imageModel,
        allowExplicitFallback: input.allowExplicitFallback,
        fallbackModel: input.fallbackModel,
      });

      const effectiveArtStyle =
        input.artStyleOverride ?? scene.artStyleOverride ?? session.artStyle;
      const effectiveAspectRatio: VisualAspectRatioValue =
        input.aspectRatio ?? (scene.aspectRatio === '2:3' ? '2:3' : '16:9');
      const effectiveImageSize: '1K' | '2K' =
        input.resolution ?? (scene.imageSize === '2K' ? '2K' : '1K');

      const matchedRefs = this.matchCharactersForScene(scene, session.sessionCharacters);
      const refImages: GeminiReferenceImageInput[] = [];
      const promptChars: ScenePromptCharacterInput[] = [];

      for (const charRef of matchedRefs) {
        let attached = false;
        if (charRef.imageStorageKey && refImages.length < 4) {
          try {
            const dl = await this.storage.downloadOwnedObject(userId, charRef.imageStorageKey);
            const fmt = detectImageFormatFromBytes(dl.data, dl.contentType ?? undefined);
            if (fmt) {
              refImages.push({
                label: charRef.name,
                mimeType: fmt.mimeType,
                data: dl.data,
              });
              attached = true;
            }
          } catch (err) {
            this.logger.warn(
              `Skipping character reference download (${charRef.id}): ${
                err instanceof Error ? err.message : String(err)
              }`,
            );
          }
        }

        promptChars.push({
          characterKey: charRef.characterKey,
          name: charRef.name,
          appearance: charRef.appearance,
          facialStructure: charRef.facialStructure,
          complexion: charRef.complexion,
          hair: charRef.hair,
          approximateAge: charRef.approximateAge,
          clothing: charRef.clothing,
          bodyProportions: charRef.bodyProportions,
          distinctiveFeatures: charRef.distinctiveFeatures,
          accessories: charRef.accessories,
          hasReferenceImage: attached,
        });
      }

      const prompt = buildSceneIllustrationPrompt({
        bookTitle: book.title,
        bookAuthor: book.author,
        bookGenre: book.genre,
        chapterTitle: session.chapterTitle,
        subjectType: session.subjectType,
        artStyle: effectiveArtStyle,
        visualDirection:
          (session.visualDirectionJson as VisualSessionDto['visualDirection']) ?? null,
        scene: {
          sceneNumber: scene.sceneNumber,
          title: scene.title,
          description: scene.description,
          sourceContext: scene.sourceContext,
      sourceSegmentIds: scene.sourceSegmentIds,
          locationName: scene.locationName,
          locationDescription: scene.locationDescription,
          cameraDirection: scene.cameraDirection,
          lighting: scene.lighting,
          composition: scene.composition,
          imagePrompt: scene.imagePrompt,
          aspectRatio: effectiveAspectRatio,
        },
        characters: promptChars,
      });

      const generationMetadata = {
        sessionId: session.id,
        sceneId: scene.id,
        sceneNumber: scene.sceneNumber,
        artStyle: effectiveArtStyle,
        referenceImageCount: refImages.length,
      };
      let generated;
      if (!input.imageModel && this.cloudflareImage?.isConfigured() && refImages.length === 0) {
        this.logger.log(JSON.stringify({ operation: 'visual_scene_provider_selected', provider: 'cloudflare', sceneId }));
        try {
          generated = await this.cloudflareImage.generateImage({ prompt, userId, bookId: book.id, feature: 'VISUAL_SCENE', metadata: generationMetadata });
        } catch (error) {
          if (!(error instanceof CloudflareImageError) || error.kind !== 'transient') throw error;
          this.logger.warn(JSON.stringify({ operation: 'visual_scene_provider_fallback', from: 'cloudflare', to: 'gemini', reason: error.kind, code: error.name, sceneId }));
          generated = await this.geminiImage.generateImage({ prompt, aspectRatio: effectiveAspectRatio, imageSize: effectiveImageSize, model: targetModel, allowExplicitFallback: input.allowExplicitFallback, fallbackModel: input.fallbackModel, referenceImages: refImages, userId, bookId: book.id, feature: 'VISUAL_SCENE', metadata: { ...generationMetadata, cloudflareFallback: true } });
        }
      } else {
        this.logger.log(JSON.stringify({ operation: 'visual_scene_provider_selected', provider: 'gemini', sceneId, referenceImageCount: refImages.length }));
        generated = await this.geminiImage.generateImage({
        prompt,
        aspectRatio: effectiveAspectRatio,
        imageSize: effectiveImageSize,
        model: targetModel,
        allowExplicitFallback: input.allowExplicitFallback,
        fallbackModel: input.fallbackModel,
        referenceImages: refImages,
        userId,
        bookId: book.id,
        feature: 'VISUAL_SCENE',
        metadata: generationMetadata,
      });
      }

      const revision = `v${Date.now()}-${randomUUID().slice(0, 6)}`;
      const uploaded = await this.storage.uploadVisualSceneImage({
        userId,
        bookId: book.id,
        sessionId: session.id,
        sceneNumber: scene.sceneNumber,
        revision,
        body: generated.imageBuffer,
        contentType: generated.mimeType,
        extension: generated.extension,
      });
      this.logger.log(JSON.stringify({ operation: 'visual_scene_storage_uploaded', sceneId, provider: uploaded.provider }));

      await this.prisma.visualScene.update({
        where: { id: scene.id },
        data: {
          aspectRatio: effectiveAspectRatio,
          imageSize: effectiveImageSize,
          artStyleOverride: input.artStyleOverride ?? scene.artStyleOverride,
          imageStorageKey: uploaded.storageKey,
          generationModel: generated.modelUsed,
          generationStatus: 'COMPLETED',
          errorMessage: null,
        },
      });
      this.logger.log(JSON.stringify({ operation: 'visual_scene_database_updated', sceneId, model: generated.modelUsed, status: 'COMPLETED' }));

      if (previousStorageKey && previousStorageKey !== uploaded.storageKey) {
        await this.storage.deleteOwnedObjects(userId, [previousStorageKey]).catch(() => undefined);
      }

      await this.recomputeSessionStatus(session.id);

      const refreshed = await this.loadFullSessionOrThrow(userId, book.id, session.id);
      this.logger.log(JSON.stringify({ operation: 'visual_scene_generation_completed', sceneId }));
      return this.toSessionDto(refreshed);
    } catch (error) {
      this.logger.error(JSON.stringify({ operation: 'visual_scene_generation_failed', sceneId, code: error instanceof Error ? error.name : 'UNKNOWN' }));
      // Preserve previously completed artwork until a replacement succeeds
      if (!previousStorageKey) {
        await this.prisma.visualScene
          .update({
            where: { id: scene.id },
            data: {
              generationStatus: 'FAILED',
              errorMessage: error instanceof Error ? error.message.slice(0, 500) : String(error),
            },
          })
          .catch(() => undefined);
        await this.recomputeSessionStatus(session.id).catch(() => undefined);
      }
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException({ code: 'VISUAL_SCENE_GENERATION_FAILED', message: 'Scene illustration generation failed.' });
    } finally {
      releaseLock();
    }
  }

  async expandSessionScenes(
    userId: string,
    bookId: string,
    sessionId: string,
    input: ExpandSessionScenesInput,
    options?: { isAdmin?: boolean },
  ): Promise<VisualSessionDto> {
    const book = await this.resolveAccessibleBook(userId, bookId, options);
    this.rateLimiter.checkRateLimit(userId);

    const session = await this.loadFullSessionOrThrow(userId, book.id, sessionId);
    const existingCount = session.scenes.length;

    if (input.targetSceneCount <= existingCount) {
      return this.toSessionDto(session);
    }

    if (input.targetSceneCount > MAX_SCENES_PER_CHAPTER) {
      throw new BadRequestException({
        code: 'MAX_SCENES_EXCEEDED',
        message: `At most ${MAX_SCENES_PER_CHAPTER} scenes can be generated per chapter.`,
      });
    }

    const chapter = await this.resolveChapterData(book.id, book.title, {
      chapterId: session.chapterId ?? undefined,
      chapterNumber: session.chapterNumber,
      chapterTitle: session.chapterTitle,
    });

    const lockKey = `expand:${userId}:${session.id}`;
    const releaseLock = this.rateLimiter.acquireJobLock(lockKey);

    try {
      const existingLocations = Array.isArray(session.locationsJson)
        ? (session.locationsJson as Array<{ id: string; name: string; description: string }>)
        : [];

      const messages = buildExpandScenesMessages({
        bookTitle: book.title,
        bookAuthor: book.author,
        bookGenre: book.genre,
        chapterTitle: session.chapterTitle,
        chapterNumber: session.chapterNumber,
        chapterText: chapter.chapterText,
        artStyle: session.artStyle,
        existingScenes: session.scenes.map((s) => ({
          sceneNumber: s.sceneNumber,
          title: s.title,
          description: s.description,
        })),
        existingCharacters: session.sessionCharacters.map((sc) => ({
          characterKey: sc.characterRef.characterKey,
          name: sc.characterRef.name,
          appearance: sc.characterRef.appearance,
          clothing: sc.characterRef.clothing,
          distinctiveFeatures: sc.characterRef.distinctiveFeatures,
        })),
        existingLocations,
        targetSceneCount: input.targetSceneCount,
      });

      const completion = await this.sarvamLlm.generateCompletion({
        userId,
        bookId: book.id,
        temperature: 0.35,
        maxTokens: 2200,
        reasoningEffort: 'none',
        messages,
      });

      const rawJsonText = completion.content
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/```$/i, '')
        .trim();
      const firstBrace = rawJsonText.indexOf('{');
      const lastBrace = rawJsonText.lastIndexOf('}');
      const jsonCandidate =
        firstBrace >= 0 && lastBrace > firstBrace
          ? rawJsonText.slice(firstBrace, lastBrace + 1)
          : rawJsonText;

      const parsed = JSON.parse(jsonCandidate.replace(/,\s*([}\]])/g, '$1')) as {
        additional_scenes?: Array<Record<string, unknown>>;
        new_locations?: Array<Record<string, unknown>>;
      };

      const rawAdditional = Array.isArray(parsed.additional_scenes)
        ? parsed.additional_scenes
        : [];
      const needed = input.targetSceneCount - existingCount;
      const toInsert = rawAdditional.slice(0, needed);

      if (toInsert.length === 0) {
        throw new BadRequestException({
          code: 'NO_ADDITIONAL_SCENES_FOUND',
          message: 'No additional distinct visual moments were found in this chapter.',
        });
      }

      const locMap = new Map(existingLocations.map((l) => [l.id, l]));
      if (Array.isArray(parsed.new_locations)) {
        for (const loc of parsed.new_locations) {
          const name = typeof loc.name === 'string' ? loc.name.trim() : '';
          const id =
            typeof loc.id === 'string' && loc.id.trim()
              ? slugifyCharacterKey(loc.id)
              : slugifyCharacterKey(name);
          const desc = typeof loc.description === 'string' ? loc.description.trim() : name;
          if (name && !locMap.has(id)) {
            locMap.set(id, { id, name, description: desc });
          }
        }
      }

      await this.prisma.$transaction(async (tx) => {
        for (let idx = 0; idx < toInsert.length; idx += 1) {
          const item = toInsert[idx];
          const nextNum = existingCount + idx + 1;
          const locId = typeof item.location_id === 'string' ? item.location_id.trim() : '';
          const loc = locId ? locMap.get(locId) : undefined;
          const present = Array.isArray(item.characters_present)
            ? item.characters_present.map((v) => String(v).trim()).filter(Boolean)
            : [];

          await tx.visualScene.create({
            data: {
              sessionId: session.id,
              sceneNumber: nextNum,
              title:
                typeof item.title === 'string' && item.title.trim()
                  ? item.title.trim()
                  : `Scene ${nextNum}`,
              description:
                typeof item.description === 'string' && item.description.trim()
                  ? item.description.trim()
                  : `Additional chapter moment ${nextNum}`,
              sourceContext:
                typeof item.source_context === 'string' && item.source_context.trim()
                  ? item.source_context.trim()
                  : 'Grounded in chapter narrative progression',
              locationId: locId || null,
              locationName: loc?.name ?? null,
              locationDescription: loc?.description ?? null,
              characterKeys: present.map((c) => slugifyCharacterKey(c)),
              characterNames: present,
              cameraDirection:
                typeof item.camera_direction === 'string' && item.camera_direction.trim()
                  ? item.camera_direction.trim()
                  : 'Medium wide cinematic framing',
              lighting:
                typeof item.lighting === 'string' && item.lighting.trim()
                  ? item.lighting.trim()
                  : 'Consistent chapter lighting',
              composition:
                typeof item.composition === 'string' && item.composition.trim()
                  ? item.composition.trim()
                  : 'Balanced editorial composition',
              imagePrompt:
                typeof item.image_prompt === 'string' && item.image_prompt.trim()
                  ? item.image_prompt.trim()
                  : String(item.description || `Scene ${nextNum}`),
              sourceSegmentIds: [],
              aspectRatio: item.recommended_aspect_ratio === '2:3' ? '2:3' : '16:9',
              imageSize: session.resolution === 'RES_2K' ? '2K' : '1K',
            },
          });
        }

        await tx.visualSession.update({
          where: { id: session.id },
          data: {
            sceneCount: existingCount + toInsert.length,
            locationsJson: Array.from(locMap.values()) as unknown as Prisma.InputJsonValue,
          },
        });
      });

      await this.recomputeSessionStatus(session.id);
      const updated = await this.loadFullSessionOrThrow(userId, book.id, session.id);
      return this.toSessionDto(updated);
    } finally {
      releaseLock();
    }
  }

  async updateArtStyle(
    userId: string,
    bookId: string,
    sessionId: string,
    input: UpdateSessionStyleInput,
    options?: { isAdmin?: boolean },
  ): Promise<VisualSessionDto> {
    const book = await this.resolveAccessibleBook(userId, bookId, options);
    const sourceSession = await this.loadFullSessionOrThrow(userId, book.id, sessionId);

    if (input.scope === 'selected') {
      const targetIds = input.selectedSceneIds ?? [];
      if (targetIds.length === 0) {
        throw new BadRequestException({
          code: 'MISSING_SELECTED_SCENES',
          message: 'Select at least one scene when applying a style override to specific scenes.',
        });
      }

      await this.prisma.visualScene.updateMany({
        where: {
          sessionId: sourceSession.id,
          id: { in: targetIds },
        },
        data: {
          artStyleOverride: input.artStyle,
        },
      });

      const refreshed = await this.loadFullSessionOrThrow(userId, book.id, sourceSession.id);
      return this.toSessionDto(refreshed);
    }

    if (input.scope === 'all') {
      await this.prisma.$transaction(async (tx) => {
        await tx.visualSession.update({
          where: { id: sourceSession.id },
          data: { artStyle: input.artStyle },
        });
        await tx.visualScene.updateMany({
          where: { sessionId: sourceSession.id },
          data: { artStyleOverride: null },
        });
        // Re-map character references to the newly selected art style (creating style copies without losing old style portraits!)
        for (const sc of sourceSession.sessionCharacters) {
          const prevRef = sc.characterRef;
          const styleRef = await tx.visualCharacterReference.upsert({
            where: {
              userId_bookId_artStyle_characterKey: {
                userId,
                bookId: book.id,
                artStyle: input.artStyle,
                characterKey: prevRef.characterKey,
              },
            },
            create: {
              userId,
              bookId: book.id,
              firstSessionId: sourceSession.id,
              characterKey: prevRef.characterKey,
              name: prevRef.name,
              appearance: prevRef.appearance,
              facialStructure: prevRef.facialStructure,
              complexion: prevRef.complexion,
              hair: prevRef.hair,
              approximateAge: prevRef.approximateAge,
              clothing: prevRef.clothing,
              bodyProportions: prevRef.bodyProportions,
              distinctiveFeatures: prevRef.distinctiveFeatures,
              accessories: prevRef.accessories,
              artStyle: input.artStyle,
              isMajorCharacter: prevRef.isMajorCharacter,
            },
            update: {},
          });
          if (styleRef.id !== prevRef.id) {
            await tx.visualSessionCharacter.update({
              where: { id: sc.id },
              data: { characterRefId: styleRef.id },
            });
          }
        }
      });

      const refreshed = await this.loadFullSessionOrThrow(userId, book.id, sourceSession.id);
      return this.toSessionDto(refreshed);
    }

    // scope === 'new_session': clone chapter structure into a brand-new session preserving previous session untouched
    const newSessionId = await this.prisma.$transaction(async (tx) => {
      const cloned = await tx.visualSession.create({
        data: {
          userId,
          bookId: book.id,
          chapterId: sourceSession.chapterId,
          chapterNumber: sourceSession.chapterNumber,
          chapterTitle: sourceSession.chapterTitle,
          artStyle: input.artStyle,
          sceneCount: sourceSession.scenes.length,
          resolution: sourceSession.resolution,
          status: 'READY_FOR_GENERATION',
          subjectType: sourceSession.subjectType,
          chapterSummary: sourceSession.chapterSummary,
          visualDirectionJson:
            (sourceSession.visualDirectionJson as Prisma.InputJsonValue | null) ?? undefined,
          locationsJson:
            (sourceSession.locationsJson as Prisma.InputJsonValue | null) ?? undefined,
          analysisModel: sourceSession.analysisModel,
          imageModel: sourceSession.imageModel,
        },
      });

      for (const sc of sourceSession.sessionCharacters) {
        const prevRef = sc.characterRef;
        const styleRef = await tx.visualCharacterReference.upsert({
          where: {
            userId_bookId_artStyle_characterKey: {
              userId,
              bookId: book.id,
              artStyle: input.artStyle,
              characterKey: prevRef.characterKey,
            },
          },
          create: {
            userId,
            bookId: book.id,
            firstSessionId: cloned.id,
            characterKey: prevRef.characterKey,
            name: prevRef.name,
            appearance: prevRef.appearance,
            facialStructure: prevRef.facialStructure,
            complexion: prevRef.complexion,
            hair: prevRef.hair,
            approximateAge: prevRef.approximateAge,
            clothing: prevRef.clothing,
            bodyProportions: prevRef.bodyProportions,
            distinctiveFeatures: prevRef.distinctiveFeatures,
            accessories: prevRef.accessories,
            artStyle: input.artStyle,
            isMajorCharacter: prevRef.isMajorCharacter,
          },
          update: {},
        });

        await tx.visualSessionCharacter.create({
          data: {
            sessionId: cloned.id,
            characterRefId: styleRef.id,
            roleInChapter: sc.roleInChapter,
            sortOrder: sc.sortOrder,
          },
        });
      }

      for (const scene of sourceSession.scenes) {
        await tx.visualScene.create({
          data: {
            sessionId: cloned.id,
            sceneNumber: scene.sceneNumber,
            title: scene.title,
            description: scene.description,
            sourceContext: scene.sourceContext,
            locationId: scene.locationId,
            locationName: scene.locationName,
            locationDescription: scene.locationDescription,
            characterKeys: scene.characterKeys,
            characterNames: scene.characterNames,
            cameraDirection: scene.cameraDirection,
            lighting: scene.lighting,
            composition: scene.composition,
            imagePrompt: scene.imagePrompt,
            aspectRatio: scene.aspectRatio,
            imageSize: scene.imageSize,
            sourceSegmentIds: scene.sourceSegmentIds,
          },
        });
      }

      return cloned.id;
    });

    const created = await this.loadFullSessionOrThrow(userId, book.id, newSessionId);
    return this.toSessionDto(created);
  }

  async setSceneSaved(
    userId: string,
    bookId: string,
    sceneId: string,
    isSaved: boolean,
    options?: { isAdmin?: boolean },
  ): Promise<VisualSceneDto> {
    await this.resolveAccessibleBook(userId, bookId, options);

    const scene = await this.prisma.visualScene.findFirst({
      where: {
        id: sceneId,
        session: { userId, bookId },
      },
    });

    if (!scene) {
      throw new NotFoundException({
        code: 'VISUAL_SCENE_NOT_FOUND',
        message: 'Visual scene not found or not accessible.',
      });
    }

    const updated = await this.prisma.visualScene.update({
      where: { id: scene.id },
      data: {
        isSaved,
        savedAt: isSaved ? new Date() : null,
      },
    });

    return this.toSceneDto(bookId, updated);
  }

  async streamSceneImage(
    userId: string,
    bookId: string,
    sceneId: string,
    options?: { download?: boolean; isAdmin?: boolean },
  ): Promise<StreamableFile> {
    const book = await this.resolveAccessibleBook(userId, bookId, options);

    const scene = await this.prisma.visualScene.findFirst({
      where: {
        id: sceneId,
        session: { userId, bookId: book.id },
      },
      include: {
        session: { select: { chapterNumber: true } },
      },
    });

    if (!scene?.imageStorageKey) {
      throw new NotFoundException({
        code: 'VISUAL_IMAGE_NOT_FOUND',
        message: 'Illustration image has not been generated for this scene yet.',
      });
    }

    this.storage.assertUserOwnsStorageKey(userId, scene.imageStorageKey);
    const { stream, contentType, contentLength } = await this.storage.streamOwnedObject(
      userId,
      scene.imageStorageKey,
    );

    const { ext, mimeType } = resolveExtensionFromKey(scene.imageStorageKey);
    const bookSlug = sanitizeDownloadBase(book.title, 'reamora');
    const filename = `${bookSlug}-chapter-${scene.session.chapterNumber}-scene-${scene.sceneNumber}.${ext}`;

    return new StreamableFile(Readable.fromWeb(stream as unknown as NodeReadableStream), {
      type: contentType ?? mimeType,
      disposition: `${options?.download ? 'attachment' : 'inline'}; filename="${filename}"`,
      ...(contentLength !== null ? { length: contentLength } : {}),
    });
  }

  async streamCharacterPortrait(
    userId: string,
    bookId: string,
    characterId: string,
    options?: { isAdmin?: boolean },
  ): Promise<StreamableFile> {
    await this.resolveAccessibleBook(userId, bookId, options);

    const charRef = await this.prisma.visualCharacterReference.findFirst({
      where: { id: characterId, userId, bookId },
    });

    if (!charRef?.imageStorageKey) {
      throw new NotFoundException({
        code: 'VISUAL_CHARACTER_IMAGE_NOT_FOUND',
        message: 'Character reference portrait has not been generated yet.',
      });
    }

    this.storage.assertUserOwnsStorageKey(userId, charRef.imageStorageKey);
    const { stream, contentType, contentLength } = await this.storage.streamOwnedObject(
      userId,
      charRef.imageStorageKey,
    );

    const { ext, mimeType } = resolveExtensionFromKey(charRef.imageStorageKey);
    const charSlug = sanitizeDownloadBase(charRef.name, 'character');

    return new StreamableFile(Readable.fromWeb(stream as unknown as NodeReadableStream), {
      type: contentType ?? mimeType,
      disposition: `inline; filename="${charSlug}-reference.${ext}"`,
      ...(contentLength !== null ? { length: contentLength } : {}),
    });
  }

  private matchCharactersForScene(
    scene: VisualScene,
    sessionCharacters: VisualSessionWithRelations['sessionCharacters'],
  ): VisualCharacterReference[] {
    const wantedSlugs = new Set<string>();
    for (const k of scene.characterKeys) {
      wantedSlugs.add(slugifyCharacterKey(k));
    }
    for (const n of scene.characterNames) {
      wantedSlugs.add(slugifyCharacterKey(n));
    }

    if (wantedSlugs.size === 0) {
      return [];
    }

    const matched: VisualCharacterReference[] = [];
    for (const sc of sessionCharacters) {
      const ref = sc.characterRef;
      const keySlug = slugifyCharacterKey(ref.characterKey);
      const nameSlug = slugifyCharacterKey(ref.name);
      if (wantedSlugs.has(keySlug) || wantedSlugs.has(nameSlug)) {
        matched.push(ref);
      }
    }

    return matched;
  }

  private async recomputeSessionStatus(sessionId: string): Promise<void> {
    const scenes = await this.prisma.visualScene.findMany({
      where: { sessionId },
      select: { generationStatus: true, imageStorageKey: true },
    });

    if (scenes.length === 0) return;

    const completedCount = scenes.filter(
      (s) => s.generationStatus === 'COMPLETED' && Boolean(s.imageStorageKey),
    ).length;
    const failedCount = scenes.filter((s) => s.generationStatus === 'FAILED').length;

    let status: VisualSession['status'] = 'READY_FOR_GENERATION';
    if (completedCount === scenes.length) {
      status = 'COMPLETED';
    } else if (completedCount > 0) {
      status = 'PARTIAL';
    } else if (failedCount === scenes.length) {
      status = 'FAILED';
    }

    await this.prisma.visualSession.update({
      where: { id: sessionId },
      data: { status },
    });
  }
}
