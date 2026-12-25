import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { splitTextForBulbul } from './bulbul/bulbul.service.js';
import {
  formatDocumentForEmbeddingGemma,
  formatQueryForEmbeddingGemma,
  toPgVectorLiteral,
} from './embeddings/sarvam-embeddings.service.js';
import { SarvamHttpService } from './sarvam-http.service.js';
import { EMBEDDING_DIMENSIONS } from './sarvam.types.js';

describe('Sarvam helpers & HTTP guard', () => {
  it('splits long text into chunks under Bulbul character limit at sentence boundaries', () => {
    const sentence = 'The old lighthouse stood above the rocky cove. ';
    const longText = sentence.repeat(80); // ~3,760 chars
    const chunks = splitTextForBulbul(longText, 2500);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(2500);
      expect(chunk.length).toBeGreaterThan(0);
    }
  });

  it('formats query and passage inputs for embeddinggemma-2 and builds pgvector literal', () => {
    expect(formatQueryForEmbeddingGemma('Who is the narrator?')).toBe(
      'task: search result | query: Who is the narrator?',
    );
    expect(formatDocumentForEmbeddingGemma('Chapter text', 'Moby Dick')).toBe(
      'title: Moby Dick | text: Chapter text',
    );

    const vec = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0.125);
    const literal = toPgVectorLiteral(vec);
    expect(literal.startsWith('[0.125,')).toBe(true);
    expect(literal.endsWith(']')).toBe(true);
  });

  it('throws 503 SARVAM_API_KEY_MISSING when key is not configured', () => {
    const mockConfig = {
      get: vi.fn().mockReturnValue(undefined),
    } as unknown as ConfigService;
    const mockPrisma = {
      isDatabaseConfigured: vi.fn().mockReturnValue(false),
    };

    const http = new SarvamHttpService(mockConfig, mockPrisma as never);
    expect(http.isConfigured()).toBe(false);
    expect(() => http.requireApiKey()).toThrow(ServiceUnavailableException);
  });
});
