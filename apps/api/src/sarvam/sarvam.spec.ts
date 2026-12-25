import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import {
  cleanBlockText,
  parseMarkdownToBookSegments,
  sanitizeExtractedMarkdown,
} from '../doc-ai/markdown-parser.util.js';
import { sanitizeTextForSpeech, splitTextForBulbul } from './bulbul/bulbul.service.js';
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

  it('strips embedded base64 images, markdown symbols, and non-spoken punctuation from narration text', () => {
    const dirtyMd = [
      '## The Hidden Architecture',
      '',
      '![Image]\n(data:image/jpeg;base64,/9j/2wCEAAUD' + 'A'.repeat(120) + '==)',
      '',
      '- **Signal** vs. _noise_ in [communication theory](https://example.com).',
      '',
      '---',
    ].join('\n');

    expect(sanitizeExtractedMarkdown(dirtyMd)).not.toContain('data:image/jpeg');
    expect(cleanBlockText('## Section Title')).toBe('Section Title');
    expect(cleanBlockText('---')).toBe('');

    const segments = parseMarkdownToBookSegments(dirtyMd, 'Sample');
    expect(segments).toHaveLength(2);
    expect(segments[0]?.text).toBe('The Hidden Architecture');
    expect(segments[1]?.text).toBe('Signal vs. noise in communication theory.');
    expect(sanitizeTextForSpeech('1. First point / second point... • *ok*')).toBe(
      '1, First point, second point. ok',
    );
  });
});
