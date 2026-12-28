import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { Injectable, Logger, NotFoundException, StreamableFile } from '@nestjs/common';
import type { Response as ExpressResponse } from 'express';
import type { CompanionMode, Conversation, Message } from '../generated/prisma/client.js';
import { DEFAULT_NARRATOR_ID } from '../narrators/narrators.seed.js';
import { buildReadableBookWhere } from '../books/book-access.util.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BulbulService, splitTextForBulbul } from '../sarvam/bulbul/bulbul.service.js';
import {
  SarvamEmbeddingsService,
  toPgVectorLiteral,
} from '../sarvam/embeddings/sarvam-embeddings.service.js';
import { SarvamLlmService } from '../sarvam/llm/sarvam-llm.service.js';
import { SarvamHttpService } from '../sarvam/sarvam-http.service.js';
import { type SarvamChatMessage, SARVAM_PROVIDER } from '../sarvam/sarvam.types.js';
import { StorageService } from '../storage/storage.service.js';
import type {
  CompanionContextCitation,
  CompanionContextScope,
  CompanionMessageResponse,
  CompanionReplyResponse,
  ConversationResponse,
  CreateConversationInput,
  ReaderHelpAction,
  RetrievedPassage,
  SendCompanionMessageInput,
  UpdateConversationInput,
} from './companion.schemas.js';

interface PgVectorSearchRow {
  text_segment_id: string;
  segment_index: number;
  page_number: number | null;
  chapter_title: string | null;
  text: string;
  similarity: number;
}

export interface ReadingBoundaryState {
  allowSpoilers: boolean;
  permittedMaxSegmentIndex: number;
  totalSegments: number;
  restrictedFutureContent: boolean;
  currentSegmentIndex: number;
  currentSectionTitle: string | null;
}

@Injectable()
export class CompanionService {
  private readonly logger = new Logger(CompanionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sarvamHttp: SarvamHttpService,
    private readonly embeddings: SarvamEmbeddingsService,
    private readonly llm: SarvamLlmService,
    private readonly bulbul: BulbulService,
    private readonly storage: StorageService,
  ) {}

  async createConversation(
    userId: string,
    bookId: string,
    input: CreateConversationInput,
  ): Promise<ConversationResponse> {
    this.prisma.ensureConfigured();
    await this.assertBookOwnership(userId, bookId);

    const prefs = await this.prisma.userPreference.findUnique({
      where: { userId },
      select: { companionMode: true },
    });

    const created = await this.prisma.conversation.create({
      data: {
        userId,
        bookId,
        title: input.title,
        companionMode: input.companionMode ?? prefs?.companionMode ?? 'BALANCED',
        spoilerPermission: input.spoilerPermission,
      },
    });

    return this.toConversationResponse(created);
  }

  async listBookConversations(
    userId: string,
    bookId: string,
  ): Promise<ConversationResponse[]> {
    this.prisma.ensureConfigured();
    await this.assertBookOwnership(userId, bookId);

    const rows = await this.prisma.conversation.findMany({
      where: { userId, bookId },
      orderBy: { updatedAt: 'desc' },
    });

    return rows.map((row) => this.toConversationResponse(row));
  }

  async getConversation(
    userId: string,
    conversationId: string,
  ): Promise<ConversationResponse> {
    const conv = await this.findOwnedConversation(userId, conversationId);
    return this.toConversationResponse(conv);
  }

  async updateConversation(
    userId: string,
    conversationId: string,
    input: UpdateConversationInput,
  ): Promise<ConversationResponse> {
    const conv = await this.findOwnedConversation(userId, conversationId);

    const updated = await this.prisma.conversation.update({
      where: { id: conv.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.companionMode !== undefined ? { companionMode: input.companionMode } : {}),
        ...(input.spoilerPermission !== undefined
          ? { spoilerPermission: input.spoilerPermission }
          : {}),
      },
    });

