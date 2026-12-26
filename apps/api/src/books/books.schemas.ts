import { z } from 'zod';
import type { AccessTier, BookProcessingStatus } from '../generated/prisma/enums.js';

export const audioSegmentIdParamSchema = z.uuid();

export const directUploadBookBodySchema = z.object({
  title: z.string().trim().min(1).max(500).optional(),
  author: z.string().trim().max(255).optional(),
  language: z.string().trim().min(2).max(32).default('en-IN'),
});

export type DirectUploadBookBody = z.infer<typeof directUploadBookBodySchema>;

export const MAX_BOOK_PDF_BYTES = 100 * 1024 * 1024; // 100 MiB

export const bookIdParamSchema = z.uuid();

export const requestBookUploadUrlSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1, 'File name is required.')
    .max(500)
    .refine(
      (val) => /\.(pdf|epub|txt)$/i.test(val),
      'Only .pdf, .epub, and .txt files are supported.',
    ),
  fileSize: z
    .number()
    .int()
    .positive('File size must be greater than zero.')
    .max(MAX_BOOK_PDF_BYTES, 'File size exceeds 100 MiB limit.'),
  contentType: z
    .enum([
      'application/pdf',
      'application/epub+zip',
      'application/zip',
      'application/octet-stream',
      'text/plain',
    ])
    .default('application/pdf'),
});

export type RequestBookUploadUrlInput = z.infer<typeof requestBookUploadUrlSchema>;

export const listBooksQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  status: z
    .enum([
      'UPLOADED',
      'VALIDATING',
      'PROCESSING',
      'EXTRACTING',
      'ORGANISING',
      'GENERATING_EMBEDDINGS',
      'READY',
      'FAILED',
    ])
    .optional(),
  sort: z.enum(['recent', 'title', 'author']).default('recent'),
});

export type ListBooksQuery = z.infer<typeof listBooksQuerySchema>;

export const createBookSchema = z.object({
  id: z.uuid().optional(),
  title: z.string().trim().min(1, 'Book title is required.').max(500),
  author: z.string().trim().max(255).nullable().optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  isbn: z.string().trim().max(32).nullable().optional(),
  publisher: z.string().trim().max(255).nullable().optional(),
  language: z.string().trim().min(2).max(32).default('en-IN'),
  coverUrl: z.url().nullable().optional(),
  originalFileKey: z.string().trim().min(1, 'originalFileKey is required.'),
  fileName: z.string().trim().min(1, 'fileName is required.').max(500),
  fileSize: z.coerce
    .number()
    .int()
    .positive('fileSize must be positive.')
    .max(MAX_BOOK_PDF_BYTES, 'File size exceeds 100 MiB limit.'),
  totalPages: z.number().int().positive().nullable().optional(),
});

export type CreateBookInput = z.infer<typeof createBookSchema>;

export interface InspectBookMetadataResponse {
  format: 'PDF' | 'EPUB' | 'TXT';
  title: string | null;
  author: string | null;
  language: string | null;
  publisher: string | null;
  description: string | null;
  pageCount: number | null;
  coverDataUrl: string | null;
  coverSource: 'embedded' | 'generated' | 'none';
  hasExtractableText: boolean;
}

export interface BookResponse {
  id: string;
  userId: string;
  title: string;
  author: string | null;
  description: string | null;
  isbn: string | null;
  publisher: string | null;
  language: string;
  coverUrl: string | null;
  originalFileKey: string;
  fileName: string;
  format: 'PDF' | 'EPUB' | 'TXT';
  fileSize: number;
  totalPages: number | null;
  totalChapters?: number;
  estimatedDurationSeconds?: number;
  processingStatus: BookProcessingStatus;
  processingError: string | null;
  accessTier: AccessTier;
  createdAt: string;
  updatedAt: string;
}

export const updateBookMetadataSchema = z.object({
  title: z.string().trim().min(1, 'Book title is required.').max(500).optional(),
  author: z.string().trim().max(255).nullable().optional(),
  language: z.string().trim().min(2).max(32).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  publisher: z.string().trim().max(255).nullable().optional(),
});

export type UpdateBookMetadataInput = z.infer<typeof updateBookMetadataSchema>;

export const updateBookAccessTierSchema = z.object({
  accessTier: z.enum(['FREE', 'PREMIUM']),
});

export type UpdateBookAccessTierInput = z.infer<typeof updateBookAccessTierSchema>;

export interface ListBooksResponse {
  books: BookResponse[];
  pagination: {
    page: number;
    limit: number;
    total: number;
  };
}
