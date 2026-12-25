import { CompanionService } from './companion.service.js';

describe('CompanionService', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const bookId = '22222222-2222-4222-8222-222222222222';
  const lateSegmentId = '99999999-9999-4999-8999-999999999999';

  it('enforces server-side spoiler ceiling from reading_progress even if caller passes a later segment', async () => {
    const mockPrisma = {
      userPreference: {
        findUnique: vi.fn().mockResolvedValue({ spoilerMode: 'PREVENT' }),
      },
      readingProgress: {
        findUnique: vi.fn().mockResolvedValue({
          textSegment: {
            segmentIndex: 3,
            chapter: { title: 'Chapter 1' },
          },
          chapter: { title: 'Chapter 1' },
        }),
      },
      textSegment: {
        count: vi.fn().mockResolvedValue(40),
        findFirst: vi
          .fn()
          .mockResolvedValueOnce({ segmentIndex: 0, chapter: { title: 'Prologue' } })
          .mockResolvedValueOnce({ segmentIndex: 35, chapter: { title: 'Ending' } }),
      },
    };

    const service = new CompanionService(
      mockPrisma as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    const boundary = await service.resolveReadingBoundary({
      userId,
      bookId,
      conversationSpoilerPermission: false,
      requestedSegmentId: lateSegmentId,
    });

    expect(boundary.allowSpoilers).toBe(false);
    expect(boundary.permittedMaxSegmentIndex).toBe(3);
    expect(boundary.currentSegmentIndex).toBe(3);
    expect(boundary.restrictedFutureContent).toBe(true);
  });

  it('allows full-book boundary only when conversation spoilerPermission is explicitly enabled', async () => {
    const mockPrisma = {
      userPreference: {
        findUnique: vi.fn().mockResolvedValue({ spoilerMode: 'PREVENT' }),
      },
      readingProgress: {
        findUnique: vi.fn().mockResolvedValue({
          textSegment: {
            segmentIndex: 3,
            chapter: { title: 'Chapter 1' },
          },
          chapter: { title: 'Chapter 1' },
        }),
      },
      textSegment: {
        count: vi.fn().mockResolvedValue(40),
        findFirst: vi
          .fn()
          .mockResolvedValueOnce({ segmentIndex: 0, chapter: { title: 'Prologue' } })
          .mockResolvedValueOnce({ segmentIndex: 39 }),
      },
    };

    const service = new CompanionService(
      mockPrisma as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    const boundary = await service.resolveReadingBoundary({
      userId,
      bookId,
      conversationSpoilerPermission: true,
    });

    expect(boundary.allowSpoilers).toBe(true);
    expect(boundary.permittedMaxSegmentIndex).toBe(39);
    expect(boundary.restrictedFutureContent).toBe(false);
  });

  it('filters pgvector similarity retrieval strictly by permittedMaxSegmentIndex', async () => {
    const queryRawMock = vi.fn().mockResolvedValue([
      {
        text_segment_id: '33333333-3333-4333-8333-333333333333',
        segment_index: 2,
        page_number: 2,
        chapter_title: 'Chapter 1',
        text: 'Early plot detail safely revealed.',
        similarity: 0.91,
      },
    ]);

    const mockPrisma = {
      bookEmbedding: {
        count: vi.fn().mockResolvedValue(12),
      },
      $queryRaw: queryRawMock,
    };

    const mockSarvamHttp = {
      isConfigured: vi.fn().mockReturnValue(true),
    };

    const mockEmbeddings = {
      embedQuery: vi.fn().mockResolvedValue({
        embedding: Array.from({ length: 768 }, () => 0.01),
        model: 'embeddinggemma-2',
        latencyMs: 30,
      }),
    };

    const service = new CompanionService(
      mockPrisma as never,
      mockSarvamHttp as never,
      mockEmbeddings as never,
      {} as never,
      {} as never,
      {} as never,
    );

    const { passages, retrievalMode } = await service.retrievePassages({
      userId,
      bookId,
      query: 'How did the story end?',
      boundary: {
        allowSpoilers: false,
        permittedMaxSegmentIndex: 3,
        totalSegments: 40,
        restrictedFutureContent: true,
        currentSegmentIndex: 3,
        currentSectionTitle: 'Chapter 1',
      },
      topK: 4,
    });

    expect(retrievalMode).toBe('semantic');
    expect(passages).toHaveLength(1);
    expect(passages[0]?.segmentIndex).toBe(2);
    expect(queryRawMock).toHaveBeenCalledTimes(1);
    const interpolatedValues = queryRawMock.mock.calls[0]?.slice(1);
    expect(interpolatedValues).toContain(3);
  });

  it('detects user intent for current passage, read summary, and full book context', () => {
    const service = new CompanionService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    expect(service.detectIntentScope('Explain this paragraph')).toBe('CURRENT_PASSAGE');
    expect(service.detectIntentScope("Summarize what I've read so far")).toBe('READ_SUMMARY');
    expect(service.detectIntentScope('Explain everything till here')).toBe('READ_SUMMARY');
    expect(service.detectIntentScope('Give me the full book context with spoilers')).toBe(
      'FULL_BOOK',
    );
    expect(service.detectIntentScope('Any question', 'READ_SUMMARY')).toBe('READ_SUMMARY');
  });

  it('retrieves chronological segments up to reading boundary for READ_SUMMARY and full book when unlocked', async () => {
    const findManyMock = vi.fn().mockResolvedValue([
      {
        id: 'seg-1',
        segmentIndex: 0,
        text: 'Chapter 1 intro.',
        chapter: { title: 'Chapter 1' },
        page: { pageNumber: 1 },
      },
      {
        id: 'seg-2',
        segmentIndex: 1,
        text: 'Chapter 1 clarity note.',
        chapter: { title: 'Chapter 1' },
        page: { pageNumber: 1 },
      },
    ]);

    const mockPrisma = {
      textSegment: {
        findMany: findManyMock,
      },
      bookEmbedding: {
        count: vi.fn().mockResolvedValue(0),
      },
    };

    const service = new CompanionService(
      mockPrisma as never,
      { isConfigured: vi.fn().mockReturnValue(false) } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    const summaryRes = await service.retrievePassages({
      userId,
      bookId,
      query: 'Summarize what I have read so far',
      boundary: {
        allowSpoilers: false,
        permittedMaxSegmentIndex: 5,
        totalSegments: 20,
        restrictedFutureContent: true,
        currentSegmentIndex: 5,
        currentSectionTitle: 'Chapter 1',
      },
      topK: 5,
    });

    expect(summaryRes.effectiveScope).toBe('READ_SUMMARY');
    expect(summaryRes.passages).toHaveLength(2);
    expect(findManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { bookId, segmentIndex: { lte: 5 } },
      }),
    );

    await service.retrievePassages({
      userId,
      bookId,
      query: 'Give me the full book context',
      boundary: {
        allowSpoilers: true,
        permittedMaxSegmentIndex: 19,
        totalSegments: 20,
        restrictedFutureContent: false,
        currentSegmentIndex: 5,
        currentSectionTitle: 'Chapter 1',
      },
      topK: 5,
    });

    expect(findManyMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { bookId },
      }),
    );
  });
});
