import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { BooksService, type UploadedBookFile } from '../books/books.service.js';
import { DocumentAiService } from '../doc-ai/doc-ai.module.js';
import type { Book, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import type {
  AdminCatalogueOverview,
  AdminListCatalogueQuery,
  AdminUpdateCatalogueBookInput,
  AdminUploadCatalogueBookInput,
  CatalogueBookItem,
  PublicCatalogueQuery,
} from './catalogue.schemas.js';

const MAX_COVER_BYTES = 5 * 1024 * 1024;

function resolveFormat(fileName: string): 'EPUB' | 'PDF' | 'TXT' {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.epub')) return 'EPUB';
  if (lower.endsWith('.txt')) return 'TXT';
  return 'PDF';
}

@Injectable()
export class CatalogueService {
  private readonly logger = new Logger(CatalogueService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly booksService: BooksService,
    private readonly docAiService: DocumentAiService,
    private readonly storage: StorageService,
  ) {}

  async getAdminOverview(): Promise<AdminCatalogueOverview> {
    this.prisma.ensureConfigured();

    const baseWhere: Prisma.BookWhereInput = {
      source: 'CATALOGUE',
      isDeleted: false,
    };

    const [
      totalCatalogueBooks,
      publishedBooks,
      draftBooks,
      unpublishedBooks,
      processingBooks,
      failedBooks,
    ] = await Promise.all([
      this.prisma.book.count({ where: baseWhere }),
      this.prisma.book.count({ where: { ...baseWhere, catalogueStatus: 'PUBLISHED' } }),
      this.prisma.book.count({ where: { ...baseWhere, catalogueStatus: 'DRAFT' } }),
      this.prisma.book.count({ where: { ...baseWhere, catalogueStatus: 'UNPUBLISHED' } }),
      this.prisma.book.count({
        where: {
          ...baseWhere,
          processingStatus: {
            in: [
              'VALIDATING',
              'PROCESSING',
              'EXTRACTING',
              'ORGANISING',
              'GENERATING_EMBEDDINGS',
            ],
          },
        },
      }),
      this.prisma.book.count({ where: { ...baseWhere, processingStatus: 'FAILED' } }),
    ]);

    return {
      totalCatalogueBooks,
      publishedBooks,
      draftBooks,
      unpublishedBooks,
      processingBooks,
      failedBooks,
    };
  }

  async listAdminBooks(query: AdminListCatalogueQuery): Promise<{
    books: CatalogueBookItem[];
    total: number;
  }> {
    this.prisma.ensureConfigured();

    const where: Prisma.BookWhereInput = {
      source: 'CATALOGUE',
      isDeleted: false,
      ...(query.catalogueStatus ? { catalogueStatus: query.catalogueStatus } : {}),
      ...(query.genre ? { genre: { equals: query.genre, mode: 'insensitive' } } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { author: { contains: query.search, mode: 'insensitive' } },
              { genre: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.book.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        include: {
          _count: {
            select: {
              textSegments: true,
              chapters: true,
              libraryEntries: true,
              readingProgress: true,
            },
          },
        },
      }),
      this.prisma.book.count({ where }),
    ]);

    const books = await Promise.all(rows.map((row) => this.toCatalogueItem(row, false)));
    return { books, total };
  }

  async uploadAdminBook(
    adminUserId: string,
    file: UploadedBookFile | undefined,
    input: AdminUploadCatalogueBookInput,
  ): Promise<{ book: CatalogueBookItem; docAiJobId: string | null }> {
    const uploaded = await this.booksService.uploadBookFile(adminUserId, file, {
      title: input.title,
      author: input.author,
      language: input.language,
    });

    await this.prisma.book.update({
      where: { id: uploaded.id },
      data: {
        source: 'CATALOGUE',
        catalogueStatus: 'DRAFT',
        genre: input.genre || 'Classic Literature',
        tags: input.tags ?? [],
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.sourceName !== undefined ? { sourceName: input.sourceName } : {}),
        ...(input.sourceUrl !== undefined ? { sourceUrl: input.sourceUrl } : {}),
        ...(input.licenseInfo !== undefined ? { licenseInfo: input.licenseInfo } : {}),
        accessTier: input.accessTier,
        isFeatured: Boolean(input.isFeatured),
      },
    });

    let docAiJobId: string | null = null;
    const format = resolveFormat(uploaded.fileName);

    if (format === 'EPUB' || format === 'TXT') {
      await this.docAiService.processTextOrEpubBook(adminUserId, uploaded.id, true);
    } else if (format === 'PDF' && input.submitPdfToDocAi) {
      const submitted = await this.docAiService.submitBookForParsing(
        adminUserId,
        uploaded.id,
        input.language,
        { contentType: 'printed', digitalText: true },
      );
      docAiJobId = submitted.jobId;
    }

    if (input.publishImmediately) {
      const current = await this.prisma.book.findUnique({
        where: { id: uploaded.id },
        select: { processingStatus: true },
      });
      if (current?.processingStatus === 'READY') {
        await this.publishBook(adminUserId, uploaded.id);
      }
    }

    const finalRow = await this.findAdminCatalogueBookOrThrow(uploaded.id);
    return {
      book: await this.toCatalogueItem(finalRow, false),
      docAiJobId,
    };
  }

  async updateAdminBook(
    bookId: string,
    input: AdminUpdateCatalogueBookInput,
  ): Promise<CatalogueBookItem> {
    const existing = await this.findAdminCatalogueBookOrThrow(bookId);

    await this.prisma.book.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.author !== undefined ? { author: input.author } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.language !== undefined ? { language: input.language } : {}),
        ...(input.genre !== undefined ? { genre: input.genre } : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
        ...(input.sourceName !== undefined ? { sourceName: input.sourceName } : {}),
        ...(input.sourceUrl !== undefined ? { sourceUrl: input.sourceUrl } : {}),
        ...(input.licenseInfo !== undefined ? { licenseInfo: input.licenseInfo } : {}),
        ...(input.accessTier !== undefined ? { accessTier: input.accessTier } : {}),
        ...(input.isFeatured !== undefined ? { isFeatured: input.isFeatured } : {}),
      },
    });

    const refreshed = await this.findAdminCatalogueBookOrThrow(existing.id);
    return this.toCatalogueItem(refreshed, false);
  }

  async replaceAdminCover(
    adminUserId: string,
    bookId: string,
    file: UploadedBookFile | undefined,
  ): Promise<CatalogueBookItem> {
    const existing = await this.findAdminCatalogueBookOrThrow(bookId);

    if (!file || file.buffer.length === 0) {
      throw new BadRequestException({
        code: 'MISSING_COVER_FILE',
        message: 'A cover image file (PNG, JPEG, WebP, or SVG) is required.',
      });
    }
    if (file.size > MAX_COVER_BYTES) {
      throw new BadRequestException({
        code: 'COVER_TOO_LARGE',
        message: 'Cover image exceeds the 5 MiB size limit.',
      });
    }

    const mime = (file.mimetype || '').toLowerCase();
    const ext = mime.includes('png')
      ? 'png'
      : mime.includes('webp')
        ? 'webp'
        : mime.includes('svg')
          ? 'svg'
          : 'jpg';
    const contentType =
      ext === 'png'
        ? 'image/png'
        : ext === 'webp'
          ? 'image/webp'
          : ext === 'svg'
            ? 'image/svg+xml'
            : 'image/jpeg';

    const uploaded = await this.storage.uploadCoverImage({
      userId: existing.userId || adminUserId,
      bookId: existing.id,
      body: file.buffer,
      contentType,
      extension: ext,
      upsert: true,
    });

    await this.prisma.book.update({
      where: { id: existing.id },
      data: { coverUrl: uploaded.storageKey },
    });

    const refreshed = await this.findAdminCatalogueBookOrThrow(existing.id);
    return this.toCatalogueItem(refreshed, false);
  }

  async publishBook(adminUserId: string, bookId: string): Promise<CatalogueBookItem> {
    const existing = await this.findAdminCatalogueBookOrThrow(bookId);

    if (existing.processingStatus !== 'READY' || existing._count.textSegments <= 0) {
      throw new BadRequestException({
        code: 'BOOK_NOT_READY_TO_PUBLISH',
        message:
          'Cannot publish a catalogue book until ingestion finishes with READY status and readable segments.',
      });
    }

    await this.prisma.book.update({
      where: { id: existing.id },
      data: {
        catalogueStatus: 'PUBLISHED',
        publishedAt: existing.publishedAt ?? new Date(),
        publishedById: adminUserId,
      },
    });

    const refreshed = await this.findAdminCatalogueBookOrThrow(existing.id);
    return this.toCatalogueItem(refreshed, false);
  }

  async unpublishBook(bookId: string): Promise<CatalogueBookItem> {
    const existing = await this.findAdminCatalogueBookOrThrow(bookId);

    await this.prisma.book.update({
      where: { id: existing.id },
      data: {
        catalogueStatus: 'UNPUBLISHED',
      },
    });

    const refreshed = await this.findAdminCatalogueBookOrThrow(existing.id);
    return this.toCatalogueItem(refreshed, false);
  }

  async deleteAdminBook(bookId: string): Promise<{ id: string; deleted: true }> {
    const existing = await this.findAdminCatalogueBookOrThrow(bookId);

    await this.prisma.book.update({
      where: { id: existing.id },
      data: {
        isDeleted: true,
        catalogueStatus: 'UNPUBLISHED',
      },
    });

    return { id: existing.id, deleted: true };
  }

  async listPublicCatalogue(
    userId: string,
    query: PublicCatalogueQuery,
  ): Promise<{
    featured: CatalogueBookItem[];
    recent: CatalogueBookItem[];
    popular: CatalogueBookItem[];
    books: CatalogueBookItem[];
    genres: string[];
    total: number;
  }> {
    this.prisma.ensureConfigured();

    const baseWhere: Prisma.BookWhereInput = {
      source: 'CATALOGUE',
      catalogueStatus: 'PUBLISHED',
      processingStatus: 'READY',
      isDeleted: false,
    };

    const filteredWhere: Prisma.BookWhereInput = {
      ...baseWhere,
      ...(query.featured ? { isFeatured: true } : {}),
      ...(query.genre && query.genre.toLowerCase() !== 'all'
        ? { genre: { equals: query.genre, mode: 'insensitive' } }
        : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { author: { contains: query.search, mode: 'insensitive' } },
              { genre: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, libraryRows] = await Promise.all([
      this.prisma.book.findMany({
        where: filteredWhere,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        take: query.limit,
        skip: (query.page - 1) * query.limit,
        include: {
          _count: {
            select: {
              textSegments: true,
              chapters: true,
              libraryEntries: true,
              readingProgress: true,
            },
          },
        },
      }),
      this.prisma.userLibraryBook.findMany({
        where: { userId },
        select: { bookId: true },
      }),
    ]);

    const librarySet = new Set(libraryRows.map((item) => item.bookId));
    const items = await Promise.all(
      rows.map((row) => this.toCatalogueItem(row, librarySet.has(row.id))),
    );

    const genres = Array.from(
      new Set(items.map((item) => item.genre).filter((g): g is string => Boolean(g))),
    ).sort();

    const featured = items.filter((item) => item.isFeatured).slice(0, 6);
    const recent = [...items].slice(0, 8);
    const popular = [...items]
      .filter((item) => item.readerCount > 0)
      .sort((a, b) => b.readerCount - a.readerCount)
      .slice(0, 8);

    return {
      featured,
      recent,
      popular,
      books: items,
      genres,
      total: items.length,
    };
  }

  async getPublicBook(userId: string, bookId: string): Promise<CatalogueBookItem> {
    this.prisma.ensureConfigured();

    const row = await this.prisma.book.findFirst({
      where: {
        id: bookId,
        source: 'CATALOGUE',
        catalogueStatus: 'PUBLISHED',
        processingStatus: 'READY',
        isDeleted: false,
      },
      include: {
        _count: {
          select: {
            textSegments: true,
            chapters: true,
            libraryEntries: true,
            readingProgress: true,
          },
        },
      },
    });

    if (!row) {
      throw new NotFoundException({
        code: 'CATALOGUE_BOOK_NOT_FOUND',
        message: 'Catalogue book not found.',
      });
    }

    const libEntry = await this.prisma.userLibraryBook.findUnique({
      where: { userId_bookId: { userId, bookId: row.id } },
      select: { id: true },
    });

    return this.toCatalogueItem(row, Boolean(libEntry));
  }

  async addToLibrary(
    userId: string,
    bookId: string,
  ): Promise<{ bookId: string; inMyLibrary: true }> {
    await this.getPublicBook(userId, bookId);

    await this.prisma.userLibraryBook.upsert({
      where: { userId_bookId: { userId, bookId } },
      create: { userId, bookId },
      update: {},
    });

    return { bookId, inMyLibrary: true };
  }

  async removeFromLibrary(
    userId: string,
    bookId: string,
  ): Promise<{ bookId: string; inMyLibrary: false }> {
    this.prisma.ensureConfigured();

    await this.prisma.userLibraryBook.deleteMany({
      where: { userId, bookId },
    });

    return { bookId, inMyLibrary: false };
  }

  private async findAdminCatalogueBookOrThrow(bookId: string) {
    this.prisma.ensureConfigured();

    const row = await this.prisma.book.findFirst({
      where: {
        id: bookId,
        source: 'CATALOGUE',
        isDeleted: false,
      },
      include: {
        _count: {
          select: {
            textSegments: true,
            chapters: true,
            libraryEntries: true,
            readingProgress: true,
          },
        },
      },
    });

    if (!row) {
      throw new NotFoundException({
        code: 'CATALOGUE_BOOK_NOT_FOUND',
        message: 'Catalogue book not found.',
      });
    }

    return row;
  }

  private async toCatalogueItem(
    row: Book & {
      _count: {
        textSegments: number;
        chapters: number;
        libraryEntries: number;
        readingProgress: number;
      };
    },
    inMyLibrary: boolean,
  ): Promise<CatalogueBookItem> {
    let resolvedCoverUrl: string | null = row.coverUrl;
    if (
      row.coverUrl &&
      !row.coverUrl.startsWith('http://') &&
      !row.coverUrl.startsWith('https://') &&
      !row.coverUrl.startsWith('data:') &&
      !row.coverUrl.startsWith('/')
    ) {
      try {
        const signed = await this.storage.createSignedDownloadUrl({
          key: row.coverUrl,
        });
        resolvedCoverUrl = signed.downloadUrl;
      } catch (err) {
        this.logger.warn(
          `Could not sign cover URL for ${row.id}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    return {
      id: row.id,
      title: row.title,
      author: row.author,
      description: row.description,
      language: row.language,
      coverUrl: resolvedCoverUrl,
      fileName: row.fileName,
      format: resolveFormat(row.fileName),
      fileSize: Number(row.fileSize),
      totalPages: row.totalPages,
      processingStatus: row.processingStatus,
      processingError: row.processingError,
      source: row.source,
      catalogueStatus: row.catalogueStatus,
      genre: row.genre,
      tags: row.tags ?? [],
      sourceName: row.sourceName,
      sourceUrl: row.sourceUrl,
      licenseInfo: row.licenseInfo,
      isFeatured: row.isFeatured,
      publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
      accessTier: row.accessTier,
      segmentCount: row._count.textSegments,
      chapterCount: row._count.chapters,
      readerCount: row._count.libraryEntries + row._count.readingProgress,
      inMyLibrary,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