    return this.toConversationResponse(updated);
  }

  async deleteConversation(
    userId: string,
    conversationId: string,
  ): Promise<{ id: string; deleted: true }> {
    const conv = await this.findOwnedConversation(userId, conversationId);
    await this.prisma.conversation.delete({
      where: { id: conv.id },
    });
    return { id: conv.id, deleted: true };
  }

  async listMessages(
    userId: string,
    conversationId: string,
  ): Promise<CompanionMessageResponse[]> {
    const conv = await this.findOwnedConversation(userId, conversationId);

    const messages = await this.prisma.message.findMany({
      where: { conversationId: conv.id },
      orderBy: { createdAt: 'asc' },
      include: {
        companionContexts: {
          include: {
            textSegment: {
              select: {
                id: true,
                segmentIndex: true,
                text: true,
                page: { select: { pageNumber: true } },
              },
            },
          },
        },
      },
    });

    const formatted: CompanionMessageResponse[] = [];
    for (const msg of messages) {
      formatted.push(await this.toMessageResponse(userId, msg));
    }
    return formatted;
  }

  async streamMessageAudio(
    userId: string,
    conversationId: string,
    messageId: string,
  ): Promise<StreamableFile> {
    await this.findOwnedConversation(userId, conversationId);

    const message = await this.prisma.message.findFirst({
      where: { id: messageId, conversationId },
      select: { id: true, audioStorageKey: true },
    });

    if (!message || !message.audioStorageKey) {
      throw new NotFoundException({
        code: 'COMPANION_AUDIO_NOT_FOUND',
        message: 'Companion spoken reply audio not found.',
      });
    }

    const { stream, contentType, contentLength } = await this.storage.streamOwnedObject(
      userId,
      message.audioStorageKey,
    );

    return new StreamableFile(Readable.fromWeb(stream as unknown as NodeReadableStream), {
      type: contentType || 'audio/mpeg',
      disposition: `inline; filename="companion-${message.id}.mp3"`,
      ...(contentLength !== null ? { length: contentLength } : {}),
    });
  }

  async sendMessage(
    userId: string,
    conversationId: string,
    input: SendCompanionMessageInput,
  ): Promise<CompanionReplyResponse> {
    const prepared = await this.preparePromptAndContext(userId, conversationId, input);

    const completion = await this.llm.generateCompletion({
      messages: prepared.promptMessages,
      temperature: this.temperatureForMode(prepared.companionMode),
      maxTokens: this.maxTokensForMode(prepared.companionMode),
      reasoningEffort: 'none',
      userId,
      bookId: prepared.book.id,
    });

    const finalized = await this.persistAssistantOutcome({
      userId,
      conversationId: prepared.conversation.id,
      bookId: prepared.book.id,
      bookLanguage: prepared.book.language,
      content: completion.content,
      modelName: completion.model,
      tokenUsage: completion.totalTokens,
      passages: prepared.passages,
      responseMode: input.responseMode,
      narratorId: input.narratorId ?? prepared.preferredNarratorId,
      companionVoiceEnabled: prepared.companionVoiceEnabled,
    });

    return {
      conversationId: prepared.conversation.id,
      userMessage: prepared.userMessageResponse,
      assistantMessage: finalized,
      spoilerShield: {
        active: !prepared.boundary.allowSpoilers,
        permittedMaxSegmentIndex: prepared.boundary.permittedMaxSegmentIndex,
        eligibleSegmentCount: prepared.eligibleSegmentCount,
        currentSegmentOrdinal: prepared.currentSegmentOrdinal,
        totalSegments: prepared.boundary.totalSegments,
        restrictedFutureContent: prepared.boundary.restrictedFutureContent,
        requiresSpoilerUnlock:
          prepared.effectiveScope === 'FULL_BOOK' &&
          !prepared.boundary.allowSpoilers &&
          prepared.boundary.restrictedFutureContent,
        effectiveScope: prepared.effectiveScope,
        retrievalMode: prepared.retrievalMode,
      },
    };
  }

  async streamMessage(
    userId: string,
    conversationId: string,
    input: SendCompanionMessageInput,
    res: ExpressResponse,
  ): Promise<void> {
    const prepared = await this.preparePromptAndContext(userId, conversationId, input);

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (event: string, payload: unknown): void => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    writeEvent('meta', {
      conversationId: prepared.conversation.id,
      userMessageId: prepared.userMessageResponse.id,
      spoilerShield: {
        active: !prepared.boundary.allowSpoilers,
        permittedMaxSegmentIndex: prepared.boundary.permittedMaxSegmentIndex,
        eligibleSegmentCount: prepared.eligibleSegmentCount,
        currentSegmentOrdinal: prepared.currentSegmentOrdinal,
        totalSegments: prepared.boundary.totalSegments,
        restrictedFutureContent: prepared.boundary.restrictedFutureContent,
        requiresSpoilerUnlock:
          prepared.effectiveScope === 'FULL_BOOK' &&
          !prepared.boundary.allowSpoilers &&
          prepared.boundary.restrictedFutureContent,
        effectiveScope: prepared.effectiveScope,
        retrievalMode: prepared.retrievalMode,
      },
      contexts: prepared.passages.map((p) => ({
        textSegmentId: p.textSegmentId,
        segmentIndex: p.segmentIndex,
        pageNumber: p.pageNumber,
        relevanceScore: p.relevanceScore,
      })),
    });

    let accumulated = '';
    try {
      const handle = await this.llm.streamCompletion({
        messages: prepared.promptMessages,
        temperature: this.temperatureForMode(prepared.companionMode),
        maxTokens: this.maxTokensForMode(prepared.companionMode),
        reasoningEffort: 'none',
        userId,
        bookId: prepared.book.id,
      });

      for await (const delta of handle.stream) {
        accumulated += delta;
        writeEvent('token', { delta });
      }

      if (!accumulated.trim()) {
        const nonStreamFallback = await this.llm.generateCompletion({
          messages: prepared.promptMessages,
          temperature: this.temperatureForMode(prepared.companionMode),
          maxTokens: this.maxTokensForMode(prepared.companionMode),
          reasoningEffort: 'none',
          userId,
          bookId: prepared.book.id,
        });
        accumulated = nonStreamFallback.content;
        writeEvent('token', { delta: accumulated });
      }

      const finalText =
        accumulated.trim() ||
        'I could not generate an explanation for that section yet. Try selecting the passage again or switching to Full Book mode.';

      const assistantMsg = await this.persistAssistantOutcome({
        userId,
        conversationId: prepared.conversation.id,
        bookId: prepared.book.id,
        bookLanguage: prepared.book.language,
        content: finalText,
        modelName: handle.model,
        tokenUsage: null,
        passages: prepared.passages,
        responseMode: input.responseMode,
        narratorId: input.narratorId ?? prepared.preferredNarratorId,
        companionVoiceEnabled: prepared.companionVoiceEnabled,
      });

      writeEvent('done', {
        conversationId: prepared.conversation.id,
        userMessage: prepared.userMessageResponse,
        assistantMessage: assistantMsg,
      });
    } catch (error) {
      writeEvent('error', {
        code: 'COMPANION_STREAM_FAILED',
        message: error instanceof Error ? error.message : 'Companion stream failed.',
      });
    } finally {
      res.end();
    }
  }

  /**
   * Resolves server-enforced spoiler boundary strictly from persisted `reading_progress`
   * and `user_preferences` / `conversation.spoilerPermission`.
   */
  async resolveReadingBoundary(params: {
    userId: string;
    bookId: string;
    conversationSpoilerPermission: boolean;
    requestedSegmentId?: string;
  }): Promise<ReadingBoundaryState> {
    const [prefs, progress, totalSegments, firstSegment] = await Promise.all([
      this.prisma.userPreference.findUnique({
        where: { userId: params.userId },
        select: { spoilerMode: true },
      }),
      this.prisma.readingProgress.findUnique({
        where: {
          userId_bookId: { userId: params.userId, bookId: params.bookId },
        },
        include: {
          textSegment: {
            select: {
              segmentIndex: true,
              chapter: { select: { title: true } },
            },
          },
          chapter: { select: { title: true } },
        },
      }),
      this.prisma.textSegment.count({
        where: { bookId: params.bookId },
      }),
      this.prisma.textSegment.findFirst({
        where: { bookId: params.bookId },
        orderBy: { segmentIndex: 'asc' },
        select: { segmentIndex: true, chapter: { select: { title: true } } },
      }),
    ]);

    const allowSpoilers = Boolean(
      params.conversationSpoilerPermission || prefs?.spoilerMode === 'ALLOW',
    );

    if (totalSegments === 0) {
      return {
        allowSpoilers,
        permittedMaxSegmentIndex: -1,
        totalSegments: 0,
        restrictedFutureContent: false,
        currentSegmentIndex: -1,
        currentSectionTitle: null,
      };
    }

    let dbPermittedMax = firstSegment?.segmentIndex ?? 0;

    if (progress?.textSegment) {
      dbPermittedMax = Math.max(dbPermittedMax, progress.textSegment.segmentIndex);
    } else if (progress?.pageNumber) {
      const lastSegmentOnPage = await this.prisma.textSegment.findFirst({
        where: {
          bookId: params.bookId,
          page: { pageNumber: { lte: progress.pageNumber } },
        },
        orderBy: { segmentIndex: 'desc' },
        select: { segmentIndex: true },
      });
      if (lastSegmentOnPage) {
        dbPermittedMax = Math.max(dbPermittedMax, lastSegmentOnPage.segmentIndex);
      }
    }

    let currentSegmentIndex = dbPermittedMax;
    let currentSectionTitle =
      progress?.textSegment?.chapter?.title ??
      progress?.chapter?.title ??
      firstSegment?.chapter?.title ??
      null;

    // Client-provided currentSegmentId can narrow position within server-permitted range,
    // NEVER extend beyond PostgreSQL reading_progress when spoilers are prevented.
    if (params.requestedSegmentId) {
      const reqSeg = await this.prisma.textSegment.findFirst({
        where: { id: params.requestedSegmentId, bookId: params.bookId },
        select: { segmentIndex: true, chapter: { select: { title: true } } },
      });
      if (reqSeg) {
        if (allowSpoilers) {
          currentSegmentIndex = reqSeg.segmentIndex;
          currentSectionTitle = reqSeg.chapter?.title ?? currentSectionTitle;
        } else if (reqSeg.segmentIndex <= dbPermittedMax) {
          currentSegmentIndex = reqSeg.segmentIndex;
          currentSectionTitle = reqSeg.chapter?.title ?? currentSectionTitle;
        }
      }
    }

    const lastSegment = allowSpoilers
      ? await this.prisma.textSegment.findFirst({
          where: { bookId: params.bookId },
          orderBy: { segmentIndex: 'desc' },
          select: { segmentIndex: true },
        })
      : null;

    const effectiveMaxIndex = allowSpoilers
      ? (lastSegment?.segmentIndex ?? dbPermittedMax)
      : dbPermittedMax;

    const restrictedFutureContent = !allowSpoilers && effectiveMaxIndex + 1 < totalSegments;

    return {
      allowSpoilers,
      permittedMaxSegmentIndex: effectiveMaxIndex,
      totalSegments,
      restrictedFutureContent,
      currentSegmentIndex,
      currentSectionTitle,
    };
  }

  detectIntentScope(
    query: string,
    requestedScope: CompanionContextScope = 'AUTO',
  ): CompanionContextScope {
    if (requestedScope !== 'AUTO') {
      return requestedScope;
    }

    const q = query.toLowerCase();
    if (
      /\b(full context|full book|entire book|whole book|whole story|spoiler|unspoiler|beyond my reading|ahead of me|later in the book|rest of the book|end of the book|what happens later)\b/.test(
        q,
      )
    ) {
      return 'FULL_BOOK';
    }
    if (
      /\b(summarize|summary|summarise|recap|so far|till here|till now|up to here|up to now|read portion|everything till|explain everything|overview|what have i read|what happened so far)\b/.test(
        q,
      )
    ) {
      return 'READ_SUMMARY';
    }
    if (
      /\b(this paragraph|this passage|this line|this sentence|this part|this section|this page|explain this|above passage|currently reading)\b/.test(
        q,
      )
    ) {
      return 'CURRENT_PASSAGE';
    }
    return 'AUTO';
  }

  private async loadAnchoredNeighborhood(params: {
    bookId: string;
    currentSegmentIndex: number;
    maxIndex: number;
    allowAll: boolean;
  }): Promise<RetrievedPassage[]> {
    if (
      params.currentSegmentIndex < 0 ||
      typeof this.prisma.textSegment?.findMany !== 'function'
    ) {
      return [];
    }

    const upperBound = params.allowAll ? undefined : params.maxIndex;
    const [beforeRows, atOrAfterRows] = await Promise.all([
      this.prisma.textSegment.findMany({
        where: {
          bookId: params.bookId,
          segmentIndex: { lt: params.currentSegmentIndex },
        },
        orderBy: { segmentIndex: 'desc' },
        take: 2,
        include: {
          chapter: { select: { title: true } },
          page: { select: { pageNumber: true } },
        },
      }),
      this.prisma.textSegment.findMany({
        where: {
          bookId: params.bookId,
          segmentIndex:
            upperBound !== undefined
              ? { gte: params.currentSegmentIndex, lte: upperBound }
              : { gte: params.currentSegmentIndex },
        },
        orderBy: { segmentIndex: 'asc' },
        take: 3,
        include: {
          chapter: { select: { title: true } },
          page: { select: { pageNumber: true } },
        },
      }),
    ]);

    const combined = [...beforeRows.reverse(), ...atOrAfterRows];
    return combined.map((seg) => ({
      textSegmentId: seg.id,
      segmentIndex: seg.segmentIndex,
      pageNumber: seg.page?.pageNumber ?? null,
      chapterTitle: seg.chapter?.title ?? null,
      text: seg.text,
      relevanceScore: seg.segmentIndex === params.currentSegmentIndex ? 1 : 0.92,
      retrievalMode: 'keyword',
    }));
  }

  private async loadChronologicalCoverage(params: {
    bookId: string;
    maxIndex: number;
    allowAll: boolean;
    currentSegmentIndex: number;
  }): Promise<RetrievedPassage[]> {
    if (typeof this.prisma.textSegment?.findMany !== 'function') {
      return [];
    }

    const rows = await this.prisma.textSegment.findMany({
      where: {
        bookId: params.bookId,
        ...(!params.allowAll ? { segmentIndex: { lte: params.maxIndex } } : {}),
      },
      orderBy: { segmentIndex: 'asc' },
      include: {
        chapter: { select: { title: true } },
        page: { select: { pageNumber: true } },
      },
    });

    if (rows.length === 0) {
      return [];
    }

    const maxChars = 12000;
    let totalChars = 0;
    for (const r of rows) {
      totalChars += r.text.length + 40;
    }

    let selected = rows;
    if (totalChars > maxChars && rows.length > 18) {
      const pickedIndices = new Set<number>();
      for (let i = 0; i < Math.min(3, rows.length); i += 1) pickedIndices.add(i);
      for (let i = Math.max(0, rows.length - 4); i < rows.length; i += 1) pickedIndices.add(i);
      const currentPos = rows.findIndex((r) => r.segmentIndex === params.currentSegmentIndex);
      if (currentPos >= 0) {
        for (let i = Math.max(0, currentPos - 1); i <= Math.min(rows.length - 1, currentPos + 1); i += 1) {
          pickedIndices.add(i);
        }
      }

      const targetSlots = 24;
      const step = Math.max(1, Math.floor(rows.length / targetSlots));
      for (let i = 0; i < rows.length; i += step) {
        pickedIndices.add(i);
      }

      const sortedPositions = Array.from(pickedIndices).sort((a, b) => a - b);
      const budgeted: typeof rows = [];
      let usedChars = 0;
      for (const pos of sortedPositions) {
        const candidate = rows[pos];
        if (!candidate) continue;
        if (usedChars + candidate.text.length > maxChars && budgeted.length >= 6) {
          continue;
        }
        budgeted.push(candidate);
        usedChars += candidate.text.length + 40;
      }
      selected = budgeted;
    }

    return selected.map((seg, idx) => ({
      textSegmentId: seg.id,
      segmentIndex: seg.segmentIndex,
      pageNumber: seg.page?.pageNumber ?? null,
      chapterTitle: seg.chapter?.title ?? null,
      text: seg.text,
      relevanceScore: Number(Math.max(0.75, 0.99 - idx * 0.005).toFixed(4)),
      retrievalMode: 'keyword',
    }));
  }

  /**
   * Executes intent-aware passage retrieval (active paragraph, chronological summary, or
   * pgvector cosine RAG) filtered strictly within permitted reading boundary BEFORE LIMIT.
   */
  async retrievePassages(params: {
    userId: string;
    bookId: string;
    query: string;
    boundary: ReadingBoundaryState;
    topK: number;
    contextScope?: CompanionContextScope;
  }): Promise<{
    passages: RetrievedPassage[];
    retrievalMode: 'semantic' | 'keyword';
    effectiveScope: CompanionContextScope;
  }> {
    const effectiveScope = this.detectIntentScope(params.query, params.contextScope ?? 'AUTO');

    if (params.boundary.totalSegments === 0 || params.boundary.permittedMaxSegmentIndex < 0) {
      return { passages: [], retrievalMode: 'keyword', effectiveScope };
    }

    const maxIndex = params.boundary.permittedMaxSegmentIndex;
    const allowAll = params.boundary.allowSpoilers;

    if (effectiveScope === 'READ_SUMMARY' || effectiveScope === 'FULL_BOOK') {
      const chronological = await this.loadChronologicalCoverage({
        bookId: params.bookId,
        maxIndex,
        allowAll,
        currentSegmentIndex: params.boundary.currentSegmentIndex,
      });
      if (chronological.length > 0) {
        return {
          passages: chronological,
          retrievalMode: 'keyword',
          effectiveScope,
        };
      }
    }

    const anchoredPassages = await this.loadAnchoredNeighborhood({
      bookId: params.bookId,
      currentSegmentIndex: params.boundary.currentSegmentIndex,
      maxIndex,
      allowAll,
    });

    const mergeUnique = (
      primary: RetrievedPassage[],
      secondary: RetrievedPassage[],
    ): RetrievedPassage[] => {
      const seen = new Set<string>();
      const out: RetrievedPassage[] = [];
      for (const item of [...primary, ...secondary]) {
        if (seen.has(item.textSegmentId)) continue;
        seen.add(item.textSegmentId);
        out.push(item);
      }
      return out;
    };

    const embeddingCount = await this.prisma.bookEmbedding.count({
      where: { bookId: params.bookId },
    });

    if (embeddingCount > 0 && this.sarvamHttp.isConfigured()) {
      try {
        const queryVec = await this.embeddings.embedQuery(params.query, {
          userId: params.userId,
          bookId: params.bookId,
        });
        const vectorLiteral = toPgVectorLiteral(queryVec.embedding);

        const rows = allowAll
          ? await this.prisma.$queryRaw<PgVectorSearchRow[]>`
              SELECT
                ts.id AS text_segment_id,
                ts.segment_index,
                p.page_number,
                c.title AS chapter_title,
                ts.text,
                (1 - (be.embedding <=> ${vectorLiteral}::vector))::float8 AS similarity
              FROM book_embeddings be
              JOIN text_segments ts ON ts.id = be.text_segment_id
              LEFT JOIN chapters c ON c.id = ts.chapter_id
              LEFT JOIN pages p ON p.id = ts.page_id
              WHERE be.book_id = ${params.bookId}::uuid
              ORDER BY be.embedding <=> ${vectorLiteral}::vector ASC
              LIMIT ${params.topK}
            `
          : await this.prisma.$queryRaw<PgVectorSearchRow[]>`
              SELECT
                ts.id AS text_segment_id,
                ts.segment_index,
                p.page_number,
                c.title AS chapter_title,
                ts.text,
                (1 - (be.embedding <=> ${vectorLiteral}::vector))::float8 AS similarity
              FROM book_embeddings be
              JOIN text_segments ts ON ts.id = be.text_segment_id
              LEFT JOIN chapters c ON c.id = ts.chapter_id
              LEFT JOIN pages p ON p.id = ts.page_id
              WHERE be.book_id = ${params.bookId}::uuid
                AND ts.segment_index <= ${maxIndex}
              ORDER BY be.embedding <=> ${vectorLiteral}::vector ASC
              LIMIT ${params.topK}
            `;

        if (rows.length > 0) {
          const semanticPassages: RetrievedPassage[] = rows.map((row) => ({
            textSegmentId: row.text_segment_id,
            segmentIndex: Number(row.segment_index),
            pageNumber: row.page_number ?? null,
            chapterTitle: row.chapter_title ?? null,
            text: row.text,
            relevanceScore: Math.max(0, Math.min(1, Number(row.similarity) || 0)),
            retrievalMode: 'semantic',
          }));

          return {
            retrievalMode: 'semantic',
            effectiveScope,
            passages:
              effectiveScope === 'CURRENT_PASSAGE'
                ? mergeUnique(anchoredPassages, semanticPassages)
                : mergeUnique(anchoredPassages.slice(0, 3), semanticPassages),
          };
        }
      } catch (error) {
        this.logger.warn(
          `pgvector semantic retrieval fell back to keyword search: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    if (effectiveScope === 'CURRENT_PASSAGE' && anchoredPassages.length > 0) {
      return {
        retrievalMode: 'keyword',
        effectiveScope,
        passages: anchoredPassages,
      };
    }

    // Permitted keyword fallback (never leaks segments past maxIndex unless allowAll)
    const terms = params.query
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.replace(/[^\p{L}\p{N}]/gu, ''))
      .filter((t) => t.length >= 3)
      .slice(0, 6);

    const matchedSegments = await this.prisma.textSegment.findMany({
      where: {
        bookId: params.bookId,
        ...(!allowAll ? { segmentIndex: { lte: maxIndex } } : {}),
        ...(terms.length > 0
          ? {
              OR: terms.map((term) => ({
                text: { contains: term, mode: 'insensitive' as const },
              })),
            }
          : {}),
      },
      orderBy: { segmentIndex: 'desc' },
      take: params.topK,
      include: {
        chapter: { select: { title: true } },
        page: { select: { pageNumber: true } },
      },
    });

    const fallbackRows =
      matchedSegments.length > 0
        ? matchedSegments
        : await this.prisma.textSegment.findMany({
            where: {
              bookId: params.bookId,
              ...(!allowAll ? { segmentIndex: { lte: maxIndex } } : {}),
            },
            orderBy: { segmentIndex: 'desc' },
            take: params.topK,
            include: {
              chapter: { select: { title: true } },
              page: { select: { pageNumber: true } },
            },
          });

    const fallbackPassages: RetrievedPassage[] = fallbackRows.map((seg, idx) => ({
      textSegmentId: seg.id,
      segmentIndex: seg.segmentIndex,
      pageNumber: seg.page?.pageNumber ?? null,
      chapterTitle: seg.chapter?.title ?? null,
      text: seg.text,
      relevanceScore: Number(Math.max(0.1, 0.9 - idx * 0.1).toFixed(4)),
      retrievalMode: 'keyword',
    }));

    return {
      retrievalMode: 'keyword',
      effectiveScope,
      passages: mergeUnique(anchoredPassages, fallbackPassages),
    };
  }

  private async preparePromptAndContext(
    userId: string,
    conversationId: string,
    input: SendCompanionMessageInput,
  ) {
    this.prisma.ensureConfigured();

    const conversation = await this.findOwnedConversation(userId, conversationId);
    const book = await this.assertBookOwnership(userId, conversation.bookId);

    const [prefs, boundary, recentMessages] = await Promise.all([
      this.prisma.userPreference.findUnique({
        where: { userId },
        select: {
          companionPersonality: true,
          companionMode: true,
          companionVoiceEnabled: true,
          narratorId: true,
        },
      }),
      this.resolveReadingBoundary({
        userId,
        bookId: book.id,
        conversationSpoilerPermission: conversation.spoilerPermission,
        requestedSegmentId: input.currentSegmentId,
      }),
      this.prisma.message.findMany({
        where: { conversationId: conversation.id },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    const requestedScope: CompanionContextScope =
      input.contextScope !== 'AUTO'
        ? input.contextScope
        : input.helpAction === 'DEFINE_WORD' || input.helpAction === 'EXPLAIN_PARAGRAPH'
          ? 'CURRENT_PASSAGE'
          : input.helpAction === 'SUMMARIZE_CHAPTER'
            ? 'READ_SUMMARY'
            : 'AUTO';

    const { passages: rawPassages, retrievalMode, effectiveScope } = await this.retrievePassages({
      userId,
      bookId: book.id,
      query: input.targetText ? `${input.content}\n${input.targetText}` : input.content,
      boundary,
      topK: input.topK,
      contextScope: requestedScope,
    });

    const requestedLang = input.targetLanguage?.trim();
    const effectiveBookLanguage = requestedLang || book.language;
    let passages = rawPassages;
    if (
      requestedLang &&
      requestedLang.toLowerCase().split('-')[0] !== (book.language || 'en-IN').toLowerCase().split('-')[0] &&
      rawPassages.length > 0 &&
      typeof this.prisma.translation?.findMany === 'function'
    ) {
      const translatedRows = await this.prisma.translation.findMany({
        where: {
          targetLanguage: requestedLang,
          textSegmentId: { in: rawPassages.map((p) => p.textSegmentId) },
        },
        select: { textSegmentId: true, translatedText: true },
      });
      const transMap = new Map(translatedRows.map((r) => [r.textSegmentId, r.translatedText]));
      passages = rawPassages.map((p) => ({
        ...p,
        text: transMap.get(p.textSegmentId) || p.text,
      }));
    }

    let eligibleSegmentCount = boundary.totalSegments;
    let currentSegmentOrdinal = boundary.totalSegments;
    if (!boundary.allowSpoilers && typeof this.prisma.textSegment?.count === 'function') {
      const [eligibleCnt, currentOrd] = await Promise.all([
        this.prisma.textSegment.count({
          where: { bookId: book.id, segmentIndex: { lte: boundary.permittedMaxSegmentIndex } },
        }),
        this.prisma.textSegment.count({
          where: { bookId: book.id, segmentIndex: { lte: boundary.currentSegmentIndex } },
        }),
      ]);
      eligibleSegmentCount = Math.min(boundary.totalSegments, Math.max(0, eligibleCnt));
      currentSegmentOrdinal = Math.min(boundary.totalSegments, Math.max(0, currentOrd));
    } else if (
      boundary.allowSpoilers &&
      typeof this.prisma.textSegment?.count === 'function' &&
      boundary.currentSegmentIndex >= 0
    ) {
      const currentOrd = await this.prisma.textSegment.count({
        where: { bookId: book.id, segmentIndex: { lte: boundary.currentSegmentIndex } },
      });
      currentSegmentOrdinal = Math.min(boundary.totalSegments, Math.max(0, currentOrd));
    }

    const userMessage = await this.prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: 'USER',
        content: input.content,
        inputType: input.inputType,
      },
    });

    const companionMode: CompanionMode =
      conversation.companionMode ?? prefs?.companionMode ?? 'BALANCED';
    const personality = prefs?.companionPersonality ?? 'Friendly & Curious';

    const systemPrompt = `${this.buildSystemPrompt({
      bookTitle: book.title,
      bookAuthor: book.author,
      personality,
      companionMode,
      interactionMode: input.interactionMode,
      boundary,
      eligibleSegmentCount,
      effectiveScope,
      helpAction: input.helpAction,
      targetText: input.targetText,
      passages,
      retrievalMode,
    })}${
      requestedLang &&
      requestedLang.toLowerCase().split('-')[0] !== (book.language || 'en-IN').toLowerCase().split('-')[0]
        ? `\n\nACTIVE TRANSLATION LANGUAGE: ${requestedLang}. Respond naturally in ${requestedLang} using the translated passages above.`
        : ''
    }`;

    const historyMessages: SarvamChatMessage[] = recentMessages
      .reverse()
      .map((msg) => ({
        role: msg.role === 'USER' ? ('user' as const) : ('assistant' as const),
        content: msg.content,
      }));

    const promptMessages: SarvamChatMessage[] = [
      { role: 'system', content: systemPrompt },
      ...historyMessages,
      { role: 'user', content: input.content },
    ];

    const userMessageResponse = await this.toMessageResponse(userId, userMessage);

    return {
      conversation,
      book: { ...book, language: effectiveBookLanguage },
      boundary,
      eligibleSegmentCount,
      currentSegmentOrdinal,
      effectiveScope,
      passages,
      retrievalMode,
      companionMode,
      preferredNarratorId: prefs?.narratorId ?? DEFAULT_NARRATOR_ID,
      companionVoiceEnabled: prefs?.companionVoiceEnabled ?? true,
      promptMessages,
      userMessageResponse,
    };
  }

  private async persistAssistantOutcome(params: {
    userId: string;
    conversationId: string;
    bookId: string;
    bookLanguage: string;
    content: string;
    modelName: string;
    tokenUsage: number | null;
    passages: RetrievedPassage[];
    responseMode: 'TEXT' | 'VOICE';
    narratorId: string;
    companionVoiceEnabled: boolean;
  }): Promise<CompanionMessageResponse> {
    const assistantMsg = await this.prisma.message.create({
      data: {
        conversationId: params.conversationId,
        role: 'ASSISTANT',
        content: params.content,
        inputType: 'TEXT',
        modelProvider: SARVAM_PROVIDER,
        modelName: params.modelName,
        tokenUsage: params.tokenUsage,
      },
    });

    if (params.passages.length > 0 && typeof this.prisma.companionContext?.createMany === 'function') {
      await this.prisma.companionContext.createMany({
        data: params.passages.map((p) => ({
          messageId: assistantMsg.id,
          textSegmentId: p.textSegmentId,
          relevanceScore: p.relevanceScore,
        })),
      });
    }

    let finalMessage = assistantMsg;
    if (params.responseMode === 'VOICE' && params.companionVoiceEnabled) {
      try {
        const narrator = await this.prisma.narrator.findUnique({
          where: { id: params.narratorId },
        });
        const speaker = narrator?.providerVoiceId ?? 'simran_en_customer';
        const spokenText = splitTextForBulbul(params.content, 2400)[0] ?? params.content.slice(0, 2400);

        const tts = await this.bulbul.synthesizeSpeech({
          text: spokenText,
          speaker,
          targetLanguageCode: params.bookLanguage || narrator?.language || 'en-IN',
          userId: params.userId,
          bookId: params.bookId,
        });

        const uploaded = await this.storage.uploadAudioFile({
          userId: params.userId,
          bookId: params.bookId,
          audioId: `companion-${assistantMsg.id}`,
          body: tts.audioBuffer,
          contentType: tts.contentType,
          extension: 'mp3',
          upsert: true,
        });

        finalMessage = await this.prisma.message.update({
          where: { id: assistantMsg.id },
          data: { audioStorageKey: uploaded.storageKey },
        });
      } catch (error) {
        this.logger.warn(
          `Companion voice synthesis failed (returning text reply): ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    await this.prisma.conversation.update({
      where: { id: params.conversationId },
      data: { updatedAt: new Date() },
    });

    const contexts: CompanionContextCitation[] = params.passages.map((p) => ({
      textSegmentId: p.textSegmentId,
      segmentIndex: p.segmentIndex,
      pageNumber: p.pageNumber,
      snippet: p.text.slice(0, 180),
      relevanceScore: p.relevanceScore,
    }));

    return this.toMessageResponse(params.userId, finalMessage, contexts);
  }

  private buildSystemPrompt(params: {
    bookTitle: string;
    bookAuthor: string | null;
    personality: string;
    companionMode: CompanionMode;
    interactionMode?: 'COMPANION' | 'NARRATOR_ASK';
    boundary: ReadingBoundaryState;
    eligibleSegmentCount: number;
    effectiveScope: CompanionContextScope;
    helpAction?: ReaderHelpAction;
    targetText?: string;
    passages: RetrievedPassage[];
    retrievalMode: 'semantic' | 'keyword';
  }): string {
    const authorPart = params.bookAuthor ? ` by ${params.bookAuthor}` : '';
    const isNarratorAsk = params.interactionMode === 'NARRATOR_ASK';
    const modeDirective = isNarratorAsk
      ? 'Narrator Ask Mode: The reader paused audiobook narration to ask you a direct question. Answer concisely (2-4 natural, conversational sentences) in the same narrator voice, without generic chatbot greetings like "Certainly!" or "I would be delighted". If the permitted excerpts do not reveal the answer yet, state clearly that the book has not revealed that information yet.'
      : params.companionMode === 'SILENT'
        ? 'Companion Mode: SILENT. Give a clear, direct, concise explanation (2-3 crisp sentences) grounded in the text.'
        : params.companionMode === 'TALKATIVE'
          ? 'Companion Mode: TALKATIVE. Respond warmly with a rich explanation tailored to the reader and end with one short thought-provoking question.'
          : 'Companion Mode: BALANCED. Explain ideas clearly and thoroughly in everyday language tailored directly to what the reader asked.';

    const helpActionDirective =
      params.helpAction === 'DEFINE_WORD'
        ? `Reader Help Mode (DEFINE_WORD):${
            params.targetText ? ` Target word/phrase: "${params.targetText}".` : ''
          } Define the word clearly in plain language, explain how it is used in the active passage, and never reveal anything beyond the allowed reading boundary.`
        : params.helpAction === 'EXPLAIN_PARAGRAPH'
          ? `Reader Help Mode (EXPLAIN_PARAGRAPH):${
              params.targetText
                ? ` Target paragraph excerpt: "${params.targetText.slice(0, 600)}".`
                : ''
            } Break down the core meaning, imagery, or argument in plain language and connect it only to what has been read so far.`
          : params.helpAction === 'SUMMARIZE_CHAPTER'
            ? `Reader Help Mode (SUMMARIZE_CHAPTER): Summarize ${
                params.boundary.currentSectionTitle ?? 'the current chapter or section'
              } using only the eligible read segments (1 to ${params.eligibleSegmentCount} of ${
                params.boundary.totalSegments
              }). If spoiler protection is ON and the chapter extends past the reader's progress, summarize only up to their current position.`
            : '';

    const scopeDirective =
      params.effectiveScope === 'CURRENT_PASSAGE'
        ? 'Reader Intent: Explain the active passage highlighted right now (`[ACTIVE PASSAGE]`), clarifying the core idea, nuance, and examples in simple natural language.'
        : params.effectiveScope === 'READ_SUMMARY'
          ? `Reader Intent: Provide a coherent chronological summary and explanation covering everything the reader has reached so far (Segments 1 to ${params.eligibleSegmentCount} of ${params.boundary.totalSegments}).`
          : params.effectiveScope === 'FULL_BOOK' && params.boundary.allowSpoilers
            ? `Reader Intent: Full-book discussion unlocked. Synthesize the overarching context across all ${params.boundary.totalSegments} segments of the book.`
            : params.effectiveScope === 'FULL_BOOK'
              ? `Reader Intent: Reader asked for broader/full context, while Spoiler Protection is currently ON at ${params.eligibleSegmentCount} of ${params.boundary.totalSegments} processed segments. Answer thoroughly using all ${params.eligibleSegmentCount} read segments, and mention at the end that later chapters are already processed if they choose to disable Spoiler Protection.`
              : 'Reader Intent: Answer accurately using the active passage and most relevant retrieved excerpts below.';

    const spoilerDirective = params.boundary.allowSpoilers
      ? `Spoiler protection is OFF. All ${params.boundary.totalSegments} processed segments of the book are available.`
      : `Spoiler protection is ON (SERVER-ENFORCED). Eligible content is capped at ${params.eligibleSegmentCount} of ${params.boundary.totalSegments} processed segments (${
          params.boundary.currentSectionTitle ?? 'Current section'
        }). Never reveal events beyond the eligible excerpts below.`;

    const formattedPassages =
      params.passages.length > 0
        ? params.passages
            .map((p) => {
              const activeTag =
                p.segmentIndex === params.boundary.currentSegmentIndex
                  ? ' | ACTIVE PASSAGE'
                  : '';
              return `[Segment ${p.segmentIndex + 1}${activeTag}${
                p.chapterTitle ? ` | ${p.chapterTitle}` : ''
              }${p.pageNumber ? ` | Page ${p.pageNumber}` : ''}]\n${p.text}`;
            })
            .join('\n\n')
        : 'No matching excerpts were retrieved within the permitted reading range.';

    return [
      `You are Reamora's AI Story Companion (${params.personality}) discussing "${params.bookTitle}"${authorPart}.`,
      modeDirective,
      helpActionDirective,
      scopeDirective,
      'Clarity & Voice Directive: Explain concepts so any listener can easily understand. Write in clean natural sentences (no markdown bullets, headings, asterisks, or raw code formatting) so replies sound natural when read aloud.',
      spoilerDirective,
      `Retrieval Mode: ${params.retrievalMode}. Ground every point in the supplied book excerpts below:`,
      '--- BOOK EXCERPTS ---',
      formattedPassages,
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  private temperatureForMode(mode: CompanionMode): number {
    if (mode === 'SILENT') return 0.25;
    if (mode === 'TALKATIVE') return 0.6;
    return 0.45;
  }

  private maxTokensForMode(mode: CompanionMode): number {
    if (mode === 'SILENT') return 600;
    if (mode === 'TALKATIVE') return 2600;
    return 1800;
  }

  private async assertBookOwnership(userId: string, bookId: string) {
    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(userId, bookId),
      select: { id: true, title: true, author: true, language: true },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    return book;
  }

  private async findOwnedConversation(
    userId: string,
    conversationId: string,
  ): Promise<Conversation> {
    this.prisma.ensureConfigured();

    const conv = await this.prisma.conversation.findFirst({
      where: {
        id: conversationId,
        userId,
        book: { isDeleted: false },
      },
    });

    if (!conv) {
      throw new NotFoundException({
        code: 'CONVERSATION_NOT_FOUND',
        message: 'Conversation not found.',
      });
    }

    return conv;
  }

  private toConversationResponse(row: Conversation): ConversationResponse {
    return {
      id: row.id,
      bookId: row.bookId,
      userId: row.userId,
      title: row.title,
      companionMode: row.companionMode,
      spoilerPermission: row.spoilerPermission,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async toMessageResponse(
    userId: string,
    msg: Message & {
      companionContexts?: Array<{
        textSegmentId: string;
        relevanceScore: unknown;
        textSegment?: {
          id: string;
          segmentIndex: number;
          text: string;
          page: { pageNumber: number } | null;
        };
      }>;
    },
    explicitContexts?: CompanionContextCitation[],
  ): Promise<CompanionMessageResponse> {
    let audioUrl: string | null = null;
    if (msg.audioStorageKey) {
      this.storage.assertUserOwnsStorageKey(userId, msg.audioStorageKey);
      const signed = await this.storage.createSignedDownloadUrl({
        key: msg.audioStorageKey,
      });
      audioUrl = signed.downloadUrl;
    }

    const contexts: CompanionContextCitation[] =
      explicitContexts ??
      (msg.companionContexts ?? []).map((ctx) => ({
        textSegmentId: ctx.textSegmentId,
        segmentIndex: ctx.textSegment?.segmentIndex,
        pageNumber: ctx.textSegment?.page?.pageNumber ?? null,
        snippet: ctx.textSegment?.text.slice(0, 180),
        relevanceScore:
          ctx.relevanceScore !== null && ctx.relevanceScore !== undefined
            ? Number(ctx.relevanceScore)
            : null,
      }));

    return {
      id: msg.id,
      conversationId: msg.conversationId,
      role: msg.role,
      content: msg.content,
      inputType: msg.inputType,
      audioStorageKey: msg.audioStorageKey,
      audioUrl,
      audioStreamUrl: msg.audioStorageKey
        ? `/api/v1/conversations/${msg.conversationId}/messages/${msg.id}/audio`
        : null,
      modelProvider: msg.modelProvider,
      modelName: msg.modelName,
      tokenUsage: msg.tokenUsage,
      contexts,
      createdAt: msg.createdAt.toISOString(),
    };
  }
}
