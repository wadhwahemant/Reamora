import type { ConfigService } from '@nestjs/config';
import { DEFAULT_NARRATOR_ID, DEFAULT_NARRATORS } from './narrators.seed.js';
import { NarratorsService } from './narrators.service.js';

describe('NarratorsService', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const now = new Date('2026-12-26T00:00:00.000Z');

  const mockConfig = {
    get: vi.fn((key: string) => (key === 'SARVAM_TTS_MODEL' ? 'bulbul:v4-flash' : undefined)),
  } as unknown as ConfigService;

  it('defines an expanded verified Bulbul v4 narrator catalogue with Reamora preview statements', () => {
    expect(DEFAULT_NARRATORS.length).toBeGreaterThanOrEqual(24);

    const uniqueIds = new Set(DEFAULT_NARRATORS.map((n) => n.id));
    const uniqueVoices = new Set(DEFAULT_NARRATORS.map((n) => n.providerVoiceId));
    expect(uniqueIds.size).toBe(DEFAULT_NARRATORS.length);
    expect(uniqueVoices.size).toBe(DEFAULT_NARRATORS.length);

    for (const narrator of DEFAULT_NARRATORS) {
      expect(narrator.previewText.trim().length).toBeGreaterThan(40);
      expect(narrator.providerVoiceId).toMatch(/^[a-z0-9_]+$/);
    }

    const supportedLangs = new Set(DEFAULT_NARRATORS.map((n) => n.language));
    for (const code of [
      'en-IN',
      'hi-IN',
      'bn-IN',
      'gu-IN',
      'kn-IN',
      'ml-IN',
      'mr-IN',
      'od-IN',
      'pa-IN',
      'ta-IN',
      'te-IN',
    ]) {
      expect(supportedLangs.has(code)).toBe(true);
    }
  });

  it('synthesizes canonical Reamora preview statement via Bulbul and reuses cached storage/cache key', async () => {
    const narratorRow = {
      id: DEFAULT_NARRATOR_ID,
      name: DEFAULT_NARRATORS[0].name,
      description: DEFAULT_NARRATORS[0].description,
      provider: 'SARVAM',
      providerVoiceId: DEFAULT_NARRATORS[0].providerVoiceId,
      language: 'en-IN',
      genderLabel: 'Female',
      previewAudioKey: null,
      isActive: true,
      createdAt: now,
    };

    const updateMock = vi.fn().mockResolvedValue({
      ...narratorRow,
      previewAudioKey: `system/narrators/${DEFAULT_NARRATOR_ID}/preview-reamora-v1.mp3`,
    });

    const mockPrisma = {
      ensureConfigured: vi.fn(),
      narrator: {
        findUnique: vi.fn().mockResolvedValue(narratorRow),
        update: updateMock,
      },
    };

    const synthesizeSpeech = vi.fn().mockResolvedValue({
      audioBuffer: Buffer.from('mp3-preview-bytes'),
      model: 'bulbul:v4-flash',
      languageCode: 'en-IN',
    });

    const uploadObject = vi.fn().mockResolvedValue({
      storageKey: `system/narrators/${DEFAULT_NARRATOR_ID}/preview-reamora-v1.mp3`,
    });

    const createSignedDownloadUrl = vi.fn().mockResolvedValue({
      downloadUrl: 'https://supabase.local/signed/reamora-preview.mp3',
      storageKey: `system/narrators/${DEFAULT_NARRATOR_ID}/preview-reamora-v1.mp3`,
      expiresAt: '2026-12-26T01:00:00.000Z',
    });

    const cacheStore = new Map<string, unknown>();
    const mockCache = {
      getJson: vi.fn(async (key: string) => cacheStore.get(key) ?? null),
      setJson: vi.fn(async (key: string, val: unknown) => {
        cacheStore.set(key, val);
      }),
      delete: vi.fn(async (key: string) => {
        cacheStore.delete(key);
      }),
    };

    const service = new NarratorsService(
      mockPrisma as never,
      { synthesizeSpeech } as never,
      { uploadObject, createSignedDownloadUrl } as never,
      mockConfig,
      mockCache as never,
    );

    const first = await service.generateOrGetPreview(userId, DEFAULT_NARRATOR_ID, {});
    expect(first.cached).toBe(false);
    expect(synthesizeSpeech).toHaveBeenCalledWith(
      expect.objectContaining({
        text: DEFAULT_NARRATORS[0].previewText,
        speaker: DEFAULT_NARRATORS[0].providerVoiceId,
        targetLanguageCode: 'en-IN',
      }),
    );
    expect(uploadObject).toHaveBeenCalledWith(
      expect.objectContaining({
        key: `system/narrators/${DEFAULT_NARRATOR_ID}/preview-reamora-v1.mp3`,
      }),
    );
    expect(updateMock).toHaveBeenCalled();

    // Subsequent call after previewAudioKey is stored serves cached response without re-invoking Bulbul TTS
    mockPrisma.narrator.findUnique.mockResolvedValue({
      ...narratorRow,
      previewAudioKey: `system/narrators/${DEFAULT_NARRATOR_ID}/preview-reamora-v1.mp3`,
    });

    const second = await service.generateOrGetPreview(userId, DEFAULT_NARRATOR_ID, {});
    expect(second.cached).toBe(false); // first cached response object stored in cacheStore
    expect(second.audioUrl).toBe('https://supabase.local/signed/reamora-preview.mp3');
    expect(synthesizeSpeech).toHaveBeenCalledTimes(1);
  });
});
