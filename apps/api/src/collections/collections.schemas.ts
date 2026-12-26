import { z } from 'zod';
import type { AccessTier, CollectionVisibility } from '../generated/prisma/enums.js';

export const collectionIdParamSchema = z.uuid({
  message: 'collectionId must be a valid UUID.',
});

export const collectionBookIdParamSchema = z.uuid({
  message: 'bookId must be a valid UUID.',
});

export const listCollectionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  scope: z.enum(['all', 'mine', 'public', 'curated', 'favourites']).default('all'),
  visibility: z.enum(['PRIVATE', 'PUBLIC']).optional(),
  accessTier: z.enum(['FREE', 'PREMIUM']).optional(),
  search: z.string().trim().max(200).optional(),
});

export type ListCollectionsQuery = z.infer<typeof listCollectionsQuerySchema>;

export const createCollectionSchema = z.object({
  title: z.string().trim().min(1, 'Collection title is required.').max(255),
  description: z.string().trim().max(2000).nullable().optional(),
  coverUrl: z.string().trim().max(1000).nullable().optional(),
  visibility: z.enum(['PRIVATE', 'PUBLIC']).default('PRIVATE'),
  accessTier: z.enum(['FREE', 'PREMIUM']).default('FREE'),
  isAdminCurated: z.boolean().default(false),
});

export type CreateCollectionInput = z.infer<typeof createCollectionSchema>;

export const updateCollectionSchema = z
  .object({
    title: z.string().trim().min(1, 'Collection title cannot be empty.').max(255).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    coverUrl: z.string().trim().max(1000).nullable().optional(),
    visibility: z.enum(['PRIVATE', 'PUBLIC']).optional(),
    accessTier: z.enum(['FREE', 'PREMIUM']).optional(),
    isAdminCurated: z.boolean().optional(),
  })
  .refine((val) => Object.keys(val).length > 0, 'At least one field must be updated.');

export type UpdateCollectionInput = z.infer<typeof updateCollectionSchema>;

export const addCollectionBookSchema = z.object({
  bookId: z.uuid({ message: 'bookId must be a valid UUID.' }),
});

export type AddCollectionBookInput = z.infer<typeof addCollectionBookSchema>;

export const reorderCollectionBooksSchema = z.object({
  bookIds: z.array(z.uuid({ message: 'Each bookId must be a valid UUID.' })).min(1),
});

export type ReorderCollectionBooksInput = z.infer<typeof reorderCollectionBooksSchema>;

export const importLocalCollectionsSchema = z.object({
  collections: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(255),
        description: z.string().trim().max(2000).nullable().optional(),
        coverUrl: z.string().trim().max(1000).nullable().optional(),
        isFavourite: z.boolean().optional().default(false),
        bookIds: z.array(z.uuid()).optional().default([]),
      }),
    )
    .max(50),
});

export type ImportLocalCollectionsInput = z.infer<typeof importLocalCollectionsSchema>;

export interface CollectionBookItemResponse {
  id: string;
  bookId: string;
  position: number;
  title: string;
  author: string | null;
  coverUrl: string | null;
  language: string;
  totalPages: number | null;
  accessTier: AccessTier;
  processingStatus: string;
  addedAt: string;
}

export interface CollectionResponse {
  id: string;
  ownerId: string;
  title: string;
  description: string | null;
  coverUrl: string | null;
  visibility: CollectionVisibility;
  accessTier: AccessTier;
  isAdminCurated: boolean;
  isFavourite: boolean;
  bookCount: number;
  bookIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CollectionDetailResponse extends CollectionResponse {
  books: CollectionBookItemResponse[];
}

export interface ListCollectionsResponse {
  collections: CollectionResponse[];
  pagination: {
    page: number;
    limit: number;
    total: number;
  };
}
