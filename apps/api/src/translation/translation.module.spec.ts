import type { ConfigService } from '@nestjs/config';
import { TranslationService } from './translation.module.js';

describe('TranslationService', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const bookId = '22222222-2222-4222-8222-222222222222';
  const segmentId = '33333333-3333-4333-8333-333333333333';
  const translationId = '44444444-4444-4444-8444-444444444444';
  const now = new Date('2026-12-26T00:00:00.000Z');

  const mockConfig = {
    get: vi.fn((key: string) => (key === 'SARVAM_TRANSLATE_MODEL' ? 'mayura:v1' : undefined)),
  } as unknown as ConfigService;

  it('returns cached translation and preserves original segment text without calling Mayura', async () => {
    const mockPrisma = {
      ensureConfigured: vi.fn(),
      book: {
        findFirst: vi.fn().mockResolvedValue({ id: bookId, language: 'en-IN' }),
      },
      textSegment: {
        findFirst: vi.fn().mockResolvedValue({
          id: segmentId,
          text: 'All grown-ups were once children.',
        }),
      },
      translation: {
        findUnique: vi.fn().mockResolvedValue({
          id: translationId,
          textSegmentId: segmentId,
          sourceLanguage: 'en-IN',
          targetLanguage: 'hi-IN',
          translatedText: 'सभी बड़े कभी बच्चे थे।',
          provider: 'SARVAM',
          model: 'mayura:v1',
          createdAt: now,
        }),
      },
    };

    const mockTranslator = {
      translateText: vi.fn(),
    };

    const service = new TranslationService(
      mockPrisma as never,
      mockTranslator as never,
      mockConfig,
    );

    const res = await service.translateBookSegment(userId, bookId, {
      textSegmentId: segmentId,
      targetLanguage: 'hi-IN',
      mode: 'formal',
    });

    expect(res.cached).toBe(true);
    expect(res.originalText).toBe('All grown-ups were once children.');
    expect(res.translatedText).toBe('सभी बड़े कभी बच्चे थे।');
    expect(mockTranslator.translateText).not.toHaveBeenCalled();
  });
});
