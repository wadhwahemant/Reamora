import { z } from 'zod';

export const CATALOGUE_STATUSES = ['DRAFT', 'PUBLISHED', 'UNPUBLISHED'] as const;
export type CatalogueStatusValue = (typeof CATALOGUE_STATUSES)[number];

function parseTagsInput(val: unknown): string[] | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  if (Array.isArray(val)) {
    return val
      .map((item) => String(item).trim())
      .filter(Boolean)
      .slice(0, 20);
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        if (Array.isArray(parsed)) {
          return parsed
            .map((item) => String(item).trim())
            .filter(Boolean)
            .slice(0, 20);
        }
      } catch {
        // fallback to comma split
      }
    }
    return trimmed
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 20);
  }
  return undefined;
}

const optionalBooleanFromForm = z.preprocess((val) => {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'true' || lower === '1') return true;
    if (lower === 'false' || lower === '0' || lower === '') return false;
  }
  return val;
}, z.boolean().optional());

export const adminUploadCatalogueBookSchema = z.object({
  title: z.string().trim().min(1).max(500).optional(),
  author: z.string().trim().max(255).optional(),
  description: z.string().trim().max(4000).optional(),
  language: z.string().trim().min(2).max(32).default('en-IN'),
  genre: z.string().trim().max(100).default('Classic Literature'),
  tags: z.preprocess(parseTagsInput, z.array(z.string()).optional()),
  sourceName: z.string().trim().max(255).optional(),
  sourceUrl: z.string().trim().max(1000).optional(),
  licenseInfo: z.string().trim().max(1000).optional(),
  accessTier: z.enum(['FREE', 'PREMIUM']).default('FREE'),
  isFeatured: optionalBooleanFromForm,
  publishImmediately: optionalBooleanFromForm,
  submitPdfToDocAi: optionalBooleanFromForm,
});

export type AdminUploadCatalogueBookInput = z.infer<typeof adminUploadCatalogueBookSchema>;

export const adminUpdateCatalogueBookSchema = z
  .object({
    title: z.string().trim().min(1).max(500).optional(),
    author: z.string().trim().max(255).nullable().optional(),
    description: z.string().trim().max(4000).nullable().optional(),
    language: z.string().trim().min(2).max(32).optional(),
    genre: z.string().trim().max(100).nullable().optional(),
    tags: z.preprocess(parseTagsInput, z.array(z.string()).optional()),
    sourceName: z.string().trim().max(255).nullable().optional(),
    sourceUrl: z.string().trim().max(1000).nullable().optional(),
    licenseInfo: z.string().trim().max(1000).nullable().optional(),
    accessTier: z.enum(['FREE', 'PREMIUM']).optional(),
    isFeatured: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'At least one field must be provided.');

export type AdminUpdateCatalogueBookInput = z.infer<typeof adminUpdateCatalogueBookSchema>;

export const adminListCatalogueQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  catalogueStatus: z.enum(CATALOGUE_STATUSES).optional(),
  genre: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type AdminListCatalogueQuery = z.infer<typeof adminListCatalogueQuerySchema>;

export const publicCatalogueQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  genre: z.string().trim().max(100).optional(),
  featured: optionalBooleanFromForm,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type PublicCatalogueQuery = z.infer<typeof publicCatalogueQuerySchema>;

export const catalogueBookIdParamSchema = z.uuid({
  message: 'bookId must be a valid UUID.',
});

export interface CatalogueBookItem {
  id: string;
  title: string;
  author: string | null;
  description: string | null;
  language: string;
  coverUrl: string | null;
  fileName: string;
  format: 'EPUB' | 'PDF' | 'TXT';
  fileSize: number;
  totalPages: number | null;
  processingStatus: string;
  processingError: string | null;
  source: 'PERSONAL' | 'CATALOGUE';
  catalogueStatus: CatalogueStatusValue | null;
  genre: string | null;
  tags: string[];
  sourceName: string | null;
  sourceUrl: string | null;
  licenseInfo: string | null;
  isFeatured: boolean;
  publishedAt: string | null;
  accessTier: 'FREE' | 'PREMIUM';
  segmentCount: number;
  chapterCount: number;
  readerCount: number;
  inMyLibrary: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCatalogueOverview {
  totalCatalogueBooks: number;
  publishedBooks: number;
  draftBooks: number;
  unpublishedBooks: number;
  processingBooks: number;
  failedBooks: number;
}
