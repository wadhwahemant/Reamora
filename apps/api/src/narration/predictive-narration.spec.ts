import { ConfigService } from '@nestjs/config';
import { CacheService } from '../cache/cache.module.js';
import { CompanionService } from '../companion/companion.service.js';
import { EmotionAnalysisService } from './emotion-analysis.service.js';
import { LivingNarratorService } from './living-narrator.service.js';
import { NarrationService } from './narration.service.js';
import { PredictiveNarrationService } from './predictive-narration.service.js';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const BOOK_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_BOOK_ID = '33333333-3333-4333-8333-333333333333';
const NARRATOR_A = '44444444-4444-4444-8444-444444444441';
const NARRATOR_B = '44444444-4444-4444-8444-444444444442';
const SEG_1 = '55555555-5555-4555-8555-555555555501';
const SEG_2 = '55555555-5555-4555-8555-555555555502';
const SEG_3 = '55555555-5555-4555-8555-555555555503';
const SEG_4 = '55555555-5555-4555-8555-555555555504';

function createConfigMock() {
  return new ConfigService({
    SARVAM_TTS_MODEL: 'bulbul:v4-flash',
    REDIS_URL: '',
  });
}

describe('Phase 4 — Predictive Story Intelligence', () => {
  describe('EmotionAnalysisService (Predictive Lookahead & Continuity)', () => {
    it('analyses a two-segment upcoming window with emotional transition and dialogue continuation', async () => {
      const cache = new CacheService(createConfigMock());
      const generateCompletion = vi.fn().mockResolvedValue({
        content: JSON.stringify({
          segments: [
            {
              emotion: 'anger',
              intensity: 0.78,
              delivery: 'emphatic',
              pace: 'brisk',
              is_dialogue: true,
              dialogue_continuation: false,
              speaker: 'Captain Vance',
              narrative_tone: 'confrontational',
              scene_type: 'dialogue',
              character_references: ['Captain Vance', 'Mira'],
              significant_events: ['Vance accuses Mira of hiding the logbook'],
              tension_progression: 'rising',
              emotional_transition: 'calmness_to_anger',
              confidence: 0.9,
            },
            {
              emotion: 'anger',
              intensity: 0.82,
              delivery: 'tense',
              pace: 'normal',
              is_dialogue: true,
              dialogue_continuation: true,
              speaker: null,
              narrative_tone: 'intense',
              scene_type: 'dialogue',
              character_references: ['Captain Vance'],
              significant_events: [],
              tension_progression: 'climax',
              emotional_transition: 'sustained_anger',
              confidence: 0.86,
            },
          ],
        }),
        model: 'sarvam-105b',
        tokenUsage: 140,
      });

      const service = new EmotionAnalysisService({ generateCompletion } as never, cache);

      const results = await service.analyzeUpcomingWindow({
        bookId: BOOK_ID,
        bookTitle: 'The Lighthouse',
        upcomingSegments: [
          { id: SEG_2, segmentIndex: 1, text: '"Where did you hide the logbook?" Vance snapped.' },
          { id: SEG_3, segmentIndex: 2, text: '"Answer me before the tide comes in!"' },
        ],
        previousSegments: [{ id: SEG_1, segmentIndex: 0, text: 'The tower door creaked open.' }],
        lookaheadWindow: 2,
      });

      expect(results).toHaveLength(2);
      expect(results[0]?.analysis.emotion).toBe('anger');
      expect(results[0]?.analysis.speaker).toBe('Captain Vance');
      expect(results[0]?.analysis.tension_progression).toBe('rising');
      // Dialogue continuation preserves previous reliable speaker across segment boundary
      expect(results[1]?.analysis.dialogue_continuation).toBe(true);
      expect(results[1]?.analysis.speaker).toBe('Captain Vance');
      expect(results[1]?.analysis.tension_progression).toBe('climax');

      // Second call hits cache without another LLM call
      const cached = await service.analyzeUpcomingWindow({
        bookId: BOOK_ID,
        upcomingSegments: [
          { id: SEG_2, segmentIndex: 1, text: '"Where did you hide the logbook?" Vance snapped.' },
          { id: SEG_3, segmentIndex: 2, text: '"Answer me before the tide comes in!"' },
        ],
        lookaheadWindow: 2,
      });
      expect(cached[0]?.source).toBe('cache');
      expect(cached[1]?.source).toBe('cache');
      expect(generateCompletion).toHaveBeenCalledTimes(1);
    });

    it('falls back gracefully on invalid LLM JSON and LLM failures', async () => {
      const cache = new CacheService(createConfigMock());
      const generateCompletion = vi
        .fn()
        .mockResolvedValueOnce({ content: 'NOT_JSON_AT_ALL', model: 'sarvam-105b', tokenUsage: 10 })
        .mockRejectedValueOnce(new Error('Sarvam 105B timeout'));

      const service = new EmotionAnalysisService({ generateCompletion } as never, cache);

      const invalidRes = await service.analyzeUpcomingWindow({
        bookId: BOOK_ID,
        upcomingSegments: [{ id: SEG_2, segmentIndex: 1, text: 'Plain sentence.' }],
        lookaheadWindow: 1,
      });
      expect(invalidRes[0]?.source).toBe('fallback');
      expect(invalidRes[0]?.analysis.emotion).toBe('neutral');

      const errorRes = await service.analyzeUpcomingWindow({
        bookId: BOOK_ID,
        upcomingSegments: [{ id: SEG_3, segmentIndex: 2, text: 'Another sentence.' }],
        lookaheadWindow: 1,
      });
      expect(errorRes[0]?.source).toBe('fallback');
      expect(errorRes[0]?.analysis.emotion).toBe('neutral');
    });
  });

  describe('PredictiveNarrationService (Pre-gen, Cache Invalidation, Cancellation & Metrics)', () => {
    const buildHarness = () => {
      const cache = new CacheService(createConfigMock());
      const segments = [
        { id: SEG_1, segmentIndex: 0, text: 'Segment one.', chapterId: 'ch-1', characterCount: 12 },
        { id: SEG_2, segmentIndex: 1, text: 'Segment two.', chapterId: 'ch-1', characterCount: 12 },
        { id: SEG_3, segmentIndex: 2, text: 'Segment three.', chapterId: 'ch-1', characterCount: 14 },
        { id: SEG_4, segmentIndex: 3, text: 'Segment four.', chapterId: 'ch-2', characterCount: 13 },
      ];

      const mockPrisma = {
        ensureConfigured: vi.fn(),
        book: {
          findFirst: vi.fn().mockImplementation(async ({ where }: { where: { id: string } }) => ({
            id: where.id,
            title: 'Test Book',
            userId: USER_ID,
            language: 'en-IN',
          })),
        },
        textSegment: {
          findFirst: vi.fn().mockImplementation(async ({ where }: { where: { id: string } }) => {
            return segments.find((s) => s.id === where.id) ?? null;
          }),
          findMany: vi.fn().mockImplementation(async ({ where }: { where: { segmentIndex?: { gte?: number; lte?: number } } }) => {
            const gte = where.segmentIndex?.gte ?? 0;
            const lte = where.segmentIndex?.lte ?? 999;
            return segments.filter((s) => s.segmentIndex >= gte && s.segmentIndex <= lte);
          }),
        },
        userPreference: {
          findUnique: vi.fn().mockResolvedValue({
            narratorId: NARRATOR_A,
            narrationSpeed: 1.0,
          }),
        },
        translation: {
          findFirst: vi.fn().mockResolvedValue(null),
        },
        narrator: {
          findUnique: vi.fn().mockImplementation(async ({ where }: { where: { id: string } }) => ({
            id: where.id,
            providerVoiceId: where.id === NARRATOR_B ? 'rohan' : 'aarohi',
            language: 'en-IN',
            isActive: true,
          })),
        },
        translation: {
          findFirst: vi.fn().mockResolvedValue(null),
        },
        audioSegment: {
          findUnique: vi.fn().mockResolvedValue(null),
          upsert: vi.fn().mockImplementation(async ({ create }: { create: { textSegmentId: string; narratorId: string } }) => ({
            id: `audio-${create.textSegmentId}-${create.narratorId}`,
            bookId: BOOK_ID,
            chapterId: 'ch-1',
            textSegmentId: create.textSegmentId,
            narratorId: create.narratorId,
            provider: 'sarvam',
            model: 'bulbul:v4-flash',
            durationSeconds: 4,
            characterCount: 12,
            generationStatus: 'COMPLETED',
            createdAt: new Date(),
          })),
          update: vi.fn().mockImplementation(async ({ where, data }: { where: { id: string }; data: { audioStorageKey: string; characterCount: number } }) => ({
            id: where.id,
            bookId: BOOK_ID,
            chapterId: 'ch-1',
            textSegmentId: SEG_2,
            narratorId: NARRATOR_A,
            provider: 'sarvam',
            model: 'bulbul:v4-flash',
            audioStorageKey: data.audioStorageKey,
            durationSeconds: 4,
            characterCount: data.characterCount,
            generationStatus: 'COMPLETED',
            createdAt: new Date(),
          })),
        },
      };

      const bulbul = {
        synthesizeSpeech: vi.fn().mockResolvedValue({
          audioBuffer: Buffer.from('mp3-bytes'),
          contentType: 'audio/mpeg',
          characterCount: 12,
        }),
      };

      const storage = {
        uploadAudioFile: vi.fn().mockResolvedValue({ storageKey: `${USER_ID}/${BOOK_ID}/seg.mp3` }),
        createSignedDownloadUrl: vi.fn().mockResolvedValue({
          downloadUrl: 'https://storage.local/signed.mp3',
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        }),
        assertUserOwnsStorageKey: vi.fn(),
      };

      const llm = {
        generateCompletion: vi.fn().mockResolvedValue({
          content: JSON.stringify({
            segments: [
              { emotion: 'suspense', intensity: 0.7, delivery: 'tense', pace: 'slow' },
              { emotion: 'neutral', intensity: 0.3, delivery: 'natural', pace: 'normal' },
            ],
          }),
          model: 'sarvam-105b',
          tokenUsage: 50,
        }),
      };

      const emotionAnalysis = new EmotionAnalysisService(llm as never, cache);
      const narrationService = new NarrationService(
        mockPrisma as never,
        bulbul as never,
        {} as never,
        storage as never,
        createConfigMock(),
        cache,
        llm as never,
        emotionAnalysis,
      );
      const predictiveService = new PredictiveNarrationService(
        mockPrisma as never,
        narrationService,
        emotionAnalysis,
        createConfigMock(),
      );

      return { predictiveService, narrationService, bulbul, llm, mockPrisma };
    };

    it('pre-generates upcoming audio in background, reuses cache, and records metrics', async () => {
      const { predictiveService, narrationService, bulbul } = buildHarness();

      const scheduled = await predictiveService.prepareUpcoming(USER_ID, BOOK_ID, {
        currentSegmentId: SEG_1,
        narratorId: NARRATOR_A,
        lookaheadWindow: 2,
        pregenerateAudio: true,
        pregenerateCount: 1,
      });

      expect(scheduled.scheduled).toBe(true);
      expect(scheduled.lookaheadSegmentIds).toEqual([SEG_2, SEG_3]);
      expect(scheduled.pregenSegmentIds).toEqual([SEG_2]);

      await predictiveService.waitForIdle(USER_ID, BOOK_ID);

      expect(bulbul.synthesizeSpeech).toHaveBeenCalledTimes(1);

      // Advancing to SEG_2 now hits fast cache without calling Bulbul again
      const seg2Audio = await narrationService.generateSegmentNarration(USER_ID, BOOK_ID, {
        textSegmentId: SEG_2,
        narratorId: NARRATOR_A,
      });
      expect(seg2Audio.cached).toBe(true);
      expect(bulbul.synthesizeSpeech).toHaveBeenCalledTimes(1);

      const metrics = predictiveService.getMetrics();
      expect(metrics.analysisRequests).toBe(2);
      expect(metrics.audioPregenRequests).toBe(1);
      expect(metrics.audioCacheMisses).toBe(1);
      expect(metrics.estimatedTimeSavedMs).toBeGreaterThan(0);
    });

    it('prevents duplicate concurrent predictive jobs and isolates incompatible narrator/language caches', async () => {
      const { predictiveService, narrationService, bulbul, mockPrisma } = buildHarness();

      let resolveTts: (() => void) | null = null;
      const ttsStarted = new Promise<void>((resolveStarted) => {
        bulbul.synthesizeSpeech.mockImplementationOnce(
          () => {
            resolveStarted();
            return new Promise((resolve) => {
              resolveTts = () =>
                resolve({
                  audioBuffer: Buffer.from('mp3-a'),
                  contentType: 'audio/mpeg',
                  characterCount: 12,
                });
            });
          },
        );
      });

      const first = await predictiveService.prepareUpcoming(USER_ID, BOOK_ID, {
        currentSegmentId: SEG_1,
        narratorId: NARRATOR_A,
        language: 'en-IN',
        lookaheadWindow: 2,
        pregenerateAudio: true,
        pregenerateCount: 1,
      });
      const duplicate = await predictiveService.prepareUpcoming(USER_ID, BOOK_ID, {
        currentSegmentId: SEG_1,
        narratorId: NARRATOR_A,
        language: 'en-IN',
        lookaheadWindow: 2,
        pregenerateAudio: true,
        pregenerateCount: 1,
      });

      expect(first.scheduled).toBe(true);
      expect(duplicate.scheduled).toBe(false);
      expect(predictiveService.getMetrics().duplicateJobsPrevented).toBe(1);

      await ttsStarted;
      resolveTts?.();
      await predictiveService.waitForIdle(USER_ID, BOOK_ID);

      // Simulate DB returning the completed audio row for SEG_2 + NARRATOR_A and an existing
      // Hindi translation, then request hi-IN -> signature mismatch must regenerate, not reuse!
      mockPrisma.audioSegment.findUnique.mockResolvedValueOnce({
        id: `audio-${SEG_2}-${NARRATOR_A}`,
        bookId: BOOK_ID,
        chapterId: 'ch-1',
        textSegmentId: SEG_2,
        narratorId: NARRATOR_A,
        provider: 'sarvam',
        model: 'bulbul:v4-flash',
        audioStorageKey: `${USER_ID}/${BOOK_ID}/seg.mp3`,
        durationSeconds: 4,
        characterCount: 12,
        generationStatus: 'COMPLETED',
        createdAt: new Date(),
      });
      mockPrisma.translation.findFirst.mockResolvedValueOnce({
        translatedText: 'दूसरा खंड।',
      });

      const hiAudio = await narrationService.generateSegmentNarration(USER_ID, BOOK_ID, {
        textSegmentId: SEG_2,
        narratorId: NARRATOR_A,
        language: 'hi-IN',
      });
      expect(hiAudio.cached).toBe(false);
      expect(bulbul.synthesizeSpeech).toHaveBeenCalledTimes(2);
    });

    it('cancels stale jobs on playback jump or book switch and survives pre-generation failures', async () => {
      const { predictiveService, bulbul, narrationService } = buildHarness();

      await predictiveService.prepareUpcoming(USER_ID, BOOK_ID, {
        currentSegmentId: SEG_1,
        narratorId: NARRATOR_A,
        lookaheadWindow: 2,
        pregenerateAudio: true,
        pregenerateCount: 1,
      });

      // Jump to another book cancels jobs for BOOK_ID immediately
      const cancelled = predictiveService.cancelOtherBooks(USER_ID, OTHER_BOOK_ID);
      expect(cancelled).toBeGreaterThanOrEqual(1);
      expect(predictiveService.getMetrics().cancelledJobs).toBeGreaterThanOrEqual(1);

      // Background TTS failure increments failure metric without breaking on-demand generation
      bulbul.synthesizeSpeech.mockRejectedValueOnce(new Error('Transient Bulbul error'));
      await predictiveService.prepareUpcoming(USER_ID, BOOK_ID, {
        currentSegmentId: SEG_1,
        narratorId: NARRATOR_B,
        lookaheadWindow: 2,
        pregenerateAudio: true,
        pregenerateCount: 1,
      });
      await predictiveService.waitForIdle(USER_ID, BOOK_ID);
      expect(predictiveService.getMetrics().audioPregenFailures).toBe(1);

      // On-demand playback still succeeds normally
      const onDemand = await narrationService.generateSegmentNarration(USER_ID, BOOK_ID, {
        textSegmentId: SEG_2,
        narratorId: NARRATOR_B,
      });
      expect(onDemand.audioUrl).toBe('https://storage.local/signed.mp3');
    });

    it('allows published public catalogue books in prepareUpcoming and getMetricsForBook via buildReadableBookWhere', async () => {
      const { predictiveService, mockPrisma } = buildHarness();

      const res = await predictiveService.prepareUpcoming(USER_ID, BOOK_ID, {
        currentSegmentId: SEG_1,
        narratorId: NARRATOR_A,
        lookaheadWindow: 1,
        pregenerateAudio: false,
      });
      expect(res.scheduled).toBe(true);
      await predictiveService.waitForIdle(USER_ID, BOOK_ID);

      await predictiveService.getMetricsForBook(USER_ID, BOOK_ID);
      expect(mockPrisma.book.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: BOOK_ID,
            isDeleted: false,
            OR: expect.arrayContaining([
              expect.objectContaining({ userId: USER_ID }),
              expect.objectContaining({
                source: 'CATALOGUE',
                catalogueStatus: 'PUBLISHED',
              }),
            ]),
          }),
        }),
      );
    });
  });

  describe('Living Narrator & Spoiler Protection Isolation', () => {
    it('blocks Living Narrator reactions beyond reading boundary even if predictive analysis cached future segments', async () => {
      const mockPrisma = {
        ensureConfigured: vi.fn(),
        book: {
          findFirst: vi.fn().mockResolvedValue({
            id: BOOK_ID,
            title: 'Test Book',
            author: 'Author',
            language: 'en-IN',
          }),
        },
        textSegment: {
          findFirst: vi.fn().mockResolvedValue({
            id: SEG_3,
            segmentIndex: 2,
            text: 'A shocking twist happens here.',
            chapter: { title: 'Chapter 2' },
          }),
        },
        user: { findUnique: vi.fn().mockResolvedValue({ displayName: 'Reader' }) },
        userPreference: {
          findUnique: vi.fn().mockResolvedValue({
            narratorId: NARRATOR_A,
            narratorChattiness: 'MORE',
            companionPersonality: 'Warm',
            narrationSpeed: 1.0,
            language: 'en-IN',
          }),
        },
        narrator: {
          findUnique: vi.fn().mockResolvedValue({
            id: NARRATOR_A,
            providerVoiceId: 'aarohi',
            language: 'en-IN',
            isActive: true,
          }),
        },
      };

      const companionService = {
        resolveReadingBoundary: vi.fn().mockResolvedValue({
          allowSpoilers: false,
          permittedMaxSegmentIndex: 0,
          totalSegments: 4,
          restrictedFutureContent: true,
          currentSegmentIndex: 0,
          currentSectionTitle: 'Chapter 1',
        }),
      };

      const livingNarrator = new LivingNarratorService(
        mockPrisma as never,
        {} as never,
        companionService as never,
        {} as never,
        {} as never,
        createConfigMock(),
      );

      const res = await livingNarrator.evaluateAndGenerateReaction(USER_ID, BOOK_ID, {
        textSegmentId: SEG_3,
      });

      expect(res.eligible).toBe(false);
      expect(res.reason).toBe('BEYOND_READING_BOUNDARY');
      expect(res.reaction).toBeNull();
    });

    it('never leaks predictive analysis cache into Ask Your Narrator / Companion retrieval', async () => {
      const cache = new CacheService(createConfigMock());
      // Populate predictive analysis cache for future segment SEG_4 (index 3)
      await cache.setJson(`narration:emotion:v2:${BOOK_ID}:${SEG_4}`, {
        emotion: 'surprise',
        significant_events: ['Secret villain identity revealed in chapter 2'],
      });

      const findManyMock = vi.fn().mockResolvedValue([
        {
          id: SEG_1,
          segmentIndex: 0,
          text: 'The lighthouse stood quiet on the cliff.',
          chapter: { title: 'Chapter 1' },
          page: { pageNumber: 1 },
        },
      ]);

      const mockPrisma = {
        textSegment: { findMany: findManyMock },
        bookEmbedding: { count: vi.fn().mockResolvedValue(0) },
      };

      const companion = new CompanionService(
        mockPrisma as never,
        { isConfigured: vi.fn().mockReturnValue(false) } as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
      );

      const retrieval = await companion.retrievePassages({
        userId: USER_ID,
        bookId: BOOK_ID,
        query: 'Who is the villain?',
        boundary: {
          allowSpoilers: false,
          permittedMaxSegmentIndex: 0,
          totalSegments: 4,
          restrictedFutureContent: true,
          currentSegmentIndex: 0,
          currentSectionTitle: 'Chapter 1',
        },
        topK: 5,
      });

      expect(findManyMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ bookId: BOOK_ID, segmentIndex: { lte: 0 } }),
        }),
      );
      const serialized = JSON.stringify(retrieval);
      expect(serialized).not.toContain('Secret villain identity');
    });
  });
});
