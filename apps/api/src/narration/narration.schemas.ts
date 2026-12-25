import { z } from 'zod';
import { BULBUL_MAX_CHARS } from '../sarvam/sarvam.types.js';

export const narrationBookIdParamSchema = z.uuid({
  message: 'bookId must be a valid UUID.',
});

export const generateNarrationSchema = z.object({
  textSegmentId: z.uuid({ message: 'textSegmentId must be a valid UUID.' }),
  narratorId: z.uuid({ message: 'narratorId must be a valid UUID.' }).optional(),
  model: z.string().trim().min(1).max(128).optional(),
  speed: z.coerce.number().min(0.5).max(2.0).optional(),
});

export type GenerateNarrationInput = z.infer<typeof generateNarrationSchema>;

export const batchNarrationSchema = z.object({
  textSegmentIds: z
    .array(z.uuid({ message: 'Each textSegmentId must be a valid UUID.' }))
    .min(1)
    .max(10),
  narratorId: z.uuid({ message: 'narratorId must be a valid UUID.' }).optional(),
  model: z.string().trim().min(1).max(128).optional(),
  speed: z.coerce.number().min(0.5).max(2.0).optional(),
});

export type BatchNarrationInput = z.infer<typeof batchNarrationSchema>;

export const ingestBookSegmentsSchema = z.object({
  segments: z
    .array(
      z.object({
        segmentIndex: z.coerce.number().int().nonnegative(),
        text: z.string().trim().min(1).max(BULBUL_MAX_CHARS),
        pageNumber: z.coerce.number().int().positive().optional(),
        chapterNumber: z.coerce.number().int().positive().optional(),
        chapterTitle: z.string().trim().min(1).max(500).optional(),
      }),
    )
    .min(1)
    .max(2000),
  generateEmbeddings: z.boolean().default(false),
});

export type IngestBookSegmentsInput = z.infer<typeof ingestBookSegmentsSchema>;

export interface NarrationSegmentResult {
  id: string;
  bookId: string;
  chapterId: string | null;
  textSegmentId: string;
  narratorId: string;
  provider: string;
  model: string;
  generationStatus: string;
  characterCount: number;
  storageKey: string | null;
  audioUrl: string | null;
  streamUrl: string | null;
  expiresAt: string | null;
  cached: boolean;
  createdAt: string;
}

export interface IngestSegmentsResult {
  bookId: string;
  segmentsSaved: number;
  embeddingsGenerated: number;
}
