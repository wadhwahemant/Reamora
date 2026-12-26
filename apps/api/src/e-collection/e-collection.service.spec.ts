import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BooksService } from '../books/books.service.js';
import type { EnvConfig } from '../config/env.schema.js';
import type { DocumentAiService } from '../doc-ai/doc-ai.module.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ECollectionService } from './e-collection.service.js';

describe('ECollectionService', () => {
  let tempDir: string;
  let service: ECollectionService;
  let mockPrisma: PrismaService;
  let mockBooksService: BooksService;
  let mockDocAiService: DocumentAiService;

  const userId = '11111111-1111-4111-8111-111111111111';
  const otherUserId = '99999999-9999-4999-8999-999999999999';

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'reamora-ecollection-'));

    const configService = {
      get: vi.fn((key: keyof EnvConfig) =>
        key === 'E_COLLECTION_DIR' ? tempDir : undefined,
      ),
    } as unknown as ConfigService<EnvConfig, true>;

    mockPrisma = {
      isDatabaseConfigured: vi.fn().mockReturnValue(true),
      book: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(null),
      },
      processingJob: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaService;

    mockBooksService = {
      uploadBookFile: vi.fn().mockResolvedValue({
        id: '22222222-2222-4222-8222-222222222222',
        title: 'Clean Code Notes',
        fileName: 'clean_code_notes.pdf',
      }),
    } as unknown as BooksService;

    mockDocAiService = {
      submitBookForParsing: vi.fn().mockResolvedValue({
        jobId: 'docai-job-1',
        status: 'processing',
        bookId: '22222222-2222-4222-8222-222222222222',
        language: 'en-IN',
      }),
    } as unknown as DocumentAiService;

    service = new ECollectionService(
      configService,
      mockPrisma,
      mockBooksService,
      mockDocAiService,
    );
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('lists valid PDFs in the user-isolated collection folder and joins user parse status', async () => {
    const userDir = path.join(tempDir, 'users', userId);
    await fs.mkdir(userDir, { recursive: true });
    await fs.writeFile(path.join(userDir, 'clean_code_notes.pdf'), '%PDF-1.7\ncontent');
    await fs.writeFile(path.join(userDir, 'README.md'), '# Ignore non-pdf');

    (
      mockPrisma.book.findMany as unknown as ReturnType<typeof vi.fn>
    ).mockResolvedValueOnce([
      {
        id: '22222222-2222-4222-8222-222222222222',
        title: 'Clean Code Notes',
        author: 'Robert C. Martin',
        fileName: 'clean_code_notes.pdf',
        language: 'en-IN',
        processingStatus: 'READY',
        processingError: null,
        totalPages: 18,
        _count: { textSegments: 42 },
      },
    ]);

    const res = await service.listCollectionPdfs(userId);
    expect(res.folderPath).toBe(userDir);
    expect(res.totalCount).toBe(1);
    expect(res.items[0]).toMatchObject({
      fileName: 'clean_code_notes.pdf',
      title: 'Clean Code Notes',
      isValidPdf: true,
      bookId: '22222222-2222-4222-8222-222222222222',
      processingStatus: 'READY',
      segmentsCount: 42,
      isParsed: true,
    });
  });

  it('isolates User A and User B PDFs and rejects unauthorized streaming or root admin PDFs', async () => {
    await service.uploadPdfToCollection(userId, {
      originalname: 'alice_private.pdf',
      mimetype: 'application/pdf',
      size: 16,
      buffer: Buffer.from('%PDF-1.7\nalice!'),
    });
    await fs.writeFile(path.join(tempDir, 'admin_curated.pdf'), '%PDF-1.7\nadmin!!');

    const userBList = await service.listCollectionPdfs(otherUserId, 'USER');
    expect(userBList.totalCount).toBe(0);

    await expect(
      service.streamCollectionPdf(otherUserId, 'alice_private.pdf', 'USER'),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      service.parseCollectionPdf(
        otherUserId,
        'alice_private.pdf',
        { language: 'en-IN', forceReparse: false },
        'USER',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      service.streamCollectionPdf(otherUserId, 'admin_curated.pdf', 'USER'),
    ).rejects.toBeInstanceOf(NotFoundException);

    const adminList = await service.listCollectionPdfs(otherUserId, 'ADMIN');
    expect(adminList.items.map((i) => i.fileName)).toContain('admin_curated.pdf');
    const adminStream = await service.streamCollectionPdf(
      otherUserId,
      'admin_curated.pdf',
      'ADMIN',
    );
    expect(adminStream).toBeDefined();
  });

  it('uploads valid PDFs to user collection directory and rejects non-PDF content', async () => {
    const invalid = {
      originalname: 'malware.exe',
      mimetype: 'application/octet-stream',
      size: 10,
      buffer: Buffer.from('MZ-not-a-pdf'),
    };
    await expect(service.uploadPdfToCollection(userId, invalid)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    const valid = {
      originalname: 'Deep Work Summary.pdf',
      mimetype: 'application/pdf',
      size: 16,
      buffer: Buffer.from('%PDF-1.7\nhello!!'),
    };
    const uploaded = await service.uploadPdfToCollection(userId, valid);
    expect(uploaded.fileName).toBe('Deep Work Summary.pdf');
    expect(uploaded.isValidPdf).toBe(true);
    const savedBytes = await fs.readFile(
      path.join(tempDir, 'users', userId, 'Deep Work Summary.pdf'),
    );
    expect(savedBytes.toString('ascii')).toContain('%PDF-1.7');
  });

  it('prevents path traversal, forwards OCR options, and prevents duplicate books/jobs on retry', async () => {
    await expect(
      service.parseCollectionPdf(userId, '../secret.pdf', {
        language: 'en-IN',
        forceReparse: false,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.streamCollectionPdf(userId, '../secret.pdf', 'USER'),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.parseCollectionPdf(userId, 'missing.pdf', {
        language: 'en-IN',
        forceReparse: false,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    const userDir = path.join(tempDir, 'users', userId);
    await fs.mkdir(userDir, { recursive: true });
    await fs.writeFile(path.join(userDir, 'test_book.pdf'), '%PDF-1.7\nsample book text');

    for (const contentType of ['printed', 'handwritten', 'mixed'] as const) {
      await service.parseCollectionPdf(userId, 'test_book.pdf', {
        language: 'en-IN',
        forceReparse: false,
        contentType,
        digitalText: contentType === 'printed',
      });
      expect(mockDocAiService.submitBookForParsing).toHaveBeenLastCalledWith(
        userId,
        '22222222-2222-4222-8222-222222222222',
        'en-IN',
        {
          contentType,
          digitalText: contentType === 'printed',
        },
      );
    }

    // Failed book retry reuses existing Book ID without creating a duplicate Book
    vi.mocked(mockBooksService.uploadBookFile).mockClear();
    vi.mocked(mockPrisma.book.findFirst).mockResolvedValueOnce({
      id: '22222222-2222-4222-8222-222222222222',
      title: 'Test Book',
      language: 'en-IN',
      processingStatus: 'FAILED',
      _count: { textSegments: 0 },
    } as never);

    const retryResult = await service.parseCollectionPdf(userId, 'test_book.pdf', {
      language: 'en-IN',
      forceReparse: false,
      contentType: 'handwritten',
      digitalText: false,
    });
    expect(mockBooksService.uploadBookFile).not.toHaveBeenCalled();
    expect(retryResult.bookId).toBe('22222222-2222-4222-8222-222222222222');

    // In-progress book returns existing running job without creating duplicate job
    vi.mocked(mockDocAiService.submitBookForParsing).mockClear();
    vi.mocked(mockPrisma.book.findFirst).mockResolvedValueOnce({
      id: '22222222-2222-4222-8222-222222222222',
      title: 'Test Book',
      language: 'en-IN',
      processingStatus: 'PROCESSING',
      _count: { textSegments: 0 },
    } as never);
    vi.mocked(mockPrisma.processingJob.findFirst).mockResolvedValueOnce({
      externalJobId: 'existing-running-job',
    } as never);

    const inFlightResult = await service.parseCollectionPdf(userId, 'test_book.pdf', {
      language: 'en-IN',
      forceReparse: false,
    });
    expect(mockDocAiService.submitBookForParsing).not.toHaveBeenCalled();
    expect(inFlightResult.jobId).toBe('existing-running-job');

    // Already READY book returns cached result
    vi.mocked(mockPrisma.book.findFirst).mockResolvedValueOnce({
      id: '22222222-2222-4222-8222-222222222222',
      title: 'Test Book',
      language: 'en-IN',
      processingStatus: 'READY',
      _count: { textSegments: 10 },
    } as never);

    const cachedResult = await service.parseCollectionPdf(userId, 'test_book.pdf', {
      language: 'en-IN',
      forceReparse: false,
    });
    expect(cachedResult.alreadyParsed).toBe(true);
    expect(cachedResult.jobId).toBeNull();
  });
});

