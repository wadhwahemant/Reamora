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

  it('lists valid PDFs in the collection folder and joins user parse status', async () => {
    await fs.writeFile(path.join(tempDir, 'clean_code_notes.pdf'), '%PDF-1.7\ncontent');
    await fs.writeFile(path.join(tempDir, 'README.md'), '# Ignore non-pdf');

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
    expect(res.folderPath).toBe(tempDir);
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

  it('uploads valid PDFs to collection directory and rejects non-PDF content', async () => {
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
    const savedBytes = await fs.readFile(path.join(tempDir, 'Deep Work Summary.pdf'));
    expect(savedBytes.toString('ascii')).toContain('%PDF-1.7');
  });

  it('prevents path traversal and submits PDF from folder for Document AI parsing', async () => {
    await expect(
      service.parseCollectionPdf(userId, '../secret.pdf', {
        language: 'en-IN',
        forceReparse: false,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.parseCollectionPdf(userId, 'missing.pdf', {
        language: 'en-IN',
        forceReparse: false,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    await fs.writeFile(path.join(tempDir, 'test_book.pdf'), '%PDF-1.7\nsample book text');

    const result = await service.parseCollectionPdf(userId, 'test_book.pdf', {
      language: 'en-IN',
      forceReparse: false,
    });

    expect(result).toMatchObject({
      alreadyParsed: false,
      bookId: '22222222-2222-4222-8222-222222222222',
      jobId: 'docai-job-1',
      status: 'processing',
      fileName: 'test_book.pdf',
    });

    (
      mockPrisma.book.findFirst as unknown as ReturnType<typeof vi.fn>
    ).mockResolvedValueOnce({
      id: '22222222-2222-4222-8222-222222222222',
      title: 'Test Book',
      language: 'en-IN',
      _count: { textSegments: 10 },
    });

    const cachedResult = await service.parseCollectionPdf(userId, 'test_book.pdf', {
      language: 'en-IN',
      forceReparse: false,
    });
    expect(cachedResult.alreadyParsed).toBe(true);
    expect(cachedResult.jobId).toBeNull();
  });
});

