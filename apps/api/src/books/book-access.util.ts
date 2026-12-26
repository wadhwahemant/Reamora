import type { Prisma } from '../generated/prisma/client.js';

/**
 * Authorizes read access to either:
 * - A user's own PERSONAL/uploaded book (`userId`), OR
 * - A PUBLISHED canonical CATALOGUE book (`source = 'CATALOGUE'`, `catalogueStatus = 'PUBLISHED'`).
 * Never exposes DRAFT, UNPUBLISHED, or other users' PERSONAL books to ordinary readers.
 */
export function buildReadableBookWhere(
  userId: string,
  bookId: string,
  options?: { isAdmin?: boolean },
): Prisma.BookWhereInput {
  return {
    id: bookId,
    isDeleted: false,
    OR: [
      { userId },
      {
        source: 'CATALOGUE',
        ...(options?.isAdmin ? {} : { catalogueStatus: 'PUBLISHED' }),
      },
    ],
  };
}
