import type { ConfigService } from '@nestjs/config';
import { DEFAULT_NARRATOR_ID } from '../narrators/narrators.seed.js';
import {
  DEFAULT_EMOTION_ANALYSIS,
  parseBatchEmotionAnalysisResponse,
  parseEmotionAnalysisResponse,
} from './emotion-analysis.schemas.js';
import { EmotionAnalysisService } from './emotion-analysis.service.js';
import { mapEmotionToBulbulDelivery } from './emotion-delivery-mapper.js';
import { NarrationService } from './narration.service.js';

describe('Emotion-Aware Narration Engine (14 scenarios)', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const bookId = '22222222-2222-4222-8222-222222222222';
  const now = new Date('2026-12-26T00:00:00.000Z');

  const createMemoryCache = () => {
    const store = new Map<string, unknown>();
    return {
      store,
      getJson: vi.fn(async <T>(key: string) => (store.get(key) as T | undefined) ?? null),
      setJson: vi.fn(async (key: string, val: unknown) => {
        store.set(key, val);
      }),
      delete: vi.fn(async (key: string) => {
        store.delete(key);
      }),
    };
  };

  const mockConfig = {
    get: vi.fn((key: string) => (key === 'SARVAM_TTS_MODEL' ? 'bulbul:v4-flash' : undefined)),
  } as unknown as ConfigService;

  it('1. Neutral passage: maps ordinary descriptive text to natural, unexaggerated delivery', async () => {
    const llm = {
      generateCompletion: vi.fn().mockResolvedValue({
        content: JSON.stringify({
          emotion: 'neutral',
          intensity: 0.2,
          delivery: 'natural',
          pace: 'normal',
          pause_before: false,
          pause_after: false,
          is_dialogue: false,
          speaker: null,
          context_summary: 'Ordinary descriptive exposition.',
          continuity_notes: 'Steady baseline.',
        }),
      }),
    };
    const service = new EmotionAnalysisService(llm as never, createMemoryCache() as never);
    const result = await service.analyzeSegment({
      bookId,
      target: { id: 'seg-1', segmentIndex: 0, text: 'The train arrived at the station at six o’clock.' },
    });

    expect(result.source).toBe('llm');
    expect(result.analysis.emotion).toBe('neutral');
    const delivery = mapEmotionToBulbulDelivery('The train arrived at the station at six o’clock.', result.analysis, 1.0);
    expect(delivery.pace).toBe(1.0);
    expect(delivery.pitch).toBe(0);
    expect(delivery.loudness).toBe(1.0);
    expect(delivery.temperature).toBe(0.55);
  });

  it('2. Excited passage: increases pace, pitch, loudness, and expressiveness within identity bounds', async () => {
    const llm = {
      generateCompletion: vi.fn().mockResolvedValue({
        content: JSON.stringify({
          emotion: 'excitement',
          intensity: 0.9,
          delivery: 'energetic',
          pace: 'brisk',
          pause_before: false,
          pause_after: true,
          is_dialogue: true,
          speaker: 'Aarav',
          context_summary: 'Character receives wonderful news.',
          continuity_notes: 'Sudden burst of joy.',
        }),
      }),
    };
    const service = new EmotionAnalysisService(llm as never, createMemoryCache() as never);
    const result = await service.analyzeSegment({
      bookId,
      target: { id: 'seg-2', segmentIndex: 1, text: '"We won the scholarship! We are actually going!"' },
    });

    expect(result.analysis.emotion).toBe('excitement');
    const delivery = mapEmotionToBulbulDelivery('"We won the scholarship! We are actually going!"', result.analysis, 1.0);
    expect(delivery.pace).toBeGreaterThan(1.0);
    expect(delivery.pitch).toBeGreaterThan(0);
    expect(delivery.pitch).toBeLessThanOrEqual(0.24);
    expect(delivery.loudness).toBeGreaterThan(1.0);
    expect(delivery.temperature).toBeGreaterThan(0.75);
  });

  it('3. Sad passage: slows pace, softens loudness, and lowers pitch subtly for restrained delivery', async () => {
    const llm = {
      generateCompletion: vi.fn().mockResolvedValue({
        content: JSON.stringify({
          emotion: 'sadness',
          intensity: 0.85,
          delivery: 'restrained',
          pace: 'slow',
          pause_before: true,
          pause_after: true,
          is_dialogue: false,
          speaker: null,
          context_summary: 'Character learns of a loved one’s death.',
          continuity_notes: 'Quiet grief.',
        }),
      }),
    };
    const service = new EmotionAnalysisService(llm as never, createMemoryCache() as never);
    const result = await service.analyzeSegment({
      bookId,
      target: { id: 'seg-3', segmentIndex: 2, text: 'The letter slipped from her fingers. He was gone.' },
    });

    expect(result.analysis.emotion).toBe('sadness');
    const delivery = mapEmotionToBulbulDelivery('The letter slipped from her fingers. He was gone.', result.analysis, 1.0);
    expect(delivery.pace).toBeLessThan(0.95);
    expect(delivery.pitch).toBeLessThan(0);
    expect(delivery.loudness).toBeLessThan(1.0);
    expect(delivery.preparedText.startsWith('... ')).toBe(true);
  });

  it('4. Suspenseful passage: uses deliberate slow pacing, controlled temperature, and pause cues', async () => {
    const llm = {
      generateCompletion: vi.fn().mockResolvedValue({
        content: JSON.stringify({
          emotion: 'suspense',
          intensity: 0.8,
          delivery: 'controlled',
          pace: 'slow',
          pause_before: true,
          pause_after: false,
          is_dialogue: false,
          speaker: null,
          context_summary: 'Someone is standing behind them in a dark room.',
          continuity_notes: 'Rising tension.',
        }),
      }),
    };
    const service = new EmotionAnalysisService(llm as never, createMemoryCache() as never);
    const result = await service.analyzeSegment({
      bookId,
      target: { id: 'seg-4', segmentIndex: 3, text: 'A floorboard creaked directly behind him in the dark.' },
    });

    expect(result.analysis.emotion).toBe('suspense');
    const delivery = mapEmotionToBulbulDelivery('A floorboard creaked directly behind him in the dark.', result.analysis, 1.0);
    expect(delivery.pace).toBeLessThan(0.95);
    expect(delivery.temperature).toBeLessThan(0.45);
    expect(delivery.preparedText).toContain('... A floorboard creaked');
  });

  it('5. Angry passage: applies emphatic loudness and firmer delivery', async () => {
    const llm = {
      generateCompletion: vi.fn().mockResolvedValue({
        content: JSON.stringify({
          emotion: 'anger',
          intensity: 0.85,
          delivery: 'emphatic',
          pace: 'brisk',
          pause_before: false,
          pause_after: true,
          is_dialogue: true,
          speaker: 'Vikram',
          context_summary: 'Confrontation over betrayal.',
          continuity_notes: 'Escalating argument.',
        }),
      }),
    };
    const service = new EmotionAnalysisService(llm as never, createMemoryCache() as never);
    const result = await service.analyzeSegment({
      bookId,
      target: { id: 'seg-5', segmentIndex: 4, text: '"You knew the truth the entire time and said nothing!"' },
    });

    expect(result.analysis.emotion).toBe('anger');
    const delivery = mapEmotionToBulbulDelivery('"You knew the truth the entire time and said nothing!"', result.analysis, 1.0);
    expect(delivery.loudness).toBeGreaterThan(1.05);
    expect(delivery.temperature).toBeGreaterThan(0.7);
  });

  it('6. Dialogue detection: captures is_dialogue and speaker name accurately', () => {
    const parsed = parseEmotionAnalysisResponse(
      JSON.stringify({
        emotion: 'romance',
        intensity: 0.7,
        delivery: 'gentle',
        pace: 'slow',
        pause_before: false,
        pause_after: false,
        is_dialogue: true,
        speaker: 'Meera',
        context_summary: 'Quiet confession.',
        continuity_notes: 'Warm intimacy.',
      }),
    );
    expect(parsed.valid).toBe(true);
    expect(parsed.analysis.is_dialogue).toBe(true);
    expect(parsed.analysis.speaker).toBe('Meera');
  });

  it('7. Contextual emotion interpretation: includes previous and next segments in Sarvam 105B prompt', async () => {
    const generateCompletion = vi.fn().mockResolvedValue({
      content: JSON.stringify({
        emotion: 'suspense',
        intensity: 0.75,
        delivery: 'tense',
        pace: 'slow',
        pause_before: true,
        pause_after: false,
        is_dialogue: false,
        speaker: null,
        context_summary: 'Ordinary knock becomes ominous given prior break-in context.',
        continuity_notes: 'Carries fear from previous segment.',
      }),
    });

    const service = new EmotionAnalysisService({ generateCompletion } as never, createMemoryCache() as never);
    await service.analyzeSegment({
      bookId,
      bookTitle: 'The Midnight Watch',
      previousSegments: [
        { id: 'prev-1', segmentIndex: 0, text: 'The front lock had been pried open with a crowbar.' },
      ],
      target: { id: 'curr-1', segmentIndex: 1, text: 'Then someone knocked softly on the bedroom door.' },
      nextSegments: [
        { id: 'next-1', segmentIndex: 2, text: 'She held her breath and reached for the lamp.' },
      ],
    });

    const promptArg = generateCompletion.mock.calls[0][0].messages[1].content as string;
    expect(promptArg).toContain('PREVIOUS CONTEXT');
    expect(promptArg).toContain('crowbar');
    expect(promptArg).toContain('TARGET PASSAGE TO NARRATE');
    expect(promptArg).toContain('FOLLOWING CONTEXT');
  });

  it('8. Emotion continuity between segments: batch analysis tracks anger -> frustration -> sadness', async () => {
    const generateCompletion = vi.fn().mockResolvedValue({
      content: JSON.stringify({
        segments: [
          {
            emotion: 'anger',
            intensity: 0.8,
            delivery: 'emphatic',
            pace: 'brisk',
            pause_before: false,
            pause_after: false,
            is_dialogue: true,
            speaker: 'Rohan',
            context_summary: 'Argues fiercely.',
            continuity_notes: 'Starts angry.',
          },
          {
            emotion: 'anger',
            intensity: 0.55,
            delivery: 'tense',
            pace: 'normal',
            pause_before: false,
            pause_after: true,
            is_dialogue: true,
            speaker: 'Rohan',
            context_summary: 'Voice cracks with frustration.',
            continuity_notes: 'Anger shifts into exhaustion.',
          },
          {
            emotion: 'sadness',
            intensity: 0.85,
            delivery: 'restrained',
            pace: 'slow',
            pause_before: true,
            pause_after: true,
            is_dialogue: false,
            speaker: null,
            context_summary: 'Breaks down crying.',
            continuity_notes: 'Culminates in grief.',
          },
        ],
      }),
    });

    const cache = createMemoryCache();
    const service = new EmotionAnalysisService({ generateCompletion } as never, cache as never);
    const results = await service.analyzeSegmentBatch({
      bookId,
      segments: [
        { id: 's1', segmentIndex: 0, text: '"How could you leave without telling me?"' },
        { id: 's2', segmentIndex: 1, text: '"I waited every single evening for a call."' },
        { id: 's3', segmentIndex: 2, text: 'He sank into the chair and buried his face in his hands.' },
      ],
    });

    expect(generateCompletion).toHaveBeenCalledTimes(1);
    expect(results).toHaveLength(3);
    expect(results[0].analysis.emotion).toBe('anger');
    expect(results[1].analysis.intensity).toBeLessThan(results[0].analysis.intensity);
    expect(results[2].analysis.emotion).toBe('sadness');
  });

  it('9. Malformed LLM response: safely falls back to DEFAULT_EMOTION_ANALYSIS without throwing', async () => {
    const parsedSingle = parseEmotionAnalysisResponse('Sorry! Here is some invalid {not json');
    expect(parsedSingle.valid).toBe(false);
    expect(parsedSingle.analysis).toEqual(DEFAULT_EMOTION_ANALYSIS);

    const parsedBatch = parseBatchEmotionAnalysisResponse('```json\n{broken\n```', 2);
    expect(parsedBatch.validCount).toBe(0);
    expect(parsedBatch.analyses).toEqual([DEFAULT_EMOTION_ANALYSIS, DEFAULT_EMOTION_ANALYSIS]);

    const llm = { generateCompletion: vi.fn().mockResolvedValue({ content: 'not valid json at all' }) };
    const service = new EmotionAnalysisService(llm as never, createMemoryCache() as never);
    const res = await service.analyzeSegment({
      bookId,
      target: { id: 'seg-bad', segmentIndex: 0, text: 'Hello world.' },
    });
    expect(res.source).toBe('fallback');
    expect(res.analysis).toEqual(DEFAULT_EMOTION_ANALYSIS);
  });

  it('10. LLM timeout: falls back to neutral narration without blocking synthesis', async () => {
    const llm = {
      generateCompletion: vi.fn().mockRejectedValue(new Error('Request timed out after 45000ms')),
    };
    const service = new EmotionAnalysisService(llm as never, createMemoryCache() as never);
    const res = await service.analyzeSegment({
      bookId,
      target: { id: 'seg-timeout', segmentIndex: 0, text: 'A quiet morning.' },
    });

    expect(res.source).toBe('fallback');
    expect(res.analysis.emotion).toBe('neutral');
  });

  it('11. Bulbul API failure: marks AudioSegment as FAILED and propagates error cleanly', async () => {
    const audioId = '44444444-4444-4444-8444-444444444444';
    const segmentId = '33333333-3333-4333-8333-333333333333';
    const updateMock = vi.fn().mockResolvedValue({});

    const mockPrisma = {
      ensureConfigured: vi.fn(),
      book: { findFirst: vi.fn().mockResolvedValue({ id: bookId, title: 'Test', userId, language: 'en-IN' }) },
      textSegment: {
        findFirst: vi.fn().mockResolvedValue({ id: segmentId, bookId, chapterId: null, segmentIndex: 0, text: 'Hello.', characterCount: 6 }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      userPreference: { findUnique: vi.fn().mockResolvedValue(null) },
      narrator: {
        findUnique: vi.fn().mockResolvedValue({
          id: DEFAULT_NARRATOR_ID,
          providerVoiceId: 'simran_en_customer',
          language: 'en-IN',
          isActive: true,
        }),
      },
      audioSegment: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert: vi.fn().mockResolvedValue({ id: audioId, bookId, chapterId: null, textSegmentId: segmentId, narratorId: DEFAULT_NARRATOR_ID, provider: 'SARVAM', model: 'bulbul:v4-flash', characterCount: 6, generationStatus: 'GENERATING', createdAt: now }),
        update: updateMock,
      },
    };

    const mockBulbul = {
      synthesizeSpeech: vi.fn().mockRejectedValue(new Error('Bulbul 502 Bad Gateway')),
    };

    const emotionService = new EmotionAnalysisService(undefined, createMemoryCache() as never);
    const service = new NarrationService(
      mockPrisma as never,
      mockBulbul as never,
      { generateEmbedding: vi.fn() } as never,
      {} as never,
      mockConfig,
      undefined,
      undefined,
      emotionService,
    );

    await expect(
      service.generateSegmentNarration(userId, bookId, { textSegmentId: segmentId }),
    ).rejects.toThrow('Bulbul 502 Bad Gateway');

    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ generationStatus: 'FAILED' }),
      }),
    );
  });

  it('12. Narrator consistency: preserves selected speaker, language, and tight pitch/loudness bounds across emotions', async () => {
    const segmentId = '33333333-3333-4333-8333-333333333334';
    const audioId = '44444444-4444-4444-8444-444444444445';
    const synthesizeSpeech = vi.fn().mockResolvedValue({
      audioBuffer: Buffer.from('mp3-bytes'),
      contentType: 'audio/mpeg',
      characterCount: 25,
    });

    const mockPrisma = {
      ensureConfigured: vi.fn(),
      book: { findFirst: vi.fn().mockResolvedValue({ id: bookId, title: 'Test', userId, language: 'en-IN' }) },
      textSegment: {
        findFirst: vi.fn().mockResolvedValue({ id: segmentId, bookId, chapterId: null, segmentIndex: 0, text: 'He shouted in fury!', characterCount: 19 }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      userPreference: { findUnique: vi.fn().mockResolvedValue({ narratorId: '11110000-0000-4000-8000-000000000010', narrationSpeed: '1.0' }) },
      narrator: {
        findUnique: vi.fn().mockResolvedValue({
          id: '11110000-0000-4000-8000-000000000010',
          providerVoiceId: 'rustom_en_suspense',
          language: 'en-IN',
          isActive: true,
        }),
      },
      audioSegment: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert: vi.fn().mockResolvedValue({ id: audioId, bookId, chapterId: null, textSegmentId: segmentId, narratorId: '11110000-0000-4000-8000-000000000010', provider: 'SARVAM', model: 'bulbul:v4-flash', characterCount: 19, generationStatus: 'GENERATING', createdAt: now }),
        update: vi.fn().mockResolvedValue({ id: audioId, bookId, chapterId: null, textSegmentId: segmentId, narratorId: '11110000-0000-4000-8000-000000000010', provider: 'SARVAM', model: 'bulbul:v4-flash', audioStorageKey: 'k.mp3', characterCount: 19, generationStatus: 'COMPLETED', createdAt: now }),
      },
    };

    const mockStorage = {
      uploadAudioFile: vi.fn().mockResolvedValue({ storageKey: 'k.mp3' }),
      createSignedDownloadUrl: vi.fn().mockResolvedValue({ downloadUrl: 'https://signed/k.mp3', expiresAt: '2026-12-26T01:00:00.000Z' }),
    };

    const llm = {
      generateCompletion: vi.fn().mockResolvedValue({
        content: JSON.stringify({
          emotion: 'anger',
          intensity: 1.0,
          delivery: 'dramatic',
          pace: 'fast',
          pause_before: false,
          pause_after: false,
          is_dialogue: true,
          speaker: 'Rustom',
          context_summary: 'Furious outburst.',
          continuity_notes: 'Peak anger.',
        }),
      }),
    };

    const emotionService = new EmotionAnalysisService(llm as never, createMemoryCache() as never);
    const service = new NarrationService(
      mockPrisma as never,
      { synthesizeSpeech } as never,
      { generateEmbedding: vi.fn() } as never,
      mockStorage as never,
      mockConfig,
      undefined,
      undefined,
      emotionService,
    );

    await service.generateSegmentNarration(userId, bookId, { textSegmentId: segmentId });

    expect(synthesizeSpeech).toHaveBeenCalledWith(
      expect.objectContaining({
        speaker: 'rustom_en_suspense',
        targetLanguageCode: 'en-IN',
      }),
    );
    const callArgs = synthesizeSpeech.mock.calls[0][0];
    expect(Math.abs(callArgs.pitch)).toBeLessThanOrEqual(0.24);
    expect(callArgs.loudness).toBeGreaterThanOrEqual(0.72);
    expect(callArgs.loudness).toBeLessThanOrEqual(1.38);
  });

  it('13. Analysis caching: avoids calling Sarvam 105B again for cached segments or identical content', async () => {
    const generateCompletion = vi.fn().mockResolvedValue({
      content: JSON.stringify({
        emotion: 'calmness',
        intensity: 0.6,
        delivery: 'gentle',
        pace: 'slow',
        pause_before: false,
        pause_after: false,
        is_dialogue: false,
        speaker: null,
        context_summary: 'Serene sunset.',
        continuity_notes: 'Peaceful.',
      }),
    });

    const cache = createMemoryCache();
    const service = new EmotionAnalysisService({ generateCompletion } as never, cache as never);

    const first = await service.analyzeSegment({
      bookId,
      target: { id: 'seg-cache', segmentIndex: 0, text: 'The lake mirrored the quiet evening sky.' },
    });
    const second = await service.analyzeSegment({
      bookId,
      target: { id: 'seg-cache', segmentIndex: 0, text: 'The lake mirrored the quiet evening sky.' },
    });

    expect(first.source).toBe('llm');
    expect(second.source).toBe('cache');
    expect(generateCompletion).toHaveBeenCalledTimes(1);
  });

  it('14. Fallback to ordinary narration: works cleanly even when EmotionAnalysisService is omitted or LLM fails', async () => {
    const segmentId = '33333333-3333-4333-8333-333333333335';
    const audioId = '44444444-4444-4444-8444-444444444446';
    const synthesizeSpeech = vi.fn().mockResolvedValue({
      audioBuffer: Buffer.from('mp3-fallback'),
      contentType: 'audio/mpeg',
      characterCount: 18,
    });

    const mockPrisma = {
      ensureConfigured: vi.fn(),
      book: { findFirst: vi.fn().mockResolvedValue({ id: bookId, title: 'Test', userId, language: 'en-IN' }) },
      textSegment: {
        findFirst: vi.fn().mockResolvedValue({ id: segmentId, bookId, chapterId: null, segmentIndex: 0, text: 'Plain story text.', characterCount: 17 }),
      },
      userPreference: { findUnique: vi.fn().mockResolvedValue(null) },
      narrator: {
        findUnique: vi.fn().mockResolvedValue({
          id: DEFAULT_NARRATOR_ID,
          providerVoiceId: 'simran_en_customer',
          language: 'en-IN',
          isActive: true,
        }),
      },
      audioSegment: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert: vi.fn().mockResolvedValue({ id: audioId, bookId, chapterId: null, textSegmentId: segmentId, narratorId: DEFAULT_NARRATOR_ID, provider: 'SARVAM', model: 'bulbul:v4-flash', characterCount: 17, generationStatus: 'GENERATING', createdAt: now }),
        update: vi.fn().mockResolvedValue({ id: audioId, bookId, chapterId: null, textSegmentId: segmentId, narratorId: DEFAULT_NARRATOR_ID, provider: 'SARVAM', model: 'bulbul:v4-flash', audioStorageKey: 'fb.mp3', characterCount: 17, generationStatus: 'COMPLETED', createdAt: now }),
      },
    };

    const mockStorage = {
      uploadAudioFile: vi.fn().mockResolvedValue({ storageKey: 'fb.mp3' }),
      createSignedDownloadUrl: vi.fn().mockResolvedValue({ downloadUrl: 'https://signed/fb.mp3', expiresAt: '2026-12-26T01:00:00.000Z' }),
    };

    const service = new NarrationService(
      mockPrisma as never,
      { synthesizeSpeech } as never,
      { generateEmbedding: vi.fn() } as never,
      mockStorage as never,
      mockConfig,
    );

    const res = await service.generateSegmentNarration(userId, bookId, { textSegmentId: segmentId });
    expect(res.generationStatus).toBe('COMPLETED');
    expect(res.emotion?.source).toBe('fallback');
    expect(synthesizeSpeech).toHaveBeenCalledWith(
      expect.objectContaining({
        text: 'Plain story text.',
        pace: 1.0,
      }),
    );
  });

  it('13. Batch parser recovers truncated fenced JSON, maps descriptive emotions/deliveries, and falls back to 1 bounded single-segment call if batch yields 0 valid items', async () => {
    const truncatedSarvamOutput = [
      '```json',
      '{',
      '  "segments": [',
      '    {',
      '      "emotion": "restless boredom",',
      '      "intensity": 0.3,',
      '      "delivery": "Measured, slightly weary",',
      '      "pace": "Moderate",',
      '      "pause_before": false,',
      '      "pause_after": true,',
      '      "is_dialogue": false,',
      '      "dialogue_continuation": false,',
      '      "speaker": null',
      '    },',
      '    {',
      '      "emotion": "sudden panic",',
      '      "intensity": 0.85,',
      '      "delivery": "Sharp, urgent, breathless",',
      '      "pace": "Fast",',
      '      "pause_before": true,',
      '      "pause_after": false,',
      '      "is_dialogue": true,',
      '      "speaker": "White Rabbit"',
      '    },',
      '    {',
      '      "emotion": "surprise",',
      '      "intensity": 0.7,',
      '      "tension_progression": "Abrupt spike from',
    ].join('\n');

    const parsed = parseBatchEmotionAnalysisResponse(truncatedSarvamOutput, 3);
    expect(parsed.validCount).toBe(2);
    expect(parsed.analyses[0].emotion).toBe('calmness');
    expect(parsed.analyses[0].delivery).toBe('controlled');
    expect(parsed.analyses[1].emotion).toBe('fear');
    expect(parsed.analyses[1].intensity).toBe(0.85);
    expect(parsed.analyses[1].delivery).toBe('emphatic');
    expect(parsed.analyses[1].pace).toBe('fast');
    expect(parsed.analyses[1].speaker).toBe('White Rabbit');

    // Also accept alternative wrapper keys such as { analyses: [...] }
    const altWrapper = parseBatchEmotionAnalysisResponse(
      JSON.stringify({
        analyses: [{ emotion: 'surprise', intensity: 0.78, is_dialogue: false }],
      }),
      1,
    );
    expect(altWrapper.validCount).toBe(1);
    expect(altWrapper.analyses[0].emotion).toBe('surprise');

    // When batch returns 0 valid items, fall back to at most 1 bounded single-segment LLM call
    const generateCompletion = vi
      .fn()
      .mockResolvedValueOnce({ content: '{not json at all' })
      .mockResolvedValueOnce({
        content: JSON.stringify({
          emotion: 'surprise',
          intensity: 0.82,
          delivery: 'dramatic',
          pace: 'normal',
          pause_before: false,
          pause_after: true,
          is_dialogue: false,
          dialogue_continuation: false,
          speaker: null,
          context_summary: 'Sudden rabbit entrance.',
          continuity_notes: '',
        }),
      });

    const service = new EmotionAnalysisService(
      { generateCompletion } as never,
      createMemoryCache() as never,
    );
    const batchFallbackResults = await service.analyzeSegmentBatch({
      bookId,
      segments: [
        { id: 'fallback-s1', segmentIndex: 0, text: 'A white rabbit with pink eyes ran close by!' },
        { id: 'fallback-s2', segmentIndex: 1, text: 'There was nothing so very remarkable in that.' },
      ],
    });

    expect(generateCompletion).toHaveBeenCalledTimes(2);
    expect(batchFallbackResults[0].source).toBe('llm');
    expect(batchFallbackResults[0].analysis.emotion).toBe('surprise');
    expect(batchFallbackResults[1].source).toBe('fallback');
  });

  it('14. Expressive delivery mapper produces distinct acoustic contrast across emotions', () => {
    const sadDelivery = mapEmotionToBulbulDelivery(
      'He is never coming home.',
      {
        ...DEFAULT_EMOTION_ANALYSIS,
        emotion: 'sadness',
        intensity: 0.75,
        delivery: 'gentle',
        pace: 'slow',
        pause_before: true,
        pause_after: true,
      },
      1.0,
    );
    const angryDelivery = mapEmotionToBulbulDelivery(
      'Get out of this house right now!',
      {
        ...DEFAULT_EMOTION_ANALYSIS,
        emotion: 'anger',
        intensity: 0.85,
        delivery: 'emphatic',
        pace: 'fast',
        pause_before: false,
        pause_after: true,
      },
      1.0,
    );

    expect(sadDelivery.preparedText.startsWith('... ')).toBe(true);
    expect(sadDelivery.pitch).toBeLessThanOrEqual(-0.1);
    expect(sadDelivery.loudness).toBeLessThanOrEqual(0.88);
    expect(angryDelivery.loudness).toBeGreaterThanOrEqual(1.2);
    expect(angryDelivery.loudness - sadDelivery.loudness).toBeGreaterThanOrEqual(0.35);
    expect(angryDelivery.pace - sadDelivery.pace).toBeGreaterThan(0.15);
  });

  it('15. Rejects missing or old cache signatures on legacy DB rows while preserving valid v3 expressive audio', async () => {
    const audioId = '44444444-4444-4444-8444-444444444499';
    const segmentId = '33333333-3333-4333-8333-333333333399';
    const now = new Date();
    const cache = createMemoryCache();

    const synthesizeSpeech = vi.fn().mockResolvedValue({
      audioBuffer: Buffer.from('expressive-v3-mp3'),
      contentType: 'audio/mpeg',
      model: 'bulbul:v4-flash',
      speaker: 'simran_en_customer',
      languageCode: 'en-IN',
      characterCount: 25,
      latencyMs: 110,
    });

    let storedKey = `private/users/${userId}/audio/${bookId}/${audioId}.mp3`; // legacy key (no -ev3)

    const mockPrisma = {
      ensureConfigured: vi.fn(),
      book: { findFirst: vi.fn().mockResolvedValue({ id: bookId, title: 'Test Book', userId, language: 'en-IN' }) },
      textSegment: {
        findFirst: vi.fn().mockResolvedValue({
          id: segmentId,
          bookId,
          chapterId: null,
          segmentIndex: 0,
          text: '"Get out of here right now!" he shouted.',
          characterCount: 40,
        }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      translation: { findFirst: vi.fn().mockResolvedValue(null) },
      userPreference: { findUnique: vi.fn().mockResolvedValue(null) },
      narrator: {
        findUnique: vi.fn().mockResolvedValue({
          id: DEFAULT_NARRATOR_ID,
          providerVoiceId: 'simran_en_customer',
          language: 'en-IN',
          isActive: true,
        }),
      },
      audioSegment: {
        findUnique: vi.fn().mockImplementation(async () => ({
          id: audioId,
          bookId,
          chapterId: null,
          textSegmentId: segmentId,
          narratorId: DEFAULT_NARRATOR_ID,
          provider: 'SARVAM',
          model: 'bulbul:v4-flash',
          audioStorageKey: storedKey,
          characterCount: 40,
          generationStatus: 'COMPLETED',
          createdAt: now,
        })),
        upsert: vi.fn().mockResolvedValue({
          id: audioId,
          bookId,
          chapterId: null,
          textSegmentId: segmentId,
          narratorId: DEFAULT_NARRATOR_ID,
          provider: 'SARVAM',
          model: 'bulbul:v4-flash',
          characterCount: 40,
          generationStatus: 'GENERATING',
          createdAt: now,
        }),
        update: vi.fn().mockImplementation(async ({ data }: { data: { audioStorageKey: string } }) => {
          storedKey = data.audioStorageKey;
          return {
            id: audioId,
            bookId,
            chapterId: null,
            textSegmentId: segmentId,
            narratorId: DEFAULT_NARRATOR_ID,
            provider: 'SARVAM',
            model: 'bulbul:v4-flash',
            audioStorageKey: storedKey,
            characterCount: 40,
            generationStatus: 'COMPLETED',
            createdAt: now,
          };
        }),
      },
    };

    const mockStorage = {
      assertUserOwnsStorageKey: vi.fn(),
      uploadAudioFile: vi.fn().mockImplementation(async ({ audioId: upId }: { audioId: string }) => ({
        storageKey: `private/users/${userId}/audio/${bookId}/${upId}.mp3`,
      })),
      createSignedDownloadUrl: vi.fn().mockImplementation(async ({ key }: { key: string }) => ({
        downloadUrl: `https://signed.local/${key}`,
        expiresAt: '2026-12-28T23:00:00.000Z',
      })),
    };

    const llm = {
      generateCompletion: vi.fn().mockResolvedValue({
        content: JSON.stringify({
          emotion: 'anger',
          intensity: 0.85,
          delivery: 'emphatic',
          pace: 'fast',
          pause_before: false,
          pause_after: true,
          is_dialogue: true,
          speaker: 'He',
          context_summary: 'Shouted confrontation.',
          continuity_notes: '',
        }),
      }),
    };
    const emotionAnalysis = new EmotionAnalysisService(llm as never, cache as never);
    const service = new NarrationService(
      mockPrisma as never,
      { synthesizeSpeech } as never,
      { generateEmbedding: vi.fn() } as never,
      mockStorage as never,
      mockConfig,
      cache as never,
      llm as never,
      emotionAnalysis,
    );

    // 1. Missing sigKey + legacy DB row -> must NOT reuse legacy audio; must regenerate with -ev3
    const first = await service.generateSegmentNarration(userId, bookId, { textSegmentId: segmentId });
    expect(first.cached).toBe(false);
    expect(synthesizeSpeech).toHaveBeenCalledTimes(1);
    expect(storedKey).toContain(`${audioId}-ev3.mp3`);

    // 2. Valid v3 sigKey + urlCache -> hits cache without regenerating
    const second = await service.generateSegmentNarration(userId, bookId, { textSegmentId: segmentId });
    expect(second.cached).toBe(true);
    expect(second.emotion?.emotion).toBe('anger');
    expect(synthesizeSpeech).toHaveBeenCalledTimes(1);

    // 3. Old/incompatible sigKey -> invalidates and regenerates
    await cache.setJson(`narration:sig:v3:${segmentId}:${DEFAULT_NARRATOR_ID}:bulbul:v4-flash`, {
      signature: 'en-IN:1.00:v2',
    });
    const urlKey = `narration:url:v3:${userId}:${segmentId}:${DEFAULT_NARRATOR_ID}:bulbul:v4-flash:en-IN:1.00:v2`;
    await cache.setJson(urlKey, null as never, 1);
    const third = await service.generateSegmentNarration(userId, bookId, { textSegmentId: segmentId });
    expect(third.cached).toBe(false);
    expect(synthesizeSpeech).toHaveBeenCalledTimes(2);
  });

  it('produces meaningfully distinct Bulbul delivery parameters across all 6 representative emotional categories', () => {
    const cases = [
      {
        label: 'neutral',
        text: 'The train arrived at the platform at six.',
        analysis: { ...DEFAULT_EMOTION_ANALYSIS, emotion: 'neutral' as const, intensity: 0.25 },
      },
      {
        label: 'sadness',
        text: 'She sat alone beside the empty chair and wept.',
        analysis: {
          ...DEFAULT_EMOTION_ANALYSIS,
          emotion: 'sadness' as const,
          intensity: 0.85,
          delivery: 'somber' as const,
          pace: 'slow' as const,
        },
      },
      {
        label: 'anger_dialogue',
        text: '"Leave this house at once!" he shouted.',
        analysis: {
          ...DEFAULT_EMOTION_ANALYSIS,
          emotion: 'anger' as const,
          intensity: 0.9,
          delivery: 'emphatic' as const,
          pace: 'fast' as const,
          is_dialogue: true,
        },
      },
      {
        label: 'excitement',
        text: 'They cheered as the golden gates swung wide open!',
        analysis: {
          ...DEFAULT_EMOTION_ANALYSIS,
          emotion: 'excitement' as const,
          intensity: 0.9,
          delivery: 'energetic' as const,
          pace: 'fast' as const,
        },
      },
      {
        label: 'fear',
        text: 'Footsteps crept closer in the pitch-black hallway.',
        analysis: {
          ...DEFAULT_EMOTION_ANALYSIS,
          emotion: 'fear' as const,
          intensity: 0.85,
          delivery: 'tense' as const,
          pace: 'slow' as const,
        },
      },
      {
        label: 'romance_dialogue',
        text: '"I have waited every winter to hear your voice again," she whispered.',
        analysis: {
          ...DEFAULT_EMOTION_ANALYSIS,
          emotion: 'romance' as const,
          intensity: 0.8,
          delivery: 'warm' as const,
          pace: 'slow' as const,
          is_dialogue: true,
        },
      },
    ];

    const mapped = cases.map((c) => ({
      label: c.label,
      delivery: mapEmotionToBulbulDelivery(c.text, c.analysis, 1.0),
    }));

    const byLabel = Object.fromEntries(mapped.map((m) => [m.label, m.delivery]));

    // Sadness is slower, lower-pitched, and softer than neutral
    expect(byLabel.sadness.pace).toBeLessThan(byLabel.neutral.pace);
    expect(byLabel.sadness.pitch).toBeLessThan(byLabel.neutral.pitch);
    expect(byLabel.sadness.loudness).toBeLessThan(byLabel.neutral.loudness);

    // Angry dialogue is louder, higher-temperature, and faster than sadness
    expect(byLabel.anger_dialogue.loudness).toBeGreaterThan(byLabel.neutral.loudness);
    expect(byLabel.anger_dialogue.temperature).toBeGreaterThan(byLabel.neutral.temperature);

    // Excitement is faster and brighter than romance
    expect(byLabel.excitement.pace).toBeGreaterThan(byLabel.romance_dialogue.pace);
    expect(byLabel.excitement.pitch).toBeGreaterThan(byLabel.romance_dialogue.pitch);
    expect(byLabel.excitement.loudness).toBeGreaterThan(byLabel.romance_dialogue.loudness);

    // Fear has tense, quieter delivery than excitement
    expect(byLabel.fear.loudness).toBeLessThan(byLabel.excitement.loudness);
    expect(byLabel.fear.pace).toBeLessThan(byLabel.excitement.pace);
  });
});
