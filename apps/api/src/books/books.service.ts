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
import {
  generateFallbackCoverSvg,
  inspectBookFile,
} from '../doc-ai/book-text-extractor.util.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { buildReadableBookWhere } from './book-access.util.js';
import {
  type SignedDownloadResult,
  type SignedUploadResult,
  StorageService,
} from '../storage/storage.service.js';
import type {
  BookResponse,
  CreateBookInput,
  DirectUploadBookBody,
  InspectBookMetadataResponse,
  ListBooksQuery,
  ListBooksResponse,
  RequestBookUploadUrlInput,
  UpdateBookMetadataInput,
} from './books.schemas.js';
import { MAX_BOOK_PDF_BYTES } from './books.schemas.js';

export interface UploadedBookFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

function resolveBookFormat(fileName: string): 'PDF' | 'EPUB' | 'TXT' {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.epub')) return 'EPUB';
  if (lower.endsWith('.txt')) return 'TXT';
  return 'PDF';
}

type BookWithCounts = Book & {
  _count?: {
    chapters?: number;
    textSegments?: number;
  };
};

function estimateBookDurationSeconds(row: BookWithCounts): number | undefined {
  const segmentCount = row._count?.textSegments;
  if (typeof segmentCount === 'number' && segmentCount > 0) {
    return segmentCount * 18;
  }
  if (row.totalPages && row.totalPages > 0) {
    return row.totalPages * 90;
  }
  return typeof segmentCount === 'number' ? 0 : undefined;
}

