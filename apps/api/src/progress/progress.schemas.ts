import { z } from 'zod';

export const progressBookIdParamSchema = z.uuid();

export const saveProgressSchema = z.object({
  chapterId: z.uuid().nullable().optional(),
  textSegmentId: z.uuid().nullable().optional(),
  pageNumber: z.number().int().min(1).default(1),
  audioOffsetSeconds: z.number().min(0).default(0),
  progressPercentage: z.number().min(0).max(100),
});

export type SaveProgressInput = z.infer<typeof saveProgressSchema>;

export interface ReadingProgressResponse {
  id: string | null;
  bookId: string;
  chapterId: string | null;
  textSegmentId: string | null;
  pageNumber: number;
  audioOffsetSeconds: number;
  progressPercentage: number;
  lastListenedAt: string | null;
  completedAt: string | null;
  updatedAt: string | null;
}
