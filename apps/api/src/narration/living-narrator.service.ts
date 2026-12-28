import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { buildReadableBookWhere } from '../books/book-access.util.js';
import { CacheService } from '../cache/cache.module.js';
import { CompanionService } from '../companion/companion.service.js';
import { DEFAULT_NARRATOR_ID } from '../narrators/narrators.seed.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BulbulService } from '../sarvam/bulbul/bulbul.service.js';
import { SarvamLlmService } from '../sarvam/llm/sarvam-llm.service.js';
import { StorageService } from '../storage/storage.service.js';
import type { NarrationEmotion } from './emotion-analysis.schemas.js';
import { EmotionAnalysisService } from './emotion-analysis.service.js';
import { mapEmotionToBulbulDelivery } from './emotion-delivery-mapper.js';
import {
  type EvaluateReactionInput,
  type EvaluateReactionResponse,
  type NarratorChattinessLevel,
  type NarratorReactionResponse,
  parseReactionDecisionResponse,
  type ReactionTiming,
} from './living-narrator.schemas.js';

interface ChattinessPolicy {
  minEmotionIntensity: number;
  minImportance: number;
  minSegmentGap: number;
  eligibleEmotions: ReadonlySet<NarrationEmotion>;
}

export const CHATTINESS_POLICIES: Record<
  Exclude<NarratorChattinessLevel, 'NONE'>,
  ChattinessPolicy
> = {
  MEDIUM: {
    minEmotionIntensity: 0.55,
    minImportance: 0.68,
    minSegmentGap: 5,
    eligibleEmotions: new Set<NarrationEmotion>([
      'surprise',
      'suspense',
      'sadness',
      'excitement',
      'anger',
      'fear',
      'humour',
    ]),
  },
  MORE: {
    minEmotionIntensity: 0.4,
    minImportance: 0.48,
    minSegmentGap: 2,
    eligibleEmotions: new Set<NarrationEmotion>([
      'surprise',
      'suspense',
      'sadness',
      'excitement',
      'anger',
      'fear',
      'humour',
      'romance',
      'happy',
    ]),
  },
};

const SKIP_CACHE_TTL_SECONDS = 3600;
const REACTION_URL_CACHE_TTL_SECONDS = 720;

@Injectable()
export class LivingNarratorService {
  private readonly logger = new Logger(LivingNarratorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly emotionAnalysis: EmotionAnalysisService,
    private readonly companionService: CompanionService,
    private readonly bulbul: BulbulService,
    private readonly storage: StorageService,
    private readonly configService: ConfigService,
    @Optional() @Inject(SarvamLlmService) private readonly llm?: SarvamLlmService,
    @Optional() @Inject(CacheService) private readonly cache?: CacheService,
  ) {}