function toBookResponse(row: BookWithCounts, resolvedCoverUrl?: string | null): BookResponse {
  const totalChapters =
    typeof row._count?.chapters === 'number' ? row._count.chapters : undefined;
  const estimatedDurationSeconds = estimateBookDurationSeconds(row);

  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    author: row.author,
    description: row.description,
    isbn: row.isbn,
    publisher: row.publisher,
    language: row.language,
    coverUrl: resolvedCoverUrl !== undefined ? resolvedCoverUrl : row.coverUrl,
    originalFileKey: row.originalFileKey,
    fileName: row.fileName,
    format: resolveBookFormat(row.fileName),
    fileSize: Number(row.fileSize),
    totalPages: row.totalPages,
    ...(totalChapters !== undefined ? { totalChapters } : {}),
    ...(estimatedDurationSeconds !== undefined ? { estimatedDurationSeconds } : {}),
    processingStatus: row.processingStatus,
    processingError: row.processingError,
    accessTier: row.accessTier ?? 'FREE',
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

  private validateAndResolveUploadFormat(file: UploadedBookFile | undefined): {
    file: UploadedBookFile;
    contentType: 'application/pdf' | 'application/epub+zip' | 'text/plain';
    format: 'PDF' | 'EPUB' | 'TXT';
  } {
    if (!file) {
      throw new BadRequestException({
        code: 'MISSING_FILE',
        message: 'A PDF, EPUB, or TXT file must be uploaded.',
      });
    }

    if (file.size <= 0 || file.buffer.length <= 0) {
      throw new BadRequestException({
        code: 'EMPTY_FILE',
        message: 'The uploaded file is empty.',
      });
    }

    if (file.size > MAX_BOOK_PDF_BYTES) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: 'Uploaded file exceeds the 100 MiB upload limit.',
      });
    }

    const lowerName = file.originalname.toLowerCase();
    const baseMime = (file.mimetype || '').split(';')[0].trim().toLowerCase();

    if (lowerName.endsWith('.pdf')) {
      const allowedPdfMimes = new Set([
        '',
        'application/pdf',
        'application/x-pdf',
        'application/octet-stream',
      ]);
      if (!allowedPdfMimes.has(baseMime)) {
        throw new BadRequestException({
          code: 'UNSUPPORTED_FILE_TYPE',
          message: `File "${file.originalname}" was rejected because its MIME type (${file.mimetype}) is not a valid PDF.`,
        });
      }
      if (file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        throw new BadRequestException({
          code: 'INVALID_PDF',
          message: 'Uploaded file does not have a valid PDF signature.',
        });
      }
      return { file, contentType: 'application/pdf', format: 'PDF' };
    }

    if (lowerName.endsWith('.epub')) {
      const allowedEpubMimes = new Set([
        '',
        'application/epub+zip',
        'application/zip',
        'application/x-zip-compressed',
        'application/octet-stream',
      ]);
      if (!allowedEpubMimes.has(baseMime)) {
        throw new BadRequestException({
          code: 'UNSUPPORTED_FILE_TYPE',
          message: `File "${file.originalname}" was rejected because its MIME type (${file.mimetype}) is not a valid EPUB.`,
        });
      }
      if (file.buffer.length < 4 || file.buffer[0] !== 0x50 || file.buffer[1] !== 0x4b) {
        throw new BadRequestException({
          code: 'INVALID_EPUB',
          message: 'Uploaded EPUB file does not have a valid ZIP/EPUB signature.',
        });
      }
      return { file, contentType: 'application/epub+zip', format: 'EPUB' };
    }

    if (lowerName.endsWith('.txt')) {
      const allowedTxtMimes = new Set([
        '',
        'text/plain',
        'application/octet-stream',
      ]);
      if (!allowedTxtMimes.has(baseMime)) {
        throw new BadRequestException({
          code: 'UNSUPPORTED_FILE_TYPE',
          message: `File "${file.originalname}" was rejected because its MIME type (${file.mimetype}) is not a valid TXT file.`,
        });
      }
      return { file, contentType: 'text/plain', format: 'TXT' };
    }

    throw new BadRequestException({
      code: 'UNSUPPORTED_FILE_TYPE',
      message: 'Only PDF (.pdf), EPUB (.epub), and TXT (.txt) files are supported.',
    });
  }

  inspectBookUpload(file: UploadedBookFile | undefined): InspectBookMetadataResponse {
    const validated = this.validateAndResolveUploadFormat(file);
    const inspected = inspectBookFile(validated.file.buffer, validated.file.originalname);

    const previewTitle =
      inspected.title ||
      validated.file.originalname.replace(/\.(pdf|epub|txt)$/i, '').replace(/[-_]+/g, ' ').trim() ||
      'Untitled Book';

    const cover =
      inspected.cover ??
      generateFallbackCoverSvg({
        title: previewTitle,
        author: inspected.author,
        format: inspected.format,
      });

    const coverDataUrl = `data:${cover.mimeType};base64,${cover.buffer.toString('base64')}`;

    return {
      format: inspected.format,
      title: inspected.title,
      author: inspected.author,
      language: inspected.language,
      publisher: inspected.publisher,
      description: inspected.description,
      pageCount: inspected.pageCount,
      coverDataUrl,
      coverSource: cover.source,
      hasExtractableText: inspected.hasExtractableText,
    };
  }

  private async resolveBookResponse(row: Book): Promise<BookResponse> {
    let resolvedCoverUrl = row.coverUrl;
    if (row.coverUrl && row.coverUrl.startsWith('private/users/')) {
      try {
        const signed = await this.storage.createSignedDownloadUrl({ key: row.coverUrl });
        resolvedCoverUrl = signed.downloadUrl;
      } catch (err) {
        this.logger.warn(
          `Failed signing cover URL for book ${row.id}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
        resolvedCoverUrl = null;
      }
    }
    return toBookResponse(row, resolvedCoverUrl);
  }

  async uploadBookFile(
    userId: string,
    file: UploadedBookFile | undefined,
    body: DirectUploadBookBody,
  ): Promise<BookResponse> {
    this.prisma.ensureConfigured();

    const { file: validFile, contentType: resolvedContentType, format } =
      this.validateAndResolveUploadFormat(file);

    const inspected = inspectBookFile(validFile.buffer, validFile.originalname);

    const fallbackTitle = validFile.originalname
      .replace(/\.(pdf|epub|txt)$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();

    // Priority: 1. Embedded metadata, 2. User-entered metadata (overrides if provided), 3. Filename fallback
    const resolvedTitle =
      body.title?.trim() || inspected.title?.trim() || fallbackTitle || 'Untitled Book';
    const resolvedAuthor = body.author?.trim() || inspected.author?.trim() || null;
    const resolvedLanguage =
      (body.language && body.language !== 'en-IN' ? body.language : inspected.language) ||
      body.language ||
      'en-IN';

    // Deduplicate identical retries / duplicate uploads for the same user
    const existingDuplicate =
      typeof this.prisma.book?.findFirst === 'function'
        ? await this.prisma.book.findFirst({
            where: {
              userId,
              isDeleted: false,
              fileName: { equals: validFile.originalname, mode: 'insensitive' },
              fileSize: BigInt(validFile.size),
            },
            orderBy: { createdAt: 'desc' },
          })
        : null;

    if (existingDuplicate && existingDuplicate.processingStatus === 'READY') {
      return this.resolveBookResponse(existingDuplicate);
    }

    const bookId = existingDuplicate?.id ?? randomUUID();
    const uploaded = await this.storage.uploadBookPdf({
      userId,
      bookId,
      fileName: validFile.originalname,
      body: validFile.buffer,
      contentType: resolvedContentType,
      upsert: Boolean(existingDuplicate),
    });

    const cover =
      inspected.cover ??
      generateFallbackCoverSvg({
        title: resolvedTitle,
        author: resolvedAuthor,
        format,
      });

    let storedCoverKey: string | null = existingDuplicate?.coverUrl ?? null;
    try {
      const coverUpload = await this.storage.uploadCoverImage({
        userId,
        bookId,
        body: cover.buffer,
        contentType: cover.mimeType,
        extension: cover.extension,
        upsert: true,
      });
      storedCoverKey = coverUpload.storageKey;
    } catch (coverErr) {
      this.logger.warn(
        `Cover upload failed for book ${bookId}; continuing without cover: ${
          coverErr instanceof Error ? coverErr.message : String(coverErr)
        }`,
      );
    }

    try {
      const saved = existingDuplicate
        ? await this.prisma.book.update({
            where: { id: bookId },
            data: {
              title: resolvedTitle,
              author: resolvedAuthor,
              description: inspected.description ?? existingDuplicate.description,
              publisher: inspected.publisher ?? existingDuplicate.publisher,
              language: resolvedLanguage,
              coverUrl: storedCoverKey,
              originalFileKey: uploaded.storageKey,
              totalPages: inspected.pageCount ?? existingDuplicate.totalPages,
              processingStatus: 'UPLOADED',
              processingError: null,
            },
          })
        : await this.prisma.book.create({
            data: {
              id: bookId,
              userId,
              title: resolvedTitle,
              author: resolvedAuthor,
              description: inspected.description,
              publisher: inspected.publisher,
              language: resolvedLanguage,
              coverUrl: storedCoverKey,
              originalFileKey: uploaded.storageKey,
              fileName: validFile.originalname,
              fileSize: BigInt(validFile.size),
              totalPages: inspected.pageCount,
            },
          });

      return this.resolveBookResponse(saved);
    } catch (error) {
      if (!existingDuplicate) {
        await this.storage.deleteObject(uploaded.storageKey).catch((cleanupErr) => {
          this.logger.warn(
            `Failed to roll back uploaded file "${uploaded.storageKey}": ${
              cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr)
            }`,
          );
        });
      }
      throw error;
    }
  }

  async listBooks(userId: string, query: ListBooksQuery): Promise<ListBooksResponse> {
    this.prisma.ensureConfigured();

    const where: Prisma.BookWhereInput = {
      isDeleted: false,
      OR: [
        { userId, source: 'PERSONAL' },
        {
          userId,
          source: 'CATALOGUE',
          catalogueStatus: 'PUBLISHED',
        },
        {
          source: 'CATALOGUE',
          catalogueStatus: 'PUBLISHED',
          libraryEntries: { some: { userId } },
        },
      ],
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
        include: {
          _count: {
            select: {
              chapters: true,
              textSegments: true,
            },
          },
        },
      }),
      this.prisma.book.count({ where }),
    ]);

    const books = await Promise.all(rows.map((row) => this.resolveBookResponse(row)));

    return {
      books,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
      },
    };
  }

  async getBook(userId: string, bookId: string): Promise<BookResponse> {
    const book = await this.findReadableBook(userId, bookId);
    return this.resolveBookResponse(book);
  }

  async updateBookMetadata(
    userId: string,
    bookId: string,
    input: UpdateBookMetadataInput,
  ): Promise<BookResponse> {
    const existing = await this.findOwnedBook(userId, bookId);
    const nextTitle = input.title !== undefined ? input.title.trim() : existing.title;
    const nextAuthor =
      input.author !== undefined
        ? input.author?.trim() || null
        : existing.author;

    let nextCoverUrl = existing.coverUrl;
    if (
      existing.coverUrl &&
      existing.coverUrl.endsWith('.svg') &&
      (nextTitle !== existing.title || nextAuthor !== existing.author)
    ) {
      try {
        const regenerated = generateFallbackCoverSvg({
          title: nextTitle,
          author: nextAuthor,
          format: resolveBookFormat(existing.fileName),
        });
        const uploaded = await this.storage.uploadCoverImage({
          userId,
          bookId,
          body: regenerated.buffer,
          contentType: regenerated.mimeType,
          extension: regenerated.extension,
          upsert: true,
        });
        nextCoverUrl = uploaded.storageKey;
      } catch (err) {
        this.logger.warn(
          `Failed regenerating SVG cover for book ${bookId}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    const updated = await this.prisma.book.update({
      where: { id: bookId },
      data: {
        ...(input.title !== undefined ? { title: nextTitle } : {}),
        ...(input.author !== undefined ? { author: nextAuthor } : {}),
        ...(input.language !== undefined ? { language: input.language } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.publisher !== undefined ? { publisher: input.publisher } : {}),
        ...(nextCoverUrl !== existing.coverUrl ? { coverUrl: nextCoverUrl } : {}),
      },
    });

    return this.resolveBookResponse(updated);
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

    return this.resolveBookResponse(created);
  }

  async updateBookAccessTier(
    bookId: string,
    accessTier: 'FREE' | 'PREMIUM',
  ): Promise<BookResponse> {
    this.prisma.ensureConfigured();

    const existing = await this.prisma.book.findFirst({
      where: { id: bookId, isDeleted: false },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found.',
      });
    }

    const updated = await this.prisma.book.update({
      where: { id: bookId },
      data: { accessTier },
    });

    return this.resolveBookResponse(updated);
  }

  async getDownloadUrl(
    userId: string,
    bookId: string,
  ): Promise<SignedDownloadResult & { bookId: string }> {
    const book = await this.findReadableBook(userId, bookId);
    const signed = await this.storage.createSignedDownloadUrl({
      key: book.originalFileKey,
    });

    return {
      bookId: book.id,
      ...signed,
    };
  }

  async streamBookPdf(userId: string, bookId: string): Promise<StreamableFile> {
    const book = await this.findReadableBook(userId, bookId);
    const { stream, contentType, contentLength } = await this.storage.streamOwnedObject(
      book.userId,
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
    const book = await this.findReadableBook(userId, bookId);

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
      book.userId,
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

  private async findReadableBook(userId: string, bookId: string): Promise<Book> {
    this.prisma.ensureConfigured();

    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(userId, bookId),
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'The requested book was not found.',
      });
    }

    return book;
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
