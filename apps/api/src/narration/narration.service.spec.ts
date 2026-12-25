import type { ConfigService } from '@nestjs/config';
import { DEFAULT_NARRATOR_ID } from '../narrators/narrators.seed.js';
import { NarrationService } from './narration.service.js';

describe('NarrationService', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const bookId = '22222222-2222-4222-8222-222222222222';
  const segmentId = '33333333-3333-4333-8333-333333333333';
  const audioId = '44444444-4444-4444-8444-444444444444';
  const now = new Date('2026-12-26T00:00:00.000Z');

  const mockConfig = {
    get: vi.fn((key: string) => (key === 'SARVAM_TTS_MODEL' ? 'bulbul:v4-flash' : undefined)),
  } as unknown as ConfigService;

  const mockEmbeddings = {
    generateEmbedding: vi.fn(),
  };

  it('reuses cached COMPLETED AudioSegment without calling Bulbul TTS', async () => {
    const cachedKey = `private/users/${userId}/audio/${bookId}/${audioId}.mp3`;
    const mockPrisma = {
      ensureConfigured: vi.fn(),
      book: {
        findFirst: vi.fn().mockResolvedValue({ id: bookId, userId, language: 'en-IN' }),
      },
      textSegment: {
        findFirst: vi.fn().mockResolvedValue({
          id: segmentId,
          bookId,
          chapterId: null,
          text: 'Hello reader.',
          characterCount: 13,
        }),
      },
      userPreference: {
        findUnique: vi.fn().mockResolvedValue({ narratorId: DEFAULT_NARRATOR_ID, narrationSpeed: '1.0' }),
      },
      narrator: {
        findUnique: vi.fn().mockResolvedValue({
          id: DEFAULT_NARRATOR_ID,
          providerVoiceId: 'simran_en_customer',
          language: 'en-IN',
          isActive: true,
        }),
      },
      audioSegment: {
        findUnique: vi.fn().mockResolvedValue({
          id: audioId,
          bookId,
          chapterId: null,
          textSegmentId: segmentId,
          narratorId: DEFAULT_NARRATOR_ID,
          provider: 'SARVAM',
          model: 'bulbul:v4-flash',
          audioStorageKey: cachedKey,
          characterCount: 13,
          generationStatus: 'COMPLETED',
          errorMessage: null,
          createdAt: now,
        }),
      },
    };

    const mockBulbul = {
      synthesizeSpeech: vi.fn(),
    };

    const mockStorage = {
      assertUserOwnsStorageKey: vi.fn(),
      createSignedDownloadUrl: vi.fn().mockResolvedValue({
        downloadUrl: 'https://supabase.local/signed/cached.mp3',
        storageKey: cachedKey,
        expiresAt: '2026-12-26T01:00:00.000Z',
      }),
    };

    const service = new NarrationService(
      mockPrisma as never,
      mockBulbul as never,
      mockEmbeddings as never,
      mockStorage as never,
      mockConfig,
    );

    const result = await service.generateSegmentNarration(userId, bookId, {
      textSegmentId: segmentId,
    });

    expect(result.cached).toBe(true);
    expect(result.audioUrl).toContain('cached.mp3');
    expect(mockBulbul.synthesizeSpeech).not.toHaveBeenCalled();
  });

  it('generates Bulbul narration, uploads MP3 to Supabase Storage, and persists AudioSegment on cache miss', async () => {
    const generatedKey = `private/users/${userId}/audio/${bookId}/${audioId}.mp3`;
    const mockPrisma = {
      ensureConfigured: vi.fn(),
      book: {
        findFirst: vi.fn().mockResolvedValue({ id: bookId, userId, language: 'en-IN' }),
      },
      textSegment: {
        findFirst: vi.fn().mockResolvedValue({
          id: segmentId,
          bookId,
          chapterId: null,
          text: 'A fresh paragraph for Bulbul.',
          characterCount: 29,
        }),
      },
      userPreference: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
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
        upsert: vi.fn().mockResolvedValue({
          id: audioId,
          bookId,
          chapterId: null,
          textSegmentId: segmentId,
          narratorId: DEFAULT_NARRATOR_ID,
          provider: 'SARVAM',
          model: 'bulbul:v4-flash',
          audioStorageKey: null,
          characterCount: 29,
          generationStatus: 'GENERATING',
          errorMessage: null,
          createdAt: now,
        }),
        update: vi.fn().mockResolvedValue({
          id: audioId,
          bookId,
          chapterId: null,
          textSegmentId: segmentId,
          narratorId: DEFAULT_NARRATOR_ID,
          provider: 'SARVAM',
          model: 'bulbul:v4-flash',
          audioStorageKey: generatedKey,
          characterCount: 29,
          generationStatus: 'COMPLETED',
          errorMessage: null,
          createdAt: now,
        }),
      },
    };

    const mp3Buffer = Buffer.from('ID3-MP3-DATA');
    const mockBulbul = {
      synthesizeSpeech: vi.fn().mockResolvedValue({
        audioBuffer: mp3Buffer,
        contentType: 'audio/mpeg',
        model: 'bulbul:v4-flash',
        speaker: 'simran_en_customer',
        languageCode: 'en-IN',
        characterCount: 29,
        latencyMs: 120,
      }),
    };

    const mockStorage = {
      uploadAudioFile: vi.fn().mockResolvedValue({
        storageKey: generatedKey,
        fullPath: `reamora-storage/${generatedKey}`,
        provider: 'supabase-storage',
      }),
      createSignedDownloadUrl: vi.fn().mockResolvedValue({
        downloadUrl: 'https://supabase.local/signed/generated.mp3',
        storageKey: generatedKey,
        expiresAt: '2026-12-26T01:00:00.000Z',
      }),
    };

    const service = new NarrationService(
      mockPrisma as never,
      mockBulbul as never,
      mockEmbeddings as never,
      mockStorage as never,
      mockConfig,
    );

    const result = await service.generateSegmentNarration(userId, bookId, {
      textSegmentId: segmentId,
    });

    expect(result.cached).toBe(false);
    expect(result.generationStatus).toBe('COMPLETED');
    expect(result.storageKey).toBe(generatedKey);
    expect(mockBulbul.synthesizeSpeech).toHaveBeenCalledTimes(1);
    expect(mockStorage.uploadAudioFile).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        bookId,
        audioId,
        body: mp3Buffer,
      }),
    );
  });
});
