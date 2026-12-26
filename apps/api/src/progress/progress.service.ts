import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { buildReadableBookWhere } from '../books/book-access.util.js';
import type { ReadingProgress } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  ReadingProgressResponse,
  SaveProgressInput,
} from './progress.schemas.js';

function toProgressResponse(row: ReadingProgress): ReadingProgressResponse {
  return {
    id: row.id,
    bookId: row.bookId,
    chapterId: row.chapterId,
    textSegmentId: row.textSegmentId,
    pageNumber: row.pageNumber,
    audioOffsetSeconds: Number(row.audioOffsetSeconds),
    progressPercentage: Number(row.progressPercentage),
    lastListenedAt: row.lastListenedAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class ProgressService {
  constructor(private readonly prisma: PrismaService) {}

  async listRecentProgress(userId: string): Promise<ReadingProgressResponse[]> {
    this.prisma.ensureConfigured();

    const rows = await this.prisma.readingProgress.findMany({
      where: {
        userId,
        book: { isDeleted: false },
      },
      orderBy: { lastListenedAt: 'desc' },
      take: 50,
    });

    return rows.map(toProgressResponse);
  }

  async getProgress(userId: string, bookId: string): Promise<ReadingProgressResponse> {
    await this.assertBookOwnership(userId, bookId);

    const progress = await this.prisma.readingProgress.findUnique({
      where: {
        userId_bookId: { userId, bookId },
      },
    });

    if (!progress) {
      return {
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
      };
    }

    return toProgressResponse(progress);
  }

  async saveProgress(
    userId: string,
    bookId: string,
    input: SaveProgressInput,
  ): Promise<ReadingProgressResponse> {
    await this.assertBookOwnership(userId, bookId);

    if (input.chapterId) {
      const chapter = await this.prisma.chapter.findFirst({
        where: { id: input.chapterId, bookId },
        select: { id: true },
      });
      if (!chapter) {
        throw new BadRequestException({
          code: 'INVALID_CHAPTER_REFERENCE',
          message: 'Referenced chapter does not belong to this book.',
        });
      }
    }

    if (input.textSegmentId) {
      const segment = await this.prisma.textSegment.findFirst({
        where: { id: input.textSegmentId, bookId },
        select: { id: true },
      });
      if (!segment) {
        throw new BadRequestException({
          code: 'INVALID_SEGMENT_REFERENCE',
          message: 'Referenced text segment does not belong to this book.',
        });
      }
    }

    const now = new Date();
    const completedAt = input.progressPercentage >= 100 ? now : null;

    const saved = await this.prisma.readingProgress.upsert({
      where: {
        userId_bookId: { userId, bookId },
      },
      create: {
        userId,
        bookId,
        chapterId: input.chapterId ?? null,
        textSegmentId: input.textSegmentId ?? null,
        pageNumber: input.pageNumber,
        audioOffsetSeconds: input.audioOffsetSeconds,
        progressPercentage: input.progressPercentage,
        lastListenedAt: now,
        completedAt,
      },
      update: {
        chapterId: input.chapterId ?? null,
        textSegmentId: input.textSegmentId ?? null,
        pageNumber: input.pageNumber,
        audioOffsetSeconds: input.audioOffsetSeconds,
        progressPercentage: input.progressPercentage,
        lastListenedAt: now,
        completedAt,
      },
    });

    return toProgressResponse(saved);
  }

  private async assertBookOwnership(userId: string, bookId: string): Promise<void> {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(userId, bookId),
      select: { id: true },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'The requested book was not found.',
      });
    }
  }
}
