import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ProgressService } from './progress.service.js';

describe('ProgressService', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const bookId = '22222222-2222-4222-8222-222222222222';
  const chapterId = '33333333-3333-4333-8333-333333333333';

  it('returns default progress when no progress record exists yet', async () => {
    const prisma = {
      ensureConfigured: vi.fn(),
      book: { findFirst: vi.fn().mockResolvedValue({ id: bookId }) },
      readingProgress: { findUnique: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    const service = new ProgressService(prisma);
    const result = await service.getProgress(userId, bookId);

    expect(result).toEqual({
      id: null,
      bookId,
      chapterId: null,
      textSegmentId: null,
      pageNumber: 1,
      audioOffsetSeconds: 0,
      progressPercentage: 0,
      lastListenedAt: null,
      completedAt: null,
      updatedAt: null,
    });
  });

  it('rejects saving progress for a book the user does not own', async () => {
    const prisma = {
      ensureConfigured: vi.fn(),
      book: { findFirst: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    const service = new ProgressService(prisma);
    await expect(
      service.saveProgress(userId, bookId, {
        pageNumber: 2,
        audioOffsetSeconds: 10,
        progressPercentage: 25,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects chapterId that does not belong to the book', async () => {
    const prisma = {
      ensureConfigured: vi.fn(),
      book: { findFirst: vi.fn().mockResolvedValue({ id: bookId }) },
      chapter: { findFirst: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    const service = new ProgressService(prisma);
    await expect(
      service.saveProgress(userId, bookId, {
        chapterId,
        pageNumber: 2,
        audioOffsetSeconds: 10,
        progressPercentage: 25,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
