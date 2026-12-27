import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { buildReadableBookWhere } from '../books/book-access.util.js';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  AddCollectionBookInput,
  CollectionBookItemResponse,
  CollectionDetailResponse,
  CollectionResponse,
  CreateCollectionInput,
  ImportLocalCollectionsInput,
  ListCollectionsQuery,
  ListCollectionsResponse,
  ReorderCollectionBooksInput,
  UpdateCollectionInput,
} from './collections.schemas.js';

const DEFAULT_COLLECTION_COVER = '/images/welcome-artwork.jpg';

type CollectionWithRelations = Prisma.CollectionGetPayload<{
  include: {
    books: {
      orderBy: { position: 'asc' };
      include: {
        book: {
          select: {
            id: true;
            title: true;
            author: true;
            coverUrl: true;
            language: true;
            totalPages: true;
            accessTier: true;
            processingStatus: true;
            isDeleted: true;
          };
        };
      };
    };
    favouritedBy: {
      select: { userId: true };
    };
  };
}>;

function isAdminUser(user: AuthenticatedUser): boolean {
  return user.role === 'ADMIN';
}

function toCollectionResponse(
  row: CollectionWithRelations,
  viewerUserId: string,
): CollectionResponse {
  const activeBooks = row.books.filter((entry) => !entry.book.isDeleted);
  return {
    id: row.id,
    ownerId: row.ownerId,
    title: row.title,
    description: row.description,
    coverUrl: row.coverUrl ?? activeBooks[0]?.book.coverUrl ?? DEFAULT_COLLECTION_COVER,
    visibility: row.visibility,
    accessTier: row.accessTier,
    isAdminCurated: row.isAdminCurated,
    isFavourite: row.favouritedBy.some((fav) => fav.userId === viewerUserId),
    bookCount: activeBooks.length,
    bookIds: activeBooks.map((entry) => entry.bookId),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toCollectionDetailResponse(
  row: CollectionWithRelations,
  viewerUserId: string,
): CollectionDetailResponse {
  const base = toCollectionResponse(row, viewerUserId);
  const books: CollectionBookItemResponse[] = row.books
    .filter((entry) => !entry.book.isDeleted)
    .map((entry) => ({
      id: entry.id,
      bookId: entry.bookId,
      position: entry.position,
      title: entry.book.title,
      author: entry.book.author,
      coverUrl: entry.book.coverUrl,
      language: entry.book.language,
      totalPages: entry.book.totalPages,
      accessTier: entry.book.accessTier,
      processingStatus: entry.book.processingStatus,
      addedAt: entry.createdAt.toISOString(),
    }));

  return {
    ...base,
    books,
  };
}

@Injectable()
export class CollectionsService {
  constructor(private readonly prisma: PrismaService) {}

  private assertAdminForPrivilegedFields(
    user: AuthenticatedUser,
    input: { isAdminCurated?: boolean; accessTier?: 'FREE' | 'PREMIUM' },
  ): void {
    if (isAdminUser(user)) {
      return;
    }

    if (input.isAdminCurated === true) {
      throw new ForbiddenException({
        code: 'ADMIN_REQUIRED',
        message: 'Only administrators can create or mark admin-curated collections.',
      });
    }

    if (input.accessTier === 'PREMIUM') {
      throw new ForbiddenException({
        code: 'ADMIN_REQUIRED',
        message: 'Only administrators can assign PREMIUM access tier.',
      });
    }
  }

  private assertCanView(user: AuthenticatedUser, collection: { ownerId: string; visibility: 'PRIVATE' | 'PUBLIC'; deletedAt: Date | null }): void {
    if (collection.deletedAt !== null) {
      throw new NotFoundException({
        code: 'COLLECTION_NOT_FOUND',
        message: 'Collection not found.',
      });
    }

    if (collection.visibility === 'PRIVATE' && collection.ownerId !== user.id) {
      throw new NotFoundException({
        code: 'COLLECTION_NOT_FOUND',
        message: 'Collection not found.',
      });
    }
  }

  private assertCanMutate(
    user: AuthenticatedUser,
    collection: { ownerId: string; isAdminCurated: boolean; deletedAt: Date | null },
  ): void {
    if (collection.deletedAt !== null) {
      throw new NotFoundException({
        code: 'COLLECTION_NOT_FOUND',
        message: 'Collection not found.',
      });
    }

    if (collection.isAdminCurated) {
      if (!isAdminUser(user)) {
        throw new ForbiddenException({
          code: 'ADMIN_REQUIRED',
          message: 'Only administrators can modify admin-curated collections.',
        });
      }
      return;
    }

    if (collection.ownerId !== user.id) {
      throw new ForbiddenException({
        code: 'COLLECTION_FORBIDDEN',
        message: 'You do not have permission to modify this collection.',
      });
    }
  }

  private collectionInclude(userId: string) {
    return {
      books: {
        orderBy: { position: 'asc' as const },
        include: {
          book: {
            select: {
              id: true,
              title: true,
              author: true,
              coverUrl: true,
              language: true,
              totalPages: true,
              accessTier: true,
              processingStatus: true,
              isDeleted: true,
            },
          },
        },
      },
      favouritedBy: {
        where: { userId },
        select: { userId: true },
      },
    };
  }

  async listCollections(
    user: AuthenticatedUser,
    query: ListCollectionsQuery,
  ): Promise<ListCollectionsResponse> {
    this.prisma.ensureConfigured();

    const skip = (query.page - 1) * query.limit;
    const scopeFilter: Prisma.CollectionWhereInput =
      query.scope === 'mine'
        ? { ownerId: user.id }
        : query.scope === 'public'
          ? { visibility: 'PUBLIC' }
          : query.scope === 'curated'
            ? { isAdminCurated: true, OR: [{ visibility: 'PUBLIC' }, { ownerId: user.id }] }
            : query.scope === 'favourites'
              ? {
                  favouritedBy: { some: { userId: user.id } },
                  OR: [{ ownerId: user.id }, { visibility: 'PUBLIC' }],
                }
              : {
                  OR: [{ ownerId: user.id }, { visibility: 'PUBLIC' }],
                };

    const where: Prisma.CollectionWhereInput = {
      deletedAt: null,
      AND: [
        scopeFilter,
        ...(query.visibility
          ? [
              query.visibility === 'PRIVATE'
                ? { visibility: 'PRIVATE' as const, ownerId: user.id }
                : { visibility: 'PUBLIC' as const },
            ]
          : []),
        ...(query.accessTier ? [{ accessTier: query.accessTier }] : []),
        ...(query.search
          ? [
              {
                OR: [
                  { title: { contains: query.search, mode: 'insensitive' as const } },
                  { description: { contains: query.search, mode: 'insensitive' as const } },
                ],
              },
            ]
          : []),
      ],
    };

    const [rows, total] = await Promise.all([
      this.prisma.collection.findMany({
        where,
        orderBy: [{ isAdminCurated: 'desc' }, { updatedAt: 'desc' }],
        skip,
        take: query.limit,
        include: this.collectionInclude(user.id),
      }),
      this.prisma.collection.count({ where }),
    ]);

    return {
      collections: rows.map((row) => toCollectionResponse(row, user.id)),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
      },
    };
  }

  async getCollectionDetail(
    user: AuthenticatedUser,
    collectionId: string,
  ): Promise<CollectionDetailResponse> {
    this.prisma.ensureConfigured();

    const row = await this.prisma.collection.findFirst({
      where: { id: collectionId, deletedAt: null },
      include: this.collectionInclude(user.id),
    });

    if (!row) {
      throw new NotFoundException({
        code: 'COLLECTION_NOT_FOUND',
        message: 'Collection not found.',
      });
    }

    this.assertCanView(user, row);
    return toCollectionDetailResponse(row, user.id);
  }

  async createCollection(
    user: AuthenticatedUser,
    input: CreateCollectionInput,
  ): Promise<CollectionDetailResponse> {
    this.prisma.ensureConfigured();
    this.assertAdminForPrivilegedFields(user, input);

    const created = await this.prisma.collection.create({
      data: {
        ownerId: user.id,
        title: input.title,
        description: input.description ?? null,
        coverUrl: input.coverUrl ?? null,
        visibility: input.visibility,
        accessTier: isAdminUser(user) ? input.accessTier : 'FREE',
        isAdminCurated: isAdminUser(user) ? input.isAdminCurated : false,
      },
      include: this.collectionInclude(user.id),
    });

    return toCollectionDetailResponse(created, user.id);
  }

  async updateCollection(
    user: AuthenticatedUser,
    collectionId: string,
    input: UpdateCollectionInput,
  ): Promise<CollectionDetailResponse> {
    this.prisma.ensureConfigured();
    this.assertAdminForPrivilegedFields(user, input);

    const existing = await this.prisma.collection.findFirst({
      where: { id: collectionId, deletedAt: null },
      select: { id: true, ownerId: true, isAdminCurated: true, deletedAt: true },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'COLLECTION_NOT_FOUND',
        message: 'Collection not found.',
      });
    }

    this.assertCanMutate(user, existing);

    const updated = await this.prisma.collection.update({
      where: { id: collectionId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.coverUrl !== undefined ? { coverUrl: input.coverUrl } : {}),
        ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
        ...(isAdminUser(user) && input.accessTier !== undefined
          ? { accessTier: input.accessTier }
          : {}),
        ...(isAdminUser(user) && input.isAdminCurated !== undefined
          ? { isAdminCurated: input.isAdminCurated }
          : {}),
      },
      include: this.collectionInclude(user.id),
    });

    return toCollectionDetailResponse(updated, user.id);
  }

  async deleteCollection(
    user: AuthenticatedUser,
    collectionId: string,
  ): Promise<{ id: string; deleted: true }> {
    this.prisma.ensureConfigured();

    const existing = await this.prisma.collection.findFirst({
      where: { id: collectionId, deletedAt: null },
      select: { id: true, ownerId: true, isAdminCurated: true, deletedAt: true },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'COLLECTION_NOT_FOUND',
        message: 'Collection not found.',
      });
    }

    this.assertCanMutate(user, existing);

    await this.prisma.collection.update({
      where: { id: collectionId },
      data: { deletedAt: new Date() },
    });

    return { id: collectionId, deleted: true };
  }

  async addBookToCollection(
    user: AuthenticatedUser,
    collectionId: string,
    input: AddCollectionBookInput,
  ): Promise<CollectionDetailResponse> {
    this.prisma.ensureConfigured();

    const existing = await this.prisma.collection.findFirst({
      where: { id: collectionId, deletedAt: null },
      select: { id: true, ownerId: true, isAdminCurated: true, deletedAt: true },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'COLLECTION_NOT_FOUND',
        message: 'Collection not found.',
      });
    }

    this.assertCanMutate(user, existing);

    const book = await this.prisma.book.findFirst({
      where: buildReadableBookWhere(user.id, input.bookId, {
        isAdmin: isAdminUser(user) && existing.isAdminCurated,
      }),
      select: { id: true },
    });

    if (!book) {
      throw new NotFoundException({
        code: 'BOOK_NOT_FOUND',
        message: 'Book not found in your library.',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      const duplicate = await tx.collectionBook.findUnique({
        where: {
          collectionId_bookId: {
            collectionId,
            bookId: input.bookId,
          },
        },
        select: { id: true },
      });

      if (duplicate) {
        throw new ConflictException({
          code: 'COLLECTION_BOOK_EXISTS',
          message: 'This book is already in the collection.',
        });
      }

      const lastEntry = await tx.collectionBook.findFirst({
        where: { collectionId },
        orderBy: { position: 'desc' },
        select: { position: true },
      });

      await tx.collectionBook.create({
        data: {
          collectionId,
          bookId: input.bookId,
          position: (lastEntry?.position ?? -1) + 1,
        },
      });
    });

    return this.getCollectionDetail(user, collectionId);
  }

  async removeBookFromCollection(
    user: AuthenticatedUser,
    collectionId: string,
    bookId: string,
  ): Promise<CollectionDetailResponse> {
    this.prisma.ensureConfigured();

    const existing = await this.prisma.collection.findFirst({
      where: { id: collectionId, deletedAt: null },
      select: { id: true, ownerId: true, isAdminCurated: true, deletedAt: true },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'COLLECTION_NOT_FOUND',
        message: 'Collection not found.',
      });
    }

    this.assertCanMutate(user, existing);

    await this.prisma.$transaction(async (tx) => {
      const entry = await tx.collectionBook.findUnique({
        where: {
          collectionId_bookId: { collectionId, bookId },
        },
        select: { id: true },
      });

      if (!entry) {
        throw new NotFoundException({
          code: 'COLLECTION_BOOK_NOT_FOUND',
          message: 'Book is not in this collection.',
        });
      }

      await tx.collectionBook.delete({
        where: { id: entry.id },
      });

      const remaining = await tx.collectionBook.findMany({
        where: { collectionId },
        orderBy: { position: 'asc' },
        select: { id: true },
      });

      for (let i = 0; i < remaining.length; i += 1) {
        await tx.collectionBook.update({
          where: { id: remaining[i].id },
          data: { position: i },
        });
      }
    });

    return this.getCollectionDetail(user, collectionId);
  }

  async reorderBooks(
    user: AuthenticatedUser,
    collectionId: string,
    input: ReorderCollectionBooksInput,
  ): Promise<CollectionDetailResponse> {
    this.prisma.ensureConfigured();

    const existing = await this.prisma.collection.findFirst({
      where: { id: collectionId, deletedAt: null },
      select: { id: true, ownerId: true, isAdminCurated: true, deletedAt: true },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'COLLECTION_NOT_FOUND',
        message: 'Collection not found.',
      });
    }

    this.assertCanMutate(user, existing);

    const uniqueIds = new Set(input.bookIds);
    if (uniqueIds.size !== input.bookIds.length) {
      throw new BadRequestException({
        code: 'DUPLICATE_BOOK_IDS',
        message: 'Reorder list cannot contain duplicate book IDs.',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      const currentRows = await tx.collectionBook.findMany({
        where: { collectionId },
        select: { id: true, bookId: true },
      });

      const currentIds = new Set(currentRows.map((r) => r.bookId));
      if (
        currentRows.length !== input.bookIds.length ||
        input.bookIds.some((id) => !currentIds.has(id))
      ) {
        throw new BadRequestException({
          code: 'REORDER_MISMATCH',
          message: 'Reorder list must match the exact books in the collection.',
        });
      }

      const rowIdByBookId = new Map(currentRows.map((r) => [r.bookId, r.id]));
      for (let i = 0; i < input.bookIds.length; i += 1) {
        const entryId = rowIdByBookId.get(input.bookIds[i]);
        if (entryId) {
          await tx.collectionBook.update({
            where: { id: entryId },
            data: { position: i },
          });
        }
      }
    });

    return this.getCollectionDetail(user, collectionId);
  }

  async setFavourite(
    user: AuthenticatedUser,
    collectionId: string,
    favourite: boolean,
  ): Promise<{ id: string; isFavourite: boolean }> {
    this.prisma.ensureConfigured();

    const row = await this.prisma.collection.findFirst({
      where: { id: collectionId, deletedAt: null },
      select: { id: true, ownerId: true, visibility: true, deletedAt: true },
    });

    if (!row) {
      throw new NotFoundException({
        code: 'COLLECTION_NOT_FOUND',
        message: 'Collection not found.',
      });
    }

    this.assertCanView(user, row);

    if (favourite) {
      await this.prisma.collectionFavourite.upsert({
        where: {
          userId_collectionId: { userId: user.id, collectionId },
        },
        create: { userId: user.id, collectionId },
        update: {},
      });
    } else {
      await this.prisma.collectionFavourite.deleteMany({
        where: { userId: user.id, collectionId },
      });
    }

    return { id: collectionId, isFavourite: favourite };
  }

  async importLocalCollections(
    user: AuthenticatedUser,
    input: ImportLocalCollectionsInput,
  ): Promise<{
    importedCount: number;
    skippedCount: number;
    collections: CollectionResponse[];
  }> {
    this.prisma.ensureConfigured();

    if (input.collections.length === 0) {
      return { importedCount: 0, skippedCount: 0, collections: [] };
    }

    const existingMine = await this.prisma.collection.findMany({
      where: { ownerId: user.id, deletedAt: null },
      select: { title: true },
    });
    const existingTitles = new Set(existingMine.map((c) => c.title.trim().toLowerCase()));

    const candidateBookIds = Array.from(
      new Set(input.collections.flatMap((c) => c.bookIds ?? [])),
    );
    const ownedBooks =
      candidateBookIds.length > 0
        ? await this.prisma.book.findMany({
            where: { id: { in: candidateBookIds }, userId: user.id, isDeleted: false },
            select: { id: true },
          })
        : [];
    const validOwnedBookIds = new Set(ownedBooks.map((b) => b.id));

    let importedCount = 0;
    let skippedCount = 0;
    const imported: CollectionResponse[] = [];

    for (const item of input.collections) {
      const normalizedTitle = item.title.trim().toLowerCase();
      if (!normalizedTitle || existingTitles.has(normalizedTitle)) {
        skippedCount += 1;
        continue;
      }

      const uniqueValidBooks = Array.from(
        new Set((item.bookIds ?? []).filter((id) => validOwnedBookIds.has(id))),
      );

      const created = await this.prisma.$transaction(async (tx) => {
        const col = await tx.collection.create({
          data: {
            ownerId: user.id,
            title: item.title.trim(),
            description: item.description?.trim() || null,
            coverUrl: item.coverUrl?.trim() || null,
            visibility: 'PRIVATE',
            accessTier: 'FREE',
            isAdminCurated: false,
          },
        });

        for (let idx = 0; idx < uniqueValidBooks.length; idx += 1) {
          await tx.collectionBook.create({
            data: {
              collectionId: col.id,
              bookId: uniqueValidBooks[idx],
              position: idx,
            },
          });
        }

        if (item.isFavourite) {
          await tx.collectionFavourite.create({
            data: {
              userId: user.id,
              collectionId: col.id,
            },
          });
        }

        return tx.collection.findUniqueOrThrow({
          where: { id: col.id },
          include: this.collectionInclude(user.id),
        });
      });

      existingTitles.add(normalizedTitle);
      importedCount += 1;
      imported.push(toCollectionResponse(created, user.id));
    }

    return {
      importedCount,
      skippedCount,
      collections: imported,
    };
  }
}
