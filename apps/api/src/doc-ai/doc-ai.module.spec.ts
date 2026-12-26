import { DocumentAiService, parseBookBodySchema } from './doc-ai.module.js';

describe('DocumentAiService & OCR validation', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const bookId = '22222222-2222-4222-8222-222222222222';

  it('validates OCR contentType and digitalText parameters in parseBookBodySchema', () => {
    expect(
      parseBookBodySchema.parse({
        language: 'en-IN',
        contentType: 'printed',
        digitalText: false,
      }),
    ).toEqual({
      language: 'en-IN',
      contentType: 'printed',
      digitalText: false,
    });

    expect(
      parseBookBodySchema.parse({
        language: 'hi-IN',
        contentType: 'handwritten',
        digitalText: false,
      }),
    ).toEqual({
      language: 'hi-IN',
      contentType: 'handwritten',
      digitalText: false,
    });

    expect(
      parseBookBodySchema.parse({
        language: 'en-IN',
        contentType: 'mixed',
      }),
    ).toEqual({
      language: 'en-IN',
      contentType: 'mixed',
    });

    expect(() =>
      parseBookBodySchema.parse({
        language: 'en-IN',
        contentType: 'invalid_type',
      }),
    ).toThrow();
  });

  it('appends content_type and digital_text to Sarvam Document AI FormData when provided', async () => {
    const postFormData = vi.fn().mockResolvedValue({
      job_id: 'job-ocr-123',
      job_state: 'queued',
    });

    const mockPrisma = {
      ensureConfigured: vi.fn(),
      book: {
        findFirst: vi.fn().mockResolvedValue({
          id: bookId,
          userId,
          fileName: 'scanned-notes.pdf',
          originalFileKey: 'books/scanned-notes.pdf',
          language: 'en-IN',
        }),
        update: vi.fn().mockResolvedValue({}),
      },
      processingJob: {
        create: vi.fn().mockResolvedValue({}),
      },
    };

    const mockStorage = {
      downloadOwnedObject: vi.fn().mockResolvedValue({
        data: Buffer.from('%PDF-1.4 test'),
        contentType: 'application/pdf',
      }),
    };

    const service = new DocumentAiService(
      mockPrisma as never,
      mockStorage as never,
      { postFormData, recordAiLog: vi.fn().mockResolvedValue(undefined) } as never,
      {} as never,
    );

    const result = await service.submitBookForParsing(userId, bookId, 'en-IN', {
      contentType: 'handwritten',
      digitalText: false,
    });

    expect(result).toEqual({
      jobId: 'job-ocr-123',
      status: 'processing',
      bookId,
      language: 'en-IN',
    });

    expect(postFormData).toHaveBeenCalledTimes(1);
    const [endpoint, formData] = postFormData.mock.calls[0] as [string, FormData];
    expect(endpoint).toBe('/doc-ai/v1/job/parse');
    expect(formData.get('language')).toBe('en-IN');
    expect(formData.get('output_format')).toBe('md');
    expect(formData.get('content_type')).toBe('handwritten');
    expect(formData.get('digital_text')).toBe('false');
  });

  it('omits content_type and digital_text when OCR options are not specified', async () => {
    const postFormData = vi.fn().mockResolvedValue({
      job_id: 'job-std-456',
      job_state: 'processing',
    });

    const mockPrisma = {
      ensureConfigured: vi.fn(),
      book: {
        findFirst: vi.fn().mockResolvedValue({
          id: bookId,
          userId,
          fileName: 'standard.pdf',
          originalFileKey: 'books/standard.pdf',
          language: 'en-IN',
        }),
        update: vi.fn().mockResolvedValue({}),
      },
      processingJob: {
        create: vi.fn().mockResolvedValue({}),
      },
    };

    const mockStorage = {
      downloadOwnedObject: vi.fn().mockResolvedValue({
        data: Buffer.from('%PDF-1.4 test'),
        contentType: 'application/pdf',
      }),
    };

    const service = new DocumentAiService(
      mockPrisma as never,
      mockStorage as never,
      { postFormData, recordAiLog: vi.fn().mockResolvedValue(undefined) } as never,
      {} as never,
    );

    await service.submitBookForParsing(userId, bookId, 'en-IN');

    const [, formData] = postFormData.mock.calls[0] as [string, FormData];
    expect(formData.get('content_type')).toBeNull();
    expect(formData.get('digital_text')).toBeNull();
  });

  it('marks Book and ProcessingJob as FAILED when Sarvam status is failed or rejected', async () => {
    const bookUpdate = vi.fn().mockResolvedValue({});
    const jobUpdate = vi.fn().mockResolvedValue({});
    const mockPrisma = {
      processingJob: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'pjob-1',
          bookId,
          status: 'RUNNING',
        }),
        update: jobUpdate,
      },
      book: {
        update: bookUpdate,
      },
    };

    const mockSarvam = {
      requireApiKey: vi.fn().mockReturnValue('test-key'),
      getBaseUrl: vi.fn().mockReturnValue('https://api.sarvam.ai'),
      getTimeoutMs: vi.fn().mockReturnValue(5000),
    };

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'failed',
          error_message: 'Corrupted PDF page image',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const service = new DocumentAiService(
      mockPrisma as never,
      {} as never,
      mockSarvam as never,
      {} as never,
    );

    const status = await service.getJobStatus(userId, 'job-fail-1');
    expect(status.status).toBe('failed');
    expect(status.errorMessage).toBe('Corrupted PDF page image');
    expect(bookUpdate).toHaveBeenCalledWith({
      where: { id: bookId },
      data: {
        processingStatus: 'FAILED',
        processingError: 'Corrupted PDF page image',
      },
    });
    expect(jobUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'pjob-1' },
        data: expect.objectContaining({
          status: 'FAILED',
          errorMessage: 'Corrupted PDF page image',
        }),
      }),
    );

    vi.unstubAllGlobals();
  });
});
