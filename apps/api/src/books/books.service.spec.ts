import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '../config/env.schema.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { BooksService } from './books.service.js';

describe('BooksService', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const bookId = '22222222-2222-4222-8222-222222222222';

  const makeStorage = () =>
    new StorageService({
      get: (k: keyof EnvConfig) =>
        ({
          R2_SIGNED_URL_TTL_SECONDS: 900,
        })[k],
    } as unknown as ConfigService<EnvConfig, true>);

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

  it('soft-deletes book, cancels jobs, and cleans up storage objects', async () => {
    const now = new Date('2026-12-25T18:00:00.000Z');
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
          originalFileKey: `private/users/${userId}/books/${bookId}/dune.pdf`,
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
        findMany: vi
          .fn()
          .mockResolvedValue([{ audioStorageKey: `private/users/${userId}/audio/seg1.mp3` }]),
      },
      processingJob: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: vi.fn().mockResolvedValue([]),
    } as unknown as PrismaService;

    const storage = makeStorage();
    const deleteSpy = vi.spyOn(storage, 'deleteObject').mockResolvedValue(undefined);
    const service = new BooksService(prisma, storage);

    const result = await service.deleteBook(userId, bookId);
    expect(result).toEqual({ id: bookId, deleted: true });
    expect(deleteSpy).toHaveBeenCalledTimes(2);
  });
});
