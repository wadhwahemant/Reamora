import path from 'node:path';
import { z } from 'zod';
import { docAiContentTypeSchema, type DocAiContentType } from '../doc-ai/doc-ai.module.js';

export function isSafePdfFileName(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('\0')) return false;
  if (trimmed === '.' || trimmed === '..' || trimmed.includes('..')) return false;
  if (path.basename(trimmed) !== trimmed) return false;
  return trimmed.toLowerCase().endsWith('.pdf');
}

export const collectionFileNameParamSchema = z
  .string()
  .trim()
  .refine(isSafePdfFileName, 'Invalid PDF file name.');

export const parseCollectionPdfSchema = z.object({
  language: z.string().trim().min(2).max(32).default('en-IN'),
  title: z.string().trim().min(1).max(500).optional(),
  author: z.string().trim().max(255).optional(),
  forceReparse: z.boolean().default(false),
  contentType: docAiContentTypeSchema.default('printed'),
  digitalText: z.boolean().default(false),
});

export type ParseCollectionPdfInput = {
  language: string;
  title?: string;
  author?: string;
  forceReparse: boolean;
  contentType?: DocAiContentType;
  digitalText?: boolean;
};

export interface ECollectionBookItem {
  fileName: string;
  title: string;
  fileSize: number;
  modifiedAt: string;
  isValidPdf: boolean;
  bookId: string | null;
  author: string | null;
  language: string | null;
  processingStatus: string | null;
  processingError: string | null;
  totalPages: number | null;
  segmentsCount: number;
  isParsed: boolean;
}

export interface ListECollectionResponse {
  folderPath: string;
  totalCount: number;
  items: ECollectionBookItem[];
}

export interface ParseECollectionResponse {
  alreadyParsed: boolean;
  bookId: string;
  jobId: string | null;
  status: string;
  fileName: string;
  title: string;
  language: string;
}
