import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '../config/env.schema.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { SupabaseStorageProvider } from '../storage/supabase-storage.provider.js';
import { BooksService } from './books.service.js';

describe('BooksService', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const bookId = '22222222-2222-4222-8222-222222222222';
  const audioId = '33333333-3333-4333-8333-333333333333';

  const makeStorage = () =>
    new StorageService(
      new SupabaseStorageProvider({
        get: (k: keyof EnvConfig) =>
          ({
            SUPABASE_STORAGE_BUCKET: 'reamora-storage',
            STORAGE_SIGNED_URL_TTL_SECONDS: 900,
          })[k],
      } as unknown as ConfigService<EnvConfig, true>),
    );

  it('rejects book creation when originalFileKey belongs to another user', async () => {
    const prisma = {
      ensureConfigured: vi.fn(),
      book: { create: vi.fn() },
    } as unknown as PrismaService;

    const service = new BooksService(prisma, makeStorage());
    await expect(
      service.createBook(userId, {
        title: 'Test Book',
        language: 'en-IN',
        originalFileKey: 'private/users/other-user/books/b/test.pdf',
        fileName: 'test.pdf',
        fileSize: 1024,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('throws BOOK_NOT_FOUND when book does not belong to user', async () => {
    const prisma = {
      ensureConfigured: vi.fn(),
      book: { findFirst: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    const service = new BooksService(prisma, makeStorage());
    await expect(service.getBook(userId, bookId)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('soft-deletes book, cancels jobs, and cleans up user storage objects', async () => {
    const now = new Date('2026-12-25T18:00:00.000Z');
    const pdfKey = `private/users/${userId}/books/${bookId}/dune.pdf`;
    const audioKey = `private/users/${userId}/audio/${bookId}/${audioId}.mp3`;

    const prisma = {
      ensureConfigured: vi.fn(),
      book: {
        findFirst: vi.fn().mockResolvedValue({
          id: bookId,
          userId,
          title: 'Dune',
          author: 'Frank Herbert',
          description: null,
          isbn: null,
          publisher: null,
          language: 'en-IN',
          coverUrl: null,
          originalFileKey: pdfKey,
          fileName: 'dune.pdf',
          fileSize: BigInt(12345),
          totalPages: 20,
          processingStatus: 'READY',
          processingError: null,
          isDeleted: false,
          createdAt: now,
          updatedAt: now,
        }),
        update: vi.fn().mockResolvedValue({ id: bookId, isDeleted: true }),
      },
      audioSegment: {
        findMany: vi.fn().mockResolvedValue([{ audioStorageKey: audioKey }]),
      },
      processingJob: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: vi.fn().mockResolvedValue([]),
    } as unknown as PrismaService;

    const storage = makeStorage();
    const deleteSpy = vi.spyOn(storage, 'deleteOwnedObjects').mockResolvedValue(undefined);
    const service = new BooksService(prisma, storage);

    const result = await service.deleteBook(userId, bookId);
    expect(result).toEqual({ id: bookId, deleted: true });
    expect(deleteSpy).toHaveBeenCalledWith(userId, [pdfKey, audioKey]);
  });

  it('streams owned PDF and audio segments through StorageService', async () => {
    const now = new Date('2026-12-25T18:00:00.000Z');
    const pdfKey = `private/users/${userId}/books/${bookId}/dune.pdf`;
    const audioKey = `private/users/${userId}/audio/${bookId}/${audioId}.mp3`;

    const prisma = {
      ensureConfigured: vi.fn(),
      book: {
        findFirst: vi.fn().mockResolvedValue({
          id: bookId,
          userId,
          title: 'Dune',
          author: null,
          description: null,
          isbn: null,
          publisher: null,
          language: 'en-IN',
          coverUrl: null,
          originalFileKey: pdfKey,
          fileName: 'dune.pdf',
          fileSize: BigInt(10),
          totalPages: 1,
          processingStatus: 'READY',
          processingError: null,
          isDeleted: false,
          createdAt: now,
          updatedAt: now,
        }),
      },
      audioSegment: {
        findFirst: vi.fn().mockResolvedValue({
          id: audioId,
          audioStorageKey: audioKey,
        }),
      },
    } as unknown as PrismaService;

    const storage = makeStorage();
    const streamSpy = vi.spyOn(storage, 'streamOwnedObject').mockImplementation(async () => ({
      stream: new ReadableStream(),
      contentType: 'audio/mpeg',
      contentLength: 100,
    }));
    const service = new BooksService(prisma, storage);

    const pdfStream = await service.streamBookPdf(userId, bookId);
    expect(pdfStream).toBeDefined();
    expect(streamSpy).toHaveBeenCalledWith(userId, pdfKey);

    const audioStream = await service.streamAudioSegment(userId, bookId, audioId);
    expect(audioStream).toBeDefined();
    expect(streamSpy).toHaveBeenCalledWith(userId, audioKey);
  });

  it('returns computed totalChapters and estimatedDurationSeconds from listBooks instead of hardcoded fallbacks', async () => {
    const now = new Date('2026-12-26T10:00:00.000Z');
    const prisma = {
      ensureConfigured: vi.fn(),
      book: {
        findMany: vi.fn(),
        count: vi.fn(),
      },
      $transaction: vi.fn().mockResolvedValue([
        [
          {
            id: bookId,
            userId,
            title: 'Frankenstein',
            author: 'Mary Shelley',
            description: null,
            isbn: null,
            publisher: null,
            language: 'en-IN',
            coverUrl: null,
            originalFileKey: `private/users/${userId}/books/${bookId}/frankenstein.epub`,
            fileName: 'frankenstein.epub',
            fileSize: BigInt(430000),
            totalPages: 24,
            processingStatus: 'READY',
            processingError: null,
            accessTier: 'FREE',
            isDeleted: false,
            createdAt: now,
            updatedAt: now,
            _count: { chapters: 14, textSegments: 80 },
          },
        ],
        1,
      ]),
    } as unknown as PrismaService;

    const service = new BooksService(prisma, makeStorage());
    const result = await service.listBooks(userId, { page: 1, limit: 20, sort: 'recent' });

    expect(result.books).toHaveLength(1);
    expect(result.books[0].totalChapters).toBe(14);
    expect(result.books[0].estimatedDurationSeconds).toBe(80 * 18);
  });
});
