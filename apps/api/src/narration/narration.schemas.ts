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
  language: z.string().trim().min(2).max(16).optional(),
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
  language: z.string().trim().min(2).max(16).optional(),
});

export type BatchNarrationInput = z.infer<typeof batchNarrationSchema>;

export const preparePredictiveSchema = z.object({
  currentSegmentId: z.uuid({ message: 'currentSegmentId must be a valid UUID.' }),
  narratorId: z.uuid({ message: 'narratorId must be a valid UUID.' }).optional(),
  model: z.string().trim().min(1).max(128).optional(),
  speed: z.coerce.number().min(0.5).max(2.0).optional(),
  language: z.string().trim().min(2).max(16).optional(),
  lookaheadWindow: z.coerce.number().int().min(1).max(3).default(2),
  pregenerateAudio: z.boolean().default(true),
  pregenerateCount: z.coerce.number().int().min(0).max(2).default(1),
});

export type PreparePredictiveInput = z.infer<typeof preparePredictiveSchema>;

export const cancelPredictiveSchema = z.object({
  reason: z.string().trim().min(1).max(120).default('navigation'),
});

export type CancelPredictiveInput = z.infer<typeof cancelPredictiveSchema>;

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

export interface NarrationEmotionSummary {
  emotion: string;
  intensity: number;
  delivery: string;
  isDialogue: boolean;
  speaker: string | null;
  source: 'llm' | 'cache' | 'fallback';
}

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
  emotion?: NarrationEmotionSummary;
  createdAt: string;
}

export interface IngestSegmentsResult {
  bookId: string;
  segmentsSaved: number;
  embeddingsGenerated: number;
}