  async evaluateAndGenerateReaction(
    userId: string,
    bookId: string,
    input: EvaluateReactionInput,
  ): Promise<EvaluateReactionResponse> {
    const startedAt = Date.now();
    this.prisma.ensureConfigured();

    const [book, targetSegment, userRow, userPrefs] = await Promise.all([
      this.prisma.book.findFirst({
        where: buildReadableBookWhere(userId, bookId),
        select: { id: true, title: true, author: true, language: true },
      }),
      this.prisma.textSegment.findFirst({
        where: { id: input.textSegmentId, bookId },
        include: { chapter: { select: { title: true } } },
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { displayName: true },
      }),
      this.prisma.userPreference.findUnique({
        where: { userId },
        select: {
          narratorId: true,
          narratorChattiness: true,
          companionPersonality: true,
          narrationSpeed: true,
          language: true,
        },
      }),
    ]);

    if (!book) {
      throw new NotFoundException({ code: 'BOOK_NOT_FOUND', message: 'Book not found.' });
    }
    if (!targetSegment) {
      throw new NotFoundException({
        code: 'TEXT_SEGMENT_NOT_FOUND',
        message: 'Text segment does not belong to this book.',
      });
    }

    const chattiness: NarratorChattinessLevel =
      input.chattiness ?? userPrefs?.narratorChattiness ?? 'MEDIUM';

    if (chattiness === 'NONE') {
      return {
        eligible: false,
        chattiness: 'NONE',
        reason: 'CHATTINESS_NONE',
        cached: false,
        reaction: null,
        metrics: { llmInvoked: false, ttsInvoked: false, latencyMs: Date.now() - startedAt, tokensUsed: 0 },
      };
    }

    const policy = CHATTINESS_POLICIES[chattiness];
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

    // Strict spoiler protection: verify reading boundary before returning or generating any reaction
    const boundary = await this.companionService.resolveReadingBoundary({
      userId,
      bookId: book.id,
      conversationSpoilerPermission: false,
      requestedSegmentId: targetSegment.id,
    });

    if (
      !boundary.allowSpoilers &&
      targetSegment.segmentIndex > boundary.permittedMaxSegmentIndex
    ) {
      return {
        eligible: false,
        chattiness,
        reason: 'BEYOND_READING_BOUNDARY',
        cached: false,
        reaction: null,
        metrics: { llmInvoked: false, ttsInvoked: false, latencyMs: Date.now() - startedAt, tokensUsed: 0 },
      };
    }

    // 1. Cooldown check — avoid frequent interruptions across consecutive segments
    const previousReaction =
      typeof this.prisma.narratorReaction?.findFirst === 'function'
        ? await this.prisma.narratorReaction.findFirst({
            where: {
              userId,
              bookId: book.id,
              segmentIndex: { lt: targetSegment.segmentIndex },
              generationStatus: 'COMPLETED',
            },
            orderBy: { segmentIndex: 'desc' },
            select: { segmentIndex: true },
          })
        : null;

    if (
      previousReaction &&
      targetSegment.segmentIndex - previousReaction.segmentIndex < policy.minSegmentGap
    ) {
      return {
        eligible: false,
        chattiness,
        reason: 'COOLDOWN_ACTIVE',
        cached: false,
        reaction: null,
        metrics: { llmInvoked: false, ttsInvoked: false, latencyMs: Date.now() - startedAt, tokensUsed: 0 },
      };
    }

    // 2. Prevent duplicate reactions for the same passage + user + narrator,
    // while still honoring current chattiness thresholds
    const existing =
      typeof this.prisma.narratorReaction?.findUnique === 'function'
        ? await this.prisma.narratorReaction.findUnique({
            where: {
              userId_textSegmentId_narratorId: {
                userId,
                textSegmentId: targetSegment.id,
                narratorId: narrator.id,
              },
            },
          })
        : null;

    if (existing && existing.generationStatus === 'COMPLETED' && existing.audioStorageKey) {
      if (Number(existing.importance) < policy.minImportance) {
        return {
          eligible: false,
          chattiness,
          reason: 'LOW_SIGNIFICANCE',
          cached: true,
          reaction: null,
          metrics: { llmInvoked: false, ttsInvoked: false, latencyMs: Date.now() - startedAt, tokensUsed: 0 },
        };
      }
      const signed = await this.getSignedReactionUrl(userId, existing.id, existing.audioStorageKey);
      return {
        eligible: true,
        chattiness,
        reason: 'CACHED_REACTION',
        cached: true,
        reaction: this.toResponse(existing, signed.downloadUrl, signed.expiresAt),
        metrics: { llmInvoked: false, ttsInvoked: false, latencyMs: Date.now() - startedAt, tokensUsed: 0 },
      };
    }

    const skipCacheKey = `living-narrator:skip:v1:${userId}:${targetSegment.id}:${chattiness}`;
    const cachedSkip = await this.cache?.getJson<{ reason: string }>(skipCacheKey);
    if (cachedSkip) {
      return {
        eligible: false,
        chattiness,
        reason: cachedSkip.reason,
        cached: true,
        reaction: null,
        metrics: { llmInvoked: false, ttsInvoked: false, latencyMs: Date.now() - startedAt, tokensUsed: 0 },
      };
    }

    // 3. Reuse Phase 1 EmotionAnalysisService (never duplicate emotion analysis)
    const contextRows = await this.prisma.textSegment.findMany({
      where: {
        bookId: book.id,
        segmentIndex: {
          gte: Math.max(0, targetSegment.segmentIndex - 2),
          lte: targetSegment.segmentIndex + 1,
        },
      },
      orderBy: { segmentIndex: 'asc' },
      select: { id: true, segmentIndex: true, text: true },
    });

    const previousSegments = contextRows.filter(
      (r) => r.segmentIndex < targetSegment.segmentIndex,
    );
    const nextSegments = contextRows.filter(
      (r) => r.segmentIndex > targetSegment.segmentIndex,
    );

    const emotionResult = await this.emotionAnalysis.analyzeSegment({
      bookId: book.id,
      bookTitle: book.title,
      target: {
        id: targetSegment.id,
        segmentIndex: targetSegment.segmentIndex,
        text: targetSegment.text,
      },
      previousSegments,
      nextSegments,
      userId,
    });

    const analysis = emotionResult.analysis;

    // Pre-filter ordinary passages and mid-dialogue interruptions before invoking LLM
    const hasEligibleEmotion = policy.eligibleEmotions.has(analysis.emotion);
    if (
      (!hasEligibleEmotion && analysis.intensity < policy.minEmotionIntensity + 0.1) ||
      analysis.intensity < policy.minEmotionIntensity
    ) {
      await this.cache?.setJson(
        skipCacheKey,
        { reason: 'LOW_SIGNIFICANCE' },
        SKIP_CACHE_TTL_SECONDS,
      );
      return {
        eligible: false,
        chattiness,
        reason: 'LOW_SIGNIFICANCE',
        cached: false,
        reaction: null,
        metrics: { llmInvoked: false, ttsInvoked: false, latencyMs: Date.now() - startedAt, tokensUsed: 0 },
      };
    }

    if (analysis.is_dialogue && !analysis.pause_after && analysis.intensity < 0.85) {
      await this.cache?.setJson(
        skipCacheKey,
        { reason: 'DIALOGUE_PROTECTION' },
        SKIP_CACHE_TTL_SECONDS,
      );
      return {
        eligible: false,
        chattiness,
        reason: 'DIALOGUE_PROTECTION',
        cached: false,
        reaction: null,
        metrics: { llmInvoked: false, ttsInvoked: false, latencyMs: Date.now() - startedAt, tokensUsed: 0 },
      };
    }

    if (!this.llm) {
      return {
        eligible: false,
        chattiness,
        reason: 'LLM_UNAVAILABLE',
        cached: false,
        reaction: null,
        metrics: { llmInvoked: false, ttsInvoked: false, latencyMs: Date.now() - startedAt, tokensUsed: 0 },
      };
    }

    // 4. Bounded spoiler-safe context (strictly <= permittedMaxSegmentIndex & <= targetSegment.segmentIndex)
    const permittedCeiling = boundary.allowSpoilers
      ? targetSegment.segmentIndex
      : Math.min(boundary.permittedMaxSegmentIndex, targetSegment.segmentIndex);

    const recentPastRows = await this.prisma.textSegment.findMany({
      where: {
        bookId: book.id,
        segmentIndex: {
          gte: Math.max(0, permittedCeiling - 3),
          lte: permittedCeiling,
        },
      },
      orderBy: { segmentIndex: 'asc' },
      select: { segmentIndex: true, text: true },
    });

    const recentReactions =
      typeof this.prisma.narratorReaction?.findMany === 'function'
        ? await this.prisma.narratorReaction.findMany({
            where: { userId, bookId: book.id, generationStatus: 'COMPLETED' },
            orderBy: { segmentIndex: 'desc' },
            take: 5,
            select: { reactionText: true, reactionType: true },
          })
        : [];

    const readerName =
      userRow?.displayName && userRow.displayName.trim().toLowerCase() !== 'reader'
        ? userRow.displayName.trim().split(/\s+/)[0]
        : null;

    let tokensUsed = 0;

    try {
      const completion = await this.llm.generateCompletion({
        userId,
        bookId: book.id,
        temperature: 0.45,
        maxTokens: 260,
        reasoningEffort: 'none',
        messages: [
          {
            role: 'system',
            content: [
              `You are ${narrator.name}, the Living Narrator of "${book.title}"${book.author ? ` by ${book.author}` : ''}.`,
              `Persona: ${narrator.description || userPrefs?.companionPersonality || 'Warm, thoughtful literary companion'}.`,
              `Language: ${narrator.language || book.language || 'en-IN'}. Chattiness mode: ${chattiness}.`,
              readerName ? `Reader first name: ${readerName} (use sparingly and naturally, never force it).` : 'Do not invent a name for the reader.',
              'Decide if the just-completed passage warrants a brief, natural spoken reaction (1-2 concise sentences).',
              'Rules:',
              '- Only react to genuinely surprising twists, betrayals, emotional peaks, discoveries, or sharp character moments.',
              '- Never invent events, never summarize what the reader just heard, never spoil anything beyond the provided passages.',
              '- Avoid generic chatbot filler ("Wow, that was crazy!", "As an AI..."). Speak like a calm, perceptive reading partner.',
              '- Output STRICT JSON matching: {"reaction_worthy": boolean, "reaction_type": "unexpected_betrayal"|"unexpected_revelation"|"emotional_moment"|"humorous_moment"|"character_decision"|"important_discovery"|"plot_twist"|"memorable_passage", "importance": 0..1, "reaction_text": string, "emotion": "neutral"|"happy"|"excitement"|"sadness"|"anger"|"fear"|"suspense"|"surprise"|"romance"|"humour"|"calmness", "safe_to_reveal": boolean, "recommended_timing": "after_segment"|"end_of_paragraph"|"chapter_break"|"dialogue_break"}.',
            ].join('\n'),
          },
          {
            role: 'user',
            content: [
              `Phase 1 Narrative Analysis: emotion=${analysis.emotion}, intensity=${analysis.intensity}, summary="${analysis.context_summary}"`,
              recentReactions.length > 0
                ? `Recent reactions already spoken (do NOT repeat similar phrasing): ${recentReactions.map((r) => `"${r.reactionText}"`).join(' | ')}`
                : 'No prior reactions in this book yet.',
              'Bounded Story Context (up to current passage only):',
              ...recentPastRows.map((r) => `[Segment ${r.segmentIndex + 1}] ${r.text.slice(0, 500)}`),
            ].join('\n\n'),
          },
        ],
      });

      tokensUsed = completion.totalTokens ?? 0;
      const { decision, valid } = parseReactionDecisionResponse(completion.content);

      if (
        !valid ||
        !decision.reaction_worthy ||
        !decision.safe_to_reveal ||
        decision.importance < policy.minImportance ||
        !decision.reaction_text
      ) {
        await this.cache?.setJson(
          skipCacheKey,
          { reason: 'MODEL_DECLINED' },
          SKIP_CACHE_TTL_SECONDS,
        );
        return {
          eligible: false,
          chattiness,
          reason: 'MODEL_DECLINED',
          cached: false,
          reaction: null,
          metrics: { llmInvoked: true, ttsInvoked: false, latencyMs: Date.now() - startedAt, tokensUsed },
        };
      }

      // 5. Synthesize reaction audio using the SAME selected Bulbul narrator voice + Phase 1 emotion delivery
      const reactionEmotion: NarrationEmotion =
        decision.emotion !== 'neutral' ? decision.emotion : analysis.emotion;
      const delivery = mapEmotionToBulbulDelivery(
        decision.reaction_text,
        {
          ...analysis,
          emotion: reactionEmotion,
          intensity: Math.min(0.85, Math.max(0.45, decision.importance)),
          pause_before: false,
        },
        input.speed ?? (userPrefs ? Number(userPrefs.narrationSpeed) : 1.0),
      );

      const tts = await this.bulbul.synthesizeSpeech({
        text: delivery.preparedText,
        speaker: narrator.providerVoiceId,
        targetLanguageCode: narrator.language || book.language,
        pace: delivery.pace,
        pitch: delivery.pitch,
        loudness: delivery.loudness,
        temperature: delivery.temperature,
        enablePreprocessing: delivery.enablePreprocessing,
        model: this.configService.get<string>('SARVAM_TTS_MODEL') ?? 'bulbul:v4-flash',
        userId,
        bookId: book.id,
      });

      const reactionId = randomUUID();
      const uploaded = await this.storage.uploadAudioFile({
        userId,
        bookId: book.id,
        audioId: `reaction-${reactionId}`,
        body: tts.audioBuffer,
        contentType: tts.contentType,
        extension: 'mp3',
        upsert: true,
      });

      const saved = await this.prisma.narratorReaction.upsert({
        where: {
          userId_textSegmentId_narratorId: {
            userId,
            textSegmentId: targetSegment.id,
            narratorId: narrator.id,
          },
        },
        create: {
          id: reactionId,
          userId,
          bookId: book.id,
          textSegmentId: targetSegment.id,
          narratorId: narrator.id,
          segmentIndex: targetSegment.segmentIndex,
          chattinessLevel: chattiness,
          reactionType: decision.reaction_type,
          importance: decision.importance,
          reactionText: decision.reaction_text,
          emotion: reactionEmotion,
          recommendedTiming: decision.recommended_timing,
          permittedMaxSegmentIndex: permittedCeiling,
          audioStorageKey: uploaded.storageKey,
          generationStatus: 'COMPLETED',
        },
        update: {
          chattinessLevel: chattiness,
          reactionType: decision.reaction_type,
          importance: decision.importance,
          reactionText: decision.reaction_text,
          emotion: reactionEmotion,
          recommendedTiming: decision.recommended_timing,
          permittedMaxSegmentIndex: permittedCeiling,
          audioStorageKey: uploaded.storageKey,
          generationStatus: 'COMPLETED',
          errorMessage: null,
        },
      });

      const signed = await this.getSignedReactionUrl(userId, saved.id, uploaded.storageKey);

      return {
        eligible: true,
        chattiness,
        reason: 'REACTION_GENERATED',
        cached: false,
        reaction: this.toResponse(saved, signed.downloadUrl, signed.expiresAt),
        metrics: {
          llmInvoked: true,
          ttsInvoked: true,
          latencyMs: Date.now() - startedAt,
          tokensUsed,
        },
      };
    } catch (error) {
      this.logger.warn(
        `Living narrator reaction skipped due to error (non-blocking): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return {
        eligible: false,
        chattiness,
        reason: 'GENERATION_FAILED',
        cached: false,
        reaction: null,
        metrics: {
          llmInvoked: true,
          ttsInvoked: false,
          latencyMs: Date.now() - startedAt,
          tokensUsed,
        },
      };
    }
  }

  async listBookReactions(
    userId: string,
    bookId: string,
  ): Promise<NarratorReactionResponse[]> {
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

    const rows = await this.prisma.narratorReaction.findMany({
      where: { userId, bookId, generationStatus: 'COMPLETED' },
      orderBy: { segmentIndex: 'asc' },
    });

    const out: NarratorReactionResponse[] = [];
    for (const row of rows) {
      let audioUrl: string | null = null;
      let expiresAt: string | null = null;
      if (row.audioStorageKey) {
        const signed = await this.getSignedReactionUrl(userId, row.id, row.audioStorageKey);
        audioUrl = signed.downloadUrl;
        expiresAt = signed.expiresAt;
      }
      out.push(this.toResponse(row, audioUrl, expiresAt));
    }
    return out;
  }

  private async getSignedReactionUrl(
    userId: string,
    reactionId: string,
    storageKey: string,
  ): Promise<{ downloadUrl: string; expiresAt: string }> {
    const cacheKey = `living-narrator:url:v1:${userId}:${reactionId}`;
    const cached = await this.cache?.getJson<{ downloadUrl: string; expiresAt: string }>(
      cacheKey,
    );
    if (cached) {
      return cached;
    }
    this.storage.assertUserOwnsStorageKey(userId, storageKey);
    const signed = await this.storage.createSignedDownloadUrl({ key: storageKey });
    const payload = { downloadUrl: signed.downloadUrl, expiresAt: signed.expiresAt };
    await this.cache?.setJson(cacheKey, payload, REACTION_URL_CACHE_TTL_SECONDS);
    return payload;
  }

  private toResponse(
    row: {
      id: string;
      bookId: string;
      textSegmentId: string;
      segmentIndex: number;
      narratorId: string;
      chattinessLevel: NarratorChattinessLevel;
      reactionType: string;
      importance: unknown;
      reactionText: string;
      emotion: string;
      recommendedTiming: string;
      createdAt: Date;
    },
    audioUrl: string | null,
    expiresAt: string | null,
  ): NarratorReactionResponse {
    return {
      id: row.id,
      bookId: row.bookId,
      textSegmentId: row.textSegmentId,
      segmentIndex: row.segmentIndex,
      narratorId: row.narratorId,
      chattinessLevel: row.chattinessLevel,
      reactionType: row.reactionType,
      importance: Number(row.importance),
      reactionText: row.reactionText,
      emotion: row.emotion as NarrationEmotion,
      recommendedTiming: row.recommendedTiming as ReactionTiming,
      audioUrl,
      expiresAt,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
