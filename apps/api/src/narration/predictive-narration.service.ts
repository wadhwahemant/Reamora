import { Inject, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { buildReadableBookWhere } from '../books/book-access.util.js';
import { DEFAULT_NARRATOR_ID } from '../narrators/narrators.seed.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EmotionAnalysisService, type SegmentContextItem } from './emotion-analysis.service.js';
import type { PreparePredictiveInput } from './narration.schemas.js';
import { NarrationService } from './narration.service.js';

export interface PredictiveMetricsSnapshot {
  analysisRequests: number;
  analysisCacheHits: number;
  analysisCacheMisses: number;
  audioPregenRequests: number;
  audioCacheHits: number;
  audioCacheMisses: number;
  audioPregenFailures: number;
  cancelledJobs: number;
  duplicateJobsPrevented: number;
  estimatedTimeSavedMs: number;
  activeJobs: number;
}

export interface PreparePredictiveResponse {
  scheduled: boolean;
  epoch: number;
  lookaheadSegmentIds: string[];
  pregenSegmentIds: string[];
  skippedDuplicateIds: string[];
}

interface ActiveJobEntry {
  key: string;
  userId: string;
  bookId: string;
  epoch: number;
  controller: AbortController;
  promise: Promise<void>;
}

interface BookSessionState {
  epoch: number;
  lastSegmentIndex: number;
  narratorId: string;
  language: string;
  speedKey: string;
}

const DEFAULT_ESTIMATED_TTS_SAVE_MS = 950;

@Injectable()
export class PredictiveNarrationService {
  private readonly logger = new Logger(PredictiveNarrationService.name);

  private readonly sessions = new Map<string, BookSessionState>();
  private readonly inFlightJobs = new Map<string, ActiveJobEntry>();

  private readonly metrics: Omit<PredictiveMetricsSnapshot, 'activeJobs'> = {
    analysisRequests: 0,
    analysisCacheHits: 0,
    analysisCacheMisses: 0,
    audioPregenRequests: 0,
    audioCacheHits: 0,
    audioCacheMisses: 0,
    audioPregenFailures: 0,
    cancelledJobs: 0,
    duplicateJobsPrevented: 0,
    estimatedTimeSavedMs: 0,
  };

  constructor(
    private readonly prisma: PrismaService,
    private readonly narrationService: NarrationService,
    private readonly emotionAnalysis: EmotionAnalysisService,
    @Optional() @Inject(ConfigService) private readonly configService?: ConfigService,
  ) {}

  getMetrics(): PredictiveMetricsSnapshot {
    return {
      ...this.metrics,
      activeJobs: this.inFlightJobs.size,
    };
  }

  async getMetricsForBook(
    userId: string,
    bookId: string,
  ): Promise<PredictiveMetricsSnapshot> {
    this.prisma.ensureConfigured();
    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(userId, bookId),
      select: { id: true },
    });
    if (!book) {
      throw new NotFoundException({ code: 'BOOK_NOT_FOUND', message: 'Book not found.' });
    }
    return this.getMetrics();
  }

  /**
   * Cancels all in-flight predictive jobs for a given user + book and bumps its epoch
   * so any pending async continuations discard stale work.
   */
  cancelForBook(userId: string, bookId: string, reason = 'navigation'): number {
    const sessionKey = `${userId}:${bookId}`;
    const existingSession = this.sessions.get(sessionKey);
    const nextEpoch = (existingSession?.epoch ?? 0) + 1;
    if (existingSession) {
      this.sessions.set(sessionKey, { ...existingSession, epoch: nextEpoch });
    } else {
      this.sessions.set(sessionKey, {
        epoch: nextEpoch,
        lastSegmentIndex: -1,
        narratorId: '',
        language: '',
        speedKey: '',
      });
    }

    let cancelled = 0;
    for (const [key, entry] of this.inFlightJobs.entries()) {
      if (entry.userId === userId && entry.bookId === bookId) {
        entry.controller.abort();
        this.inFlightJobs.delete(key);
        cancelled += 1;
      }
    }

    if (cancelled > 0) {
      this.metrics.cancelledJobs += cancelled;
      this.logger.debug(
        `Cancelled ${cancelled} predictive job(s) for book ${bookId} (reason=${reason}, epoch=${nextEpoch}).`,
      );
    }

    return cancelled;
  }

  /**
   * Cancels predictive jobs for any other books owned by this user when switching books.
   */
  cancelOtherBooks(userId: string, activeBookId: string): number {
    let cancelled = 0;
    const otherBookIds = new Set<string>();
    for (const entry of this.inFlightJobs.values()) {
      if (entry.userId === userId && entry.bookId !== activeBookId) {
        otherBookIds.add(entry.bookId);
      }
    }
    for (const otherId of otherBookIds) {
      cancelled += this.cancelForBook(userId, otherId, 'book_changed');
    }
    return cancelled;
  }

  /**
   * Schedules non-blocking predictive narrative analysis (next 1-3 segments) and
   * optional background audio pre-generation for the immediate upcoming segment(s).
   * Never delays current playback and never leaks future metadata to reader-facing AI.
   */
  async prepareUpcoming(
    userId: string,
    bookId: string,
    input: PreparePredictiveInput,
  ): Promise<PreparePredictiveResponse> {
    this.prisma.ensureConfigured();

    const [book, currentSegment, userPrefs] = await Promise.all([
      this.prisma.book.findFirst({
        where: buildReadableBookWhere(userId, bookId),
        select: { id: true, title: true, language: true },
      }),
      this.prisma.textSegment.findFirst({
        where: { id: input.currentSegmentId, bookId },
        select: { id: true, segmentIndex: true, text: true },
      }),
      this.prisma.userPreference.findUnique({
        where: { userId },
        select: { narratorId: true, narrationSpeed: true },
      }),
    ]);

    if (!book) {
      throw new NotFoundException({ code: 'BOOK_NOT_FOUND', message: 'Book not found.' });
    }
    if (!currentSegment) {
      throw new NotFoundException({
        code: 'TEXT_SEGMENT_NOT_FOUND',
        message: 'Current segment does not belong to this book.',
      });
    }

    this.cancelOtherBooks(userId, book.id);

    const targetNarratorId = input.narratorId ?? userPrefs?.narratorId ?? DEFAULT_NARRATOR_ID;
    const targetLanguage = input.language ?? book.language ?? 'en-IN';
    const baseSpeed = input.speed ?? (userPrefs ? Number(userPrefs.narrationSpeed) : 1.0);
    const speedKey = baseSpeed.toFixed(2);
    const model =
      input.model ?? this.configService?.get<string>('SARVAM_TTS_MODEL') ?? 'bulbul:v4-flash';

    const sessionKey = `${userId}:${book.id}`;
    const prevSession = this.sessions.get(sessionKey);

    const settingsChanged =
      prevSession !== undefined &&
      (prevSession.narratorId !== targetNarratorId ||
        prevSession.language !== targetLanguage ||
        prevSession.speedKey !== speedKey);

    const jumpedNonSequentially =
      prevSession !== undefined &&
      prevSession.lastSegmentIndex >= 0 &&
      Math.abs(currentSegment.segmentIndex - prevSession.lastSegmentIndex) > 2;

    if (settingsChanged || jumpedNonSequentially) {
      this.cancelForBook(
        userId,
        book.id,
        settingsChanged ? 'settings_changed' : 'chapter_or_segment_jump',
      );
    }

    const activeEpoch = this.sessions.get(sessionKey)?.epoch ?? 1;
    this.sessions.set(sessionKey, {
      epoch: activeEpoch,
      lastSegmentIndex: currentSegment.segmentIndex,
      narratorId: targetNarratorId,
      language: targetLanguage,
      speedKey,
    });

    const lookaheadWindow = Math.min(3, Math.max(1, input.lookaheadWindow ?? 2));
    const pregenerateCount = input.pregenerateAudio
      ? Math.min(lookaheadWindow, Math.max(0, input.pregenerateCount ?? 1))
      : 0;

    const windowRows = await this.prisma.textSegment.findMany({
      where: {
        bookId: book.id,
        segmentIndex: {
          gte: Math.max(0, currentSegment.segmentIndex - 1),
          lte: currentSegment.segmentIndex + lookaheadWindow + 1,
        },
      },
      orderBy: { segmentIndex: 'asc' },
      select: { id: true, segmentIndex: true, text: true },
    });

    const previousSegments: SegmentContextItem[] = windowRows.filter(
      (r) => r.segmentIndex <= currentSegment.segmentIndex,
    );
    const upcomingSegments: SegmentContextItem[] = windowRows
      .filter((r) => r.segmentIndex > currentSegment.segmentIndex)
      .slice(0, lookaheadWindow);
    const trailingContext: SegmentContextItem[] = windowRows
      .filter((r) => r.segmentIndex > currentSegment.segmentIndex + lookaheadWindow)
      .slice(0, 1);

    if (upcomingSegments.length === 0) {
      return {
        scheduled: false,
        epoch: activeEpoch,
        lookaheadSegmentIds: [],
        pregenSegmentIds: [],
        skippedDuplicateIds: [],
      };
    }

    const pregenTargets = upcomingSegments.slice(0, pregenerateCount);
    const pregenSegmentIds: string[] = [];
    const skippedDuplicateIds: string[] = [];

    const batchKey = `${userId}:${book.id}:batch:${upcomingSegments.map((s) => s.id).join(',')}:${targetNarratorId}:${targetLanguage}:${speedKey}`;
    if (this.inFlightJobs.has(batchKey)) {
      this.metrics.duplicateJobsPrevented += 1;
      skippedDuplicateIds.push(...upcomingSegments.map((s) => s.id));
      return {
        scheduled: false,
        epoch: activeEpoch,
        lookaheadSegmentIds: upcomingSegments.map((s) => s.id),
        pregenSegmentIds: [],
        skippedDuplicateIds,
      };
    }

    const controller = new AbortController();

    const runBackground = async () => {
      try {
        if (controller.signal.aborted || !this.isEpochCurrent(sessionKey, activeEpoch)) {
          return;
        }

        this.metrics.analysisRequests += upcomingSegments.length;
        const analysisResults = await this.emotionAnalysis.analyzeUpcomingWindow({
          bookId: book.id,
          bookTitle: book.title,
          upcomingSegments,
          previousSegments,
          nextSegments: trailingContext,
          userId,
          lookaheadWindow,
        });

        for (const res of analysisResults) {
          if (res.source === 'cache') {
            this.metrics.analysisCacheHits += 1;
          } else {
            this.metrics.analysisCacheMisses += 1;
          }
        }

        for (const seg of pregenTargets) {
          if (controller.signal.aborted || !this.isEpochCurrent(sessionKey, activeEpoch)) {
            break;
          }

          const segJobKey = `${userId}:${book.id}:audio:${seg.id}:${targetNarratorId}:${model}:${targetLanguage}:${speedKey}`;
          if (this.inFlightJobs.has(segJobKey)) {
            this.metrics.duplicateJobsPrevented += 1;
            skippedDuplicateIds.push(seg.id);
            continue;
          }

          const segController = new AbortController();
          const onParentAbort = () => segController.abort();
          controller.signal.addEventListener('abort', onParentAbort, { once: true });

          const segPromise = (async () => {
            this.metrics.audioPregenRequests += 1;
            try {
              const generated = await this.narrationService.generateSegmentNarration(
                userId,
                book.id,
                {
                  textSegmentId: seg.id,
                  narratorId: targetNarratorId,
                  model,
                  speed: baseSpeed,
                  language: targetLanguage,
                },
              );
              if (generated.cached) {
                this.metrics.audioCacheHits += 1;
              } else {
                this.metrics.audioCacheMisses += 1;
                this.metrics.estimatedTimeSavedMs += DEFAULT_ESTIMATED_TTS_SAVE_MS;
              }
            } catch (err) {
              if (!segController.signal.aborted) {
                this.metrics.audioPregenFailures += 1;
                this.logger.warn(
                  `Background audio pre-generation failed for segment ${seg.id}: ${
                    err instanceof Error ? err.message : String(err)
                  }`,
                );
              }
            } finally {
              this.inFlightJobs.delete(segJobKey);
              controller.signal.removeEventListener('abort', onParentAbort);
            }
          })();

          this.inFlightJobs.set(segJobKey, {
            key: segJobKey,
            userId,
            bookId: book.id,
            epoch: activeEpoch,
            controller: segController,
            promise: segPromise,
          });
          pregenSegmentIds.push(seg.id);
          await segPromise;
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          this.logger.warn(
            `Predictive narration background task failed for book ${book.id}: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      } finally {
        this.inFlightJobs.delete(batchKey);
      }
    };

    const backgroundPromise = runBackground();
    this.inFlightJobs.set(batchKey, {
      key: batchKey,
      userId,
      bookId: book.id,
      epoch: activeEpoch,
      controller,
      promise: backgroundPromise,
    });

    // Yield one microtask so synchronous callers/tests see pregenSegmentIds populated without blocking
    await Promise.resolve();

    return {
      scheduled: true,
      epoch: activeEpoch,
      lookaheadSegmentIds: upcomingSegments.map((s) => s.id),
      pregenSegmentIds: pregenTargets.map((s) => s.id),
      skippedDuplicateIds,
    };
  }

  /**
   * Utility for automated tests to await all currently in-flight background jobs for a book.
   */
  async waitForIdle(userId?: string, bookId?: string): Promise<void> {
    const pending = Array.from(this.inFlightJobs.values())
      .filter((entry) => (!userId || entry.userId === userId) && (!bookId || entry.bookId === bookId))
      .map((entry) => entry.promise);
    if (pending.length > 0) {
      await Promise.allSettled(pending);
    }
  }

  private isEpochCurrent(sessionKey: string, epoch: number): boolean {
    const current = this.sessions.get(sessionKey);
    return current !== undefined && current.epoch === epoch;
  }
}
