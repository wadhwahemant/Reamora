import { randomUUID } from 'node:crypto';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Book, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  type SignedDownloadResult,
  type SignedUploadResult,
  StorageService,
} from '../storage/storage.service.js';
import type {
  BookResponse,
  CreateBookInput,
  ListBooksQuery,
  ListBooksResponse,
  RequestBookUploadUrlInput,
} from './books.schemas.js';

function toBookResponse(row: Book): BookResponse {
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    author: row.author,
    description: row.description,
    isbn: row.isbn,
    publisher: row.publisher,
    language: row.language,
    coverUrl: row.coverUrl,
    originalFileKey: row.originalFileKey,
    fileName: row.fileName,
    fileSize: Number(row.fileSize),
    totalPages: row.totalPages,
    processingStatus: row.processingStatus,
    processingError: row.processingError,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class BooksService {
  private readonly logger = new Logger(BooksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async requestUploadUrl(
    userId: string,
    input: RequestBookUploadUrlInput,
  ): Promise<SignedUploadResult & { bookId: string }> {
    const bookId = randomUUID();
    const storageKey = this.storage.buildBookPdfKey(userId, bookId, input.fileName);
    const signed = await this.storage.createSignedUploadUrl({
      key: storageKey,
      contentType: input.contentType,
    });

    return {
      bookId,
      ...signed,
    };
  }

  async listBooks(userId: string, query: ListBooksQuery): Promise<ListBooksResponse> {
    this.prisma.ensureConfigured();

    const where: Prisma.BookWhereInput = {
      userId,
      isDeleted: false,
      ...(query.status ? { processingStatus: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { author: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const orderBy: Prisma.BookOrderByWithRelationInput =
      query.sort === 'title'
        ? { title: 'asc' }
        : query.sort === 'author'
          ? { author: 'asc' }
          : { createdAt: 'desc' };

    const skip = (query.page - 1) * query.limit;

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.book.findMany({
        where,
        orderBy,
        skip,
        take: query.limit,
      }),
      this.prisma.book.count({ where }),
    ]);

    return {
      books: rows.map(toBookResponse),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
      },
    };
  }

  async getBook(userId: string, bookId: string): Promise<BookResponse> {
    const book = await this.findOwnedBook(userId, bookId);
    return toBookResponse(book);
  }

  async createBook(userId: string, input: CreateBookInput): Promise<BookResponse> {
    this.prisma.ensureConfigured();
    this.storage.assertUserOwnsStorageKey(userId, input.originalFileKey);

    const created = await this.prisma.book.create({
      data: {
        ...(input.id ? { id: input.id } : {}),
        userId,
        title: input.title,
        author: input.author ?? null,
        description: input.description ?? null,
        isbn: input.isbn ?? null,
        publisher: input.publisher ?? null,
        language: input.language,
        coverUrl: input.coverUrl ?? null,
        originalFileKey: input.originalFileKey,
        fileName: input.fileName,
        fileSize: BigInt(input.fileSize),
        totalPages: input.totalPages ?? null,
      },
    });

    return toBookResponse(created);
  }

  async getDownloadUrl(
    userId: string,
    bookId: string,
  ): Promise<SignedDownloadResult & { bookId: string }> {
    const book = await this.findOwnedBook(userId, bookId);
    const signed = await this.storage.createSignedDownloadUrl({
      key: book.originalFileKey,
    });

    return {
      bookId: book.id,
      ...signed,
    };
  }

  async deleteBook(userId: string, bookId: string): Promise<{ id: string; deleted: true }> {
    const book = await this.findOwnedBook(userId, bookId);

    const audioSegments = await this.prisma.audioSegment.findMany({
      where: { bookId: book.id, audioStorageKey: { not: null } },
      select: { audioStorageKey: true },
    });

    await this.prisma.$transaction([
      this.prisma.processingJob.updateMany({
        where: {
          bookId: book.id,
          status: { in: ['PENDING', 'QUEUED', 'RUNNING'] },
        },
        data: { status: 'CANCELLED' },
      }),
      this.prisma.book.update({
        where: { id: book.id },
        data: { isDeleted: true },
      }),
    ]);

    const keysToDelete = [
      book.originalFileKey,
      ...audioSegments
        .map((seg) => seg.audioStorageKey)
        .filter((key): key is string => Boolean(key)),
    ];

    for (const key of keysToDelete) {
      try {
        await this.storage.deleteObject(key);
      } catch (err) {
        this.logger.warn(
          `Failed to delete R2 object "${key}" for book ${book.id}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    return { id: book.id, deleted: true };
  }

  private async findOwnedBook(userId: string, bookId: string): Promise<Book> {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: {
        id: bookId,
        userId,
        isDeleted: false,
      },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'The requested book was not found.',
      });
    }

    return book;
  }
}
