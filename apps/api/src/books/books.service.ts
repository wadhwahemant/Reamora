import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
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
  DirectUploadBookBody,
  ListBooksQuery,
  ListBooksResponse,
  RequestBookUploadUrlInput,
} from './books.schemas.js';
import { MAX_BOOK_PDF_BYTES } from './books.schemas.js';

export interface UploadedBookFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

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

  async uploadBookFile(
    userId: string,
    file: UploadedBookFile | undefined,
    body: DirectUploadBookBody,
  ): Promise<BookResponse> {
    this.prisma.ensureConfigured();

    if (!file) {
      throw new BadRequestException({
        code: 'MISSING_FILE',
        message: 'A PDF file must be uploaded.',
      });
    }

    if (file.size <= 0 || file.buffer.length <= 0) {
      throw new BadRequestException({
        code: 'EMPTY_FILE',
        message: 'The uploaded PDF file is empty.',
      });
    }

    if (file.size > MAX_BOOK_PDF_BYTES) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: 'PDF file exceeds the 100 MiB upload limit.',
      });
    }

    const lowerName = file.originalname.toLowerCase();
    const lowerMime = file.mimetype.toLowerCase();
    if (!lowerName.endsWith('.pdf') || (lowerMime && lowerMime !== 'application/pdf')) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_FILE_TYPE',
        message: 'Only PDF files (.pdf) are supported.',
      });
    }

    if (file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new BadRequestException({
        code: 'INVALID_PDF',
        message: 'Uploaded file does not have a valid PDF signature.',
      });
    }

    const bookId = randomUUID();
    const uploaded = await this.storage.uploadBookPdf({
      userId,
      bookId,
      fileName: file.originalname,
      body: file.buffer,
      contentType: 'application/pdf',
    });

    const fallbackTitle = file.originalname.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').trim();

    try {
      const created = await this.prisma.book.create({
        data: {
          id: bookId,
          userId,
          title: body.title?.trim() || fallbackTitle || 'Untitled Book',
          author: body.author?.trim() || null,
          language: body.language,
          originalFileKey: uploaded.storageKey,
          fileName: file.originalname,
          fileSize: BigInt(file.size),
        },
      });

      return toBookResponse(created);
    } catch (error) {
      await this.storage.deleteObject(uploaded.storageKey).catch((cleanupErr) => {
        this.logger.warn(
          `Failed to roll back uploaded file "${uploaded.storageKey}": ${
            cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr)
          }`,
        );
      });
      throw error;
    }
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

  async streamBookPdf(userId: string, bookId: string): Promise<StreamableFile> {
    const book = await this.findOwnedBook(userId, bookId);
    const { stream, contentType, contentLength } = await this.storage.streamOwnedObject(
      userId,
      book.originalFileKey,
    );

    const safeFileName = book.fileName.replace(/["\r\n]/g, '');
    return new StreamableFile(Readable.fromWeb(stream as unknown as NodeReadableStream), {
      type: contentType ?? 'application/pdf',
      disposition: `inline; filename="${safeFileName || 'book.pdf'}"`,
      ...(contentLength !== null ? { length: contentLength } : {}),
    });
  }

  async streamAudioSegment(
    userId: string,
    bookId: string,
    audioSegmentId: string,
  ): Promise<StreamableFile> {
    await this.findOwnedBook(userId, bookId);

    const audioSegment = await this.prisma.audioSegment.findFirst({
      where: {
        id: audioSegmentId,
        bookId,
      },
      select: {
        id: true,
        audioStorageKey: true,
      },
    });

    if (!audioSegment?.audioStorageKey) {
      throw new NotFoundException({
        code: 'AUDIO_SEGMENT_NOT_FOUND',
        message: 'The requested audio segment was not found.',
      });
    }

    const { stream, contentType, contentLength } = await this.storage.streamOwnedObject(
      userId,
      audioSegment.audioStorageKey,
    );

    return new StreamableFile(Readable.fromWeb(stream as unknown as NodeReadableStream), {
      type: contentType ?? 'audio/mpeg',
      disposition: `inline; filename="${audioSegment.id}.mp3"`,
      ...(contentLength !== null ? { length: contentLength } : {}),
    });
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

    try {
      await this.storage.deleteOwnedObjects(userId, keysToDelete);
    } catch (err) {
      this.logger.warn(
        `Failed to delete storage objects for book ${book.id}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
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
