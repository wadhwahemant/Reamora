import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { CacheService } from '../cache/cache.module.js';
import { SarvamLlmService } from '../sarvam/llm/sarvam-llm.service.js';
import {
  DEFAULT_EMOTION_ANALYSIS,
  EMOTION_ANALYSIS_VERSION,
  type EmotionAnalysis,
  type EmotionAnalysisResult,
  NARRATION_DELIVERIES,
  NARRATION_EMOTIONS,
  NARRATION_PACES,
  parseBatchEmotionAnalysisResponse,
  parseEmotionAnalysisResponse,
  SCENE_TYPES,
  TENSION_PROGRESSIONS,
} from './emotion-analysis.schemas.js';

export interface SegmentContextItem {
  id: string;
  segmentIndex: number;
  text: string;
}

export interface AnalyzeSegmentRequest {
  bookId: string;
  bookTitle?: string;
  target: SegmentContextItem;
  previousSegments?: SegmentContextItem[];
  nextSegments?: SegmentContextItem[];
  userId?: string;
}

export interface AnalyzeBatchRequest {
  bookId: string;
  bookTitle?: string;
  segments: SegmentContextItem[];
  previousSegments?: SegmentContextItem[];
  nextSegments?: SegmentContextItem[];
  userId?: string;
}

export interface AnalyzeUpcomingWindowRequest {
  bookId: string;
  bookTitle?: string;
  upcomingSegments: SegmentContextItem[];
  previousSegments?: SegmentContextItem[];
  nextSegments?: SegmentContextItem[];
  userId?: string;
  lookaheadWindow?: number;
}

export type NarrativeAnalysisService = EmotionAnalysisService;

const EMOTION_CACHE_TTL_SECONDS = 86_400; // 24 hours
const MAX_CONTEXT_CHARS_PER_NEIGHBOR = 500;
const MAX_TARGET_CHARS = 1800;

@Injectable()
export class EmotionAnalysisService {
  private readonly logger = new Logger(EmotionAnalysisService.name);

  constructor(
    @Optional() @Inject(SarvamLlmService) private readonly llm?: SarvamLlmService,
    @Optional() @Inject(CacheService) private readonly cache?: CacheService,
  ) {}

