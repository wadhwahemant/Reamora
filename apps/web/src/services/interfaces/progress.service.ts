import type { PlaybackProgress } from "@/types";

export interface SaveProgressInput {
  bookId: string;
  chapterId: string;
  textSegmentId: string;
  pageNumber: number;
  audioOffsetSeconds: number;
  progressPercentage: number;
}

export interface IProgressService {
  listRecentProgress(): Promise<PlaybackProgress[]>;
  getProgressByBookId(bookId: string): Promise<PlaybackProgress | null>;
  saveProgress(input: SaveProgressInput): Promise<PlaybackProgress>;
}
