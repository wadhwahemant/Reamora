import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { CollectionsService } from './collections.service.js';

describe('CollectionsService', () => {
  const regularUser: AuthenticatedUser = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'reader@example.com',
    displayName: 'Reader',
    avatarUrl: null,
    role: 'USER',
  };

  const otherUser: AuthenticatedUser = {
    id: '99999999-9999-4999-8999-999999999999',
    email: 'other@example.com',
    displayName: 'Other',
    avatarUrl: null,
    role: 'USER',
  };

  const adminUser: AuthenticatedUser = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    email: 'admin@example.com',
    displayName: 'Admin',
    avatarUrl: null,
    role: 'ADMIN',
  };

  const collectionId = '22222222-2222-4222-8222-222222222222';
  const bookId1 = '33333333-3333-4333-8333-333333333331';
  const bookId2 = '33333333-3333-4333-8333-333333333332';

  function buildCollectionRow(overrides: Record<string, unknown> = {}) {
    return {
      id: collectionId,
      ownerId: regularUser.id,
      title: 'Evening Reads',
      description: 'Calm fiction',
      coverUrl: null,
      visibility: 'PRIVATE',
      accessTier: 'FREE',
      isAdminCurated: false,
      deletedAt: null,
      createdAt: new Date('2026-12-26T00:00:00Z'),
      updatedAt: new Date('2026-12-26T00:00:00Z'),
      books: [],
      favouritedBy: [],
      ...overrides,
    };
  }

  it('creates a user collection and blocks non-admins from creating admin-curated or premium collections', async () => {
    const createMock = vi.fn().mockResolvedValue(buildCollectionRow());
    const service = new CollectionsService({
      ensureConfigured: vi.fn(),
      collection: { create: createMock },
    } as never);

    const created = await service.createCollection(regularUser, {
      title: 'Evening Reads',
      description: 'Calm fiction',
      visibility: 'PRIVATE',
      accessTier: 'FREE',
      isAdminCurated: false,
    });

    expect(created.title).toBe('Evening Reads');
    expect(created.isAdminCurated).toBe(false);
    expect(created.accessTier).toBe('FREE');

    await expect(
      service.createCollection(regularUser, {
        title: 'Hack Curated',
        visibility: 'PUBLIC',
        accessTier: 'FREE',
        isAdminCurated: true,
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.createCollection(regularUser, {
        title: 'Hack Premium',
        visibility: 'PUBLIC',
        accessTier: 'PREMIUM',
        isAdminCurated: false,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows admins to create and update admin-curated PREMIUM collections', async () => {
    const curatedRow = buildCollectionRow({
      ownerId: adminUser.id,
      title: 'Editors Choice',
      visibility: 'PUBLIC',
      accessTier: 'PREMIUM',
      isAdminCurated: true,
    });

    const service = new CollectionsService({
      ensureConfigured: vi.fn(),
      collection: {
        create: vi.fn().mockResolvedValue(curatedRow),
        findFirst: vi.fn().mockResolvedValue(curatedRow),
        update: vi.fn().mockResolvedValue({ ...curatedRow, title: 'Updated Curated' }),
      },
    } as never);

    const created = await service.createCollection(adminUser, {
      title: 'Editors Choice',
      visibility: 'PUBLIC',
      accessTier: 'PREMIUM',
      isAdminCurated: true,
    });
    expect(created.isAdminCurated).toBe(true);
    expect(created.accessTier).toBe('PREMIUM');

    const updated = await service.updateCollection(adminUser, collectionId, {
      title: 'Updated Curated',
    });
    expect(updated.title).toBe('Updated Curated');

    await expect(
      service.updateCollection(regularUser, collectionId, { title: 'Hijack' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('hides PRIVATE collections from other users and enforces ownership on update/delete', async () => {
    const privateRow = buildCollectionRow({ ownerId: regularUser.id, visibility: 'PRIVATE' });
    const updateMock = vi.fn().mockResolvedValue(privateRow);

    const service = new CollectionsService({
      ensureConfigured: vi.fn(),
      collection: {
        findFirst: vi.fn().mockResolvedValue(privateRow),
        update: updateMock,
      },
    } as never);

    await expect(service.getCollectionDetail(otherUser, collectionId)).rejects.toThrow(
      NotFoundException,
    );

    await expect(
      service.updateCollection(otherUser, collectionId, { title: 'Steal' }),
    ).rejects.toThrow(ForbiddenException);

    await expect(service.deleteCollection(otherUser, collectionId)).rejects.toThrow(
      ForbiddenException,
    );

    const deleted = await service.deleteCollection(regularUser, collectionId);
    expect(deleted).toEqual({ id: collectionId, deleted: true });
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: collectionId },
        data: expect.objectContaining({ deletedAt: expect.any(Date) }),
      }),
    );
  });

  it('prevents duplicate books and supports adding, removing, and reordering books atomically', async () => {
    const ownedRow = buildCollectionRow();
    const txCollectionBook = {
      findUnique: vi.fn(),
      findFirst: vi.fn().mockResolvedValue({ position: 0 }),
      create: vi.fn().mockResolvedValue({ id: 'cb-2' }),
      delete: vi.fn().mockResolvedValue({}),
      findMany: vi.fn(),
      update: vi.fn().mockResolvedValue({}),
    };

    const mockPrisma = {
      ensureConfigured: vi.fn(),
      collection: {
        findFirst: vi.fn().mockResolvedValue(ownedRow),
      },
      book: {
        findFirst: vi.fn().mockResolvedValue({ id: bookId2 }),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({ collectionBook: txCollectionBook }),
      ),
    };

    const service = new CollectionsService(mockPrisma as never);

    // Duplicate book throws ConflictException
    txCollectionBook.findUnique.mockResolvedValueOnce({ id: 'existing-cb' });
    await expect(
      service.addBookToCollection(regularUser, collectionId, { bookId: bookId2 }),
    ).rejects.toThrow(ConflictException);

    // Adding a new book succeeds at position 1
    txCollectionBook.findUnique.mockResolvedValueOnce(null);
    await service.addBookToCollection(regularUser, collectionId, { bookId: bookId2 });
    expect(txCollectionBook.create).toHaveBeenCalledWith({
      data: { collectionId, bookId: bookId2, position: 1 },
    });

    // Reorder mismatch throws BadRequestException
    txCollectionBook.findMany.mockResolvedValueOnce([
      { id: 'cb-1', bookId: bookId1 },
      { id: 'cb-2', bookId: bookId2 },
    ]);
    await expect(
      service.reorderBooks(regularUser, collectionId, { bookIds: [bookId1] }),
    ).rejects.toThrow(BadRequestException);

    // Valid reorder updates positions
    txCollectionBook.findMany.mockResolvedValueOnce([
      { id: 'cb-1', bookId: bookId1 },
      { id: 'cb-2', bookId: bookId2 },
    ]);
    await service.reorderBooks(regularUser, collectionId, { bookIds: [bookId2, bookId1] });
    expect(txCollectionBook.update).toHaveBeenCalledWith({
      where: { id: 'cb-2' },
      data: { position: 0 },
    });
    expect(txCollectionBook.update).toHaveBeenCalledWith({
      where: { id: 'cb-1' },
      data: { position: 1 },
    });

    // Removing a book compacts remaining positions
    txCollectionBook.findUnique.mockResolvedValueOnce({ id: 'cb-1' });
    txCollectionBook.findMany.mockResolvedValueOnce([{ id: 'cb-2' }]);
    await service.removeBookFromCollection(regularUser, collectionId, bookId1);
    expect(txCollectionBook.delete).toHaveBeenCalledWith({ where: { id: 'cb-1' } });
    expect(txCollectionBook.update).toHaveBeenLastCalledWith({
      where: { id: 'cb-2' },
      data: { position: 0 },
    });
  });

  it('allows adding a published catalogue book to a user collection via buildReadableBookWhere while blocking duplicates', async () => {
    const ownedRow = buildCollectionRow({ ownerId: regularUser.id });
    const txCollectionBook = {
      findUnique: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'cb-existing' }),
      findFirst: vi.fn().mockResolvedValue({ position: 0 }),
      create: vi.fn().mockResolvedValue({ id: 'cb-new' }),
    };
    const bookFindFirst = vi.fn().mockResolvedValue({ id: bookId1 });

    const service = new CollectionsService({
      ensureConfigured: vi.fn(),
      collection: {
        findFirst: vi.fn().mockResolvedValue(ownedRow),
      },
      book: {
        findFirst: bookFindFirst,
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({ collectionBook: txCollectionBook }),
      ),
    } as never);

    await service.addBookToCollection(regularUser, collectionId, { bookId: bookId1 });

    expect(bookFindFirst).toHaveBeenCalledWith({
      where: {
        id: bookId1,
        isDeleted: false,
        OR: [
          { userId: regularUser.id },
          { source: 'CATALOGUE', catalogueStatus: 'PUBLISHED' },
        ],
      },
      select: { id: true },
    });
    expect(txCollectionBook.create).toHaveBeenCalledTimes(1);

    await expect(
      service.addBookToCollection(regularUser, collectionId, { bookId: bookId1 }),
    ).rejects.toThrow('This book is already in the collection.');
  });
});