  /**
   * Analyses a single passage in context using Sarvam 105B (with caching and
   * graceful fallback to DEFAULT_EMOTION_ANALYSIS on any failure).
   */
  async analyzeSegment(request: AnalyzeSegmentRequest): Promise<EmotionAnalysisResult> {
    const startedAt = Date.now();
    const contentKey = this.buildContentCacheKey(
      request.target.text,
      request.previousSegments,
      request.nextSegments,
    );
    const segmentKey = this.buildSegmentCacheKey(request.bookId, request.target.id);

    const cached =
      (await this.cache?.getJson<EmotionAnalysis>(segmentKey)) ??
      (await this.cache?.getJson<EmotionAnalysis>(contentKey));

    if (cached) {
      return {
        analysis: cached,
        source: 'cache',
        latencyMs: Date.now() - startedAt,
      };
    }

    if (!this.llm) {
      return {
        analysis: { ...DEFAULT_EMOTION_ANALYSIS },
        source: 'fallback',
        latencyMs: Date.now() - startedAt,
      };
    }

    const previousEmotion = await this.getPreviousSegmentEmotion(
      request.bookId,
      request.previousSegments,
    );

    try {
      const completion = await this.llm.generateCompletion({
        userId: request.userId,
        bookId: request.bookId,
        temperature: 0.2,
        maxTokens: 360,
        reasoningEffort: 'none',
        messages: [
          { role: 'system', content: this.buildSystemPrompt() },
          {
            role: 'user',
            content: this.buildSingleUserPrompt(request, previousEmotion),
          },
        ],
      });

      const { analysis, valid } = parseEmotionAnalysisResponse(completion.content);
      if (valid) {
        await Promise.all([
          this.cache?.setJson(segmentKey, analysis, EMOTION_CACHE_TTL_SECONDS),
          this.cache?.setJson(contentKey, analysis, EMOTION_CACHE_TTL_SECONDS),
        ]);
      } else {
        this.logger.warn(
          `Malformed Sarvam 105B emotion JSON for segment ${request.target.id}; falling back to neutral.`,
        );
      }

      return {
        analysis,
        source: valid ? 'llm' : 'fallback',
        latencyMs: Date.now() - startedAt,
      };
    } catch (error) {
      this.logger.warn(
        `Emotion analysis failed for segment ${request.target.id}; falling back to neutral narration: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return {
        analysis: { ...DEFAULT_EMOTION_ANALYSIS },
        source: 'fallback',
        latencyMs: Date.now() - startedAt,
      };
    }
  }

  /**
   * Analyses a contiguous window of segments in a single Sarvam 105B call to
   * preserve emotional continuity while minimizing LLM latency and cost.
   */
  async analyzeSegmentBatch(request: AnalyzeBatchRequest): Promise<EmotionAnalysisResult[]> {
    if (request.segments.length === 0) {
      return [];
    }

    if (request.segments.length === 1) {
      const single = await this.analyzeSegment({
        bookId: request.bookId,
        bookTitle: request.bookTitle,
        target: request.segments[0],
        previousSegments: request.previousSegments,
        nextSegments: request.nextSegments,
        userId: request.userId,
      });
      return [single];
    }

    const startedAt = Date.now();
    const results: Array<EmotionAnalysisResult | null> = [];
    const uncachedIndices: number[] = [];

    for (let i = 0; i < request.segments.length; i += 1) {
      const seg = request.segments[i];
      const segKey = this.buildSegmentCacheKey(request.bookId, seg.id);
      const cached = await this.cache?.getJson<EmotionAnalysis>(segKey);
      if (cached) {
        results.push({
          analysis: cached,
          source: 'cache',
          latencyMs: Date.now() - startedAt,
        });
      } else {
        results.push(null);
        uncachedIndices.push(i);
      }
    }

    if (uncachedIndices.length === 0) {
      return results.map((r) => r!);
    }

    if (!this.llm) {
      return results.map(
        (r) =>
          r ?? {
            analysis: { ...DEFAULT_EMOTION_ANALYSIS },
            source: 'fallback',
            latencyMs: Date.now() - startedAt,
          },
      );
    }

    const previousEmotion = await this.getPreviousSegmentEmotion(
      request.bookId,
      request.previousSegments,
    );

    try {
      const completion = await this.llm.generateCompletion({
        userId: request.userId,
        bookId: request.bookId,
        temperature: 0.2,
        maxTokens: Math.min(3600, Math.max(900, 600 * request.segments.length)),
        reasoningEffort: 'none',
        messages: [
          { role: 'system', content: this.buildBatchSystemPrompt() },
          {
            role: 'user',
            content: this.buildBatchUserPrompt(request, previousEmotion),
          },
        ],
      });

      const { analyses, validCount } = parseBatchEmotionAnalysisResponse(
        completion.content,
        request.segments.length,
      );

      const latencyMs = Date.now() - startedAt;
      if (validCount === 0) {
        this.logger.warn(
          `Batch emotion analysis returned 0 valid items for book ${request.bookId}; falling back to single-segment analysis for first uncached item.`,
        );
        const firstUncachedIdx = uncachedIndices[0];
        if (firstUncachedIdx !== undefined) {
          const singleFallback = await this.analyzeSegment({
            bookId: request.bookId,
            bookTitle: request.bookTitle,
            target: request.segments[firstUncachedIdx],
            previousSegments: [
              ...(request.previousSegments ?? []),
              ...request.segments.slice(0, firstUncachedIdx),
            ],
            nextSegments: request.segments.slice(firstUncachedIdx + 1, firstUncachedIdx + 2),
            userId: request.userId,
          });
          results[firstUncachedIdx] = singleFallback;
        }
        return results.map(
          (r) =>
            r ?? {
              analysis: { ...DEFAULT_EMOTION_ANALYSIS },
              source: 'fallback',
              latencyMs,
            },
        );
      }

      const finalResults: EmotionAnalysisResult[] = [];
      for (let i = 0; i < request.segments.length; i += 1) {
        const existing = results[i];
        if (existing) {
          finalResults.push(existing);
          continue;
        }
        const seg = request.segments[i];
        const analysis = analyses[i] ?? { ...DEFAULT_EMOTION_ANALYSIS };
        const isValid = i < analyses.length && validCount > 0;
        if (isValid) {
          const segKey = this.buildSegmentCacheKey(request.bookId, seg.id);
          await this.cache?.setJson(segKey, analysis, EMOTION_CACHE_TTL_SECONDS);
        }
        finalResults.push({
          analysis,
          source: isValid ? 'llm' : 'fallback',
          latencyMs,
        });
      }

      return finalResults;
    } catch (error) {
      this.logger.warn(
        `Batch emotion analysis failed for book ${request.bookId}; falling back to neutral: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      const latencyMs = Date.now() - startedAt;
      return results.map(
        (r) =>
          r ?? {
            analysis: { ...DEFAULT_EMOTION_ANALYSIS },
            source: 'fallback',
            latencyMs,
          },
      );
    }
  }

  /**
   * Analyses a small window of upcoming segments (1-3, default 2) ahead of the reader
   * while preserving emotional and dialogue continuity from the current/previous segments.
   */
  async analyzeUpcomingWindow(
    request: AnalyzeUpcomingWindowRequest,
  ): Promise<EmotionAnalysisResult[]> {
    const windowSize = Math.min(3, Math.max(1, request.lookaheadWindow ?? 2));
    const targets = request.upcomingSegments.slice(0, windowSize);
    if (targets.length === 0) {
      return [];
    }

    const results = await this.analyzeSegmentBatch({
      bookId: request.bookId,
      bookTitle: request.bookTitle,
      segments: targets,
      previousSegments: request.previousSegments,
      nextSegments: request.nextSegments,
      userId: request.userId,
    });

    const previousEmotion = await this.getPreviousSegmentEmotion(
      request.bookId,
      request.previousSegments,
    );
    return this.applyContinuityPostProcessing(results, previousEmotion);
  }

  private applyContinuityPostProcessing(
    results: EmotionAnalysisResult[],
    initialPrevious: EmotionAnalysis | null,
  ): EmotionAnalysisResult[] {
    let prev = initialPrevious;
    return results.map((item) => {
      let analysis = item.analysis;
      // Preserve ongoing dialogue speaker across segment boundaries only when reliable
      if (
        analysis.dialogue_continuation &&
        analysis.is_dialogue &&
        !analysis.speaker &&
        prev?.is_dialogue &&
        prev.speaker
      ) {
        analysis = {
          ...analysis,
          speaker: prev.speaker,
        };
      }
      prev = analysis;
      return {
        ...item,
        analysis,
      };
    });
  }

  private async getPreviousSegmentEmotion(
    bookId: string,
    previousSegments?: SegmentContextItem[],
  ): Promise<EmotionAnalysis | null> {
    if (!previousSegments || previousSegments.length === 0) {
      return null;
    }
    const immediatePrev = previousSegments[previousSegments.length - 1];
    const key = this.buildSegmentCacheKey(bookId, immediatePrev.id);
    return (await this.cache?.getJson<EmotionAnalysis>(key)) ?? null;
  }

  private buildSegmentCacheKey(bookId: string, textSegmentId: string): string {
    return `narration:emotion:${EMOTION_ANALYSIS_VERSION}:${bookId}:${textSegmentId}`;
  }

  private buildContentCacheKey(
    text: string,
    previousSegments?: SegmentContextItem[],
    nextSegments?: SegmentContextItem[],
  ): string {
    const prev = (previousSegments ?? [])
      .slice(-2)
      .map((s) => s.text.slice(-200))
      .join('|');
    const next = (nextSegments ?? [])
      .slice(0, 1)
      .map((s) => s.text.slice(0, 200))
      .join('|');
    const hash = createHash('sha256')
      .update(`${prev}::${text}::${next}`)
      .digest('hex')
      .slice(0, 24);
    return `narration:emotion:hash:${EMOTION_ANALYSIS_VERSION}:${hash}`;
  }

  private buildSystemPrompt(): string {
    return [
      'You are an expert audiobook director analyzing a passage for a human-sounding narrator.',
      'Determine the emotional subtext, delivery style, pacing, pauses, scene type, tension progression, and dialogue speaker from narrative context—not mere keywords.',
      'Important: Ordinary descriptive or transitional prose MUST be marked as "neutral" with "natural" delivery and low intensity (~0.2-0.35). Do not over-dramatize normal sentences, never rewrite book text, and do not invent a speaker when uncertain.',
      `Allowed emotion values: ${NARRATION_EMOTIONS.join(', ')}.`,
      `Allowed delivery values: ${NARRATION_DELIVERIES.join(', ')}.`,
      `Allowed pace values: ${NARRATION_PACES.join(', ')}.`,
      `Allowed scene_type values: ${SCENE_TYPES.join(', ')}.`,
      `Allowed tension_progression values: ${TENSION_PROGRESSIONS.join(', ')}.`,
      'Return ONLY a single valid JSON object with these exact keys:',
      '{"emotion": string, "intensity": number (0.0-1.0), "delivery": string, "pace": string, "pause_before": boolean, "pause_after": boolean, "is_dialogue": boolean, "dialogue_continuation": boolean, "speaker": string|null, "narrative_tone": string, "scene_type": string, "character_references": string[], "significant_events": string[], "tension_progression": string, "emotional_transition": string, "confidence": number (0.0-1.0), "context_summary": string, "continuity_notes": string}',
    ].join('\n');
  }

  private buildBatchSystemPrompt(): string {
    return [
      'You are an expert audiobook director analyzing a sequence of consecutive passages for a human-sounding narrator.',
      'Preserve emotional and dialogue continuity across adjacent passages (e.g., escalating tension, ongoing character speech, or anger softening into grief) while letting the actual text take priority.',
      'Important: Ordinary descriptive or transitional prose MUST be marked as "neutral" with "natural" delivery and low intensity (~0.2-0.35). Never rewrite book text and never invent a speaker when uncertain.',
      `Allowed emotion values: ${NARRATION_EMOTIONS.join(', ')}.`,
      `Allowed delivery values: ${NARRATION_DELIVERIES.join(', ')}.`,
      `Allowed pace values: ${NARRATION_PACES.join(', ')}.`,
      `Allowed scene_type values: ${SCENE_TYPES.join(', ')}.`,
      `Allowed tension_progression values: ${TENSION_PROGRESSIONS.join(', ')}.`,
      'Return ONLY a valid JSON object: {"segments": [ ... ]} (no markdown fences) where the array has the exact same length and order as the input passages.',
      'Use concise enum values from the allowed lists above and keep string fields brief (<= 15 words each).',
      'Each item must have keys: {"emotion": string, "intensity": number (0.0-1.0), "delivery": string, "pace": string, "pause_before": boolean, "pause_after": boolean, "is_dialogue": boolean, "dialogue_continuation": boolean, "speaker": string|null, "narrative_tone": string, "scene_type": string, "character_references": string[], "significant_events": string[], "tension_progression": string, "emotional_transition": string, "confidence": number (0.0-1.0), "context_summary": string, "continuity_notes": string}',
    ].join('\n');
  }

  private buildSingleUserPrompt(
    request: AnalyzeSegmentRequest,
    previousEmotion: EmotionAnalysis | null,
  ): string {
    const lines: string[] = [];
    if (request.bookTitle) {
      lines.push(`Book: ${request.bookTitle}`);
    }
    if (request.previousSegments && request.previousSegments.length > 0) {
      lines.push('--- PREVIOUS CONTEXT ---');
      for (const prev of request.previousSegments.slice(-2)) {
        lines.push(`[#${prev.segmentIndex}] ${prev.text.slice(-MAX_CONTEXT_CHARS_PER_NEIGHBOR)}`);
      }
    }
    if (previousEmotion) {
      lines.push(
        `Previous passage emotional state: emotion=${previousEmotion.emotion}, intensity=${previousEmotion.intensity}, delivery=${previousEmotion.delivery}, is_dialogue=${previousEmotion.is_dialogue}, speaker=${previousEmotion.speaker ?? 'none'}, notes="${previousEmotion.continuity_notes}"`,
      );
    }
    lines.push('--- TARGET PASSAGE TO NARRATE ---');
    lines.push(`[#${request.target.segmentIndex}] ${request.target.text.slice(0, MAX_TARGET_CHARS)}`);

    if (request.nextSegments && request.nextSegments.length > 0) {
      lines.push('--- FOLLOWING CONTEXT ---');
      for (const next of request.nextSegments.slice(0, 1)) {
        lines.push(`[#${next.segmentIndex}] ${next.text.slice(0, MAX_CONTEXT_CHARS_PER_NEIGHBOR)}`);
      }
    }
    return lines.join('\n');
  }

  private buildBatchUserPrompt(
    request: AnalyzeBatchRequest,
    previousEmotion: EmotionAnalysis | null,
  ): string {
    const lines: string[] = [];
    if (request.bookTitle) {
      lines.push(`Book: ${request.bookTitle}`);
    }
    if (request.previousSegments && request.previousSegments.length > 0) {
      lines.push('--- PREVIOUS CONTEXT ---');
      for (const prev of request.previousSegments.slice(-2)) {
        lines.push(`[#${prev.segmentIndex}] ${prev.text.slice(-MAX_CONTEXT_CHARS_PER_NEIGHBOR)}`);
      }
    }
    if (previousEmotion) {
      lines.push(
        `Previous passage emotional state: emotion=${previousEmotion.emotion}, intensity=${previousEmotion.intensity}, delivery=${previousEmotion.delivery}, is_dialogue=${previousEmotion.is_dialogue}, speaker=${previousEmotion.speaker ?? 'none'}`,
      );
    }
    lines.push(`--- TARGET PASSAGES (${request.segments.length} items in order) ---`);
    for (const seg of request.segments) {
      lines.push(`[#${seg.segmentIndex}] ${seg.text.slice(0, MAX_TARGET_CHARS)}`);
    }
    if (request.nextSegments && request.nextSegments.length > 0) {
      lines.push('--- FOLLOWING CONTEXT ---');
      for (const next of request.nextSegments.slice(0, 1)) {
        lines.push(`[#${next.segmentIndex}] ${next.text.slice(0, MAX_CONTEXT_CHARS_PER_NEIGHBOR)}`);
      }
    }
    return lines.join('\n');
  }
}
