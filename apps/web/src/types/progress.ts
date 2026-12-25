export interface PlaybackProgress {
  id: string;
  userId: string;
  bookId: string;
  chapterId: string;
  textSegmentId: string;
  pageNumber: number;
  audioOffsetSeconds: number;
  progressPercentage: number;
  lastListenedAt: string;
  completedAt: string | null;
  updatedAt: string;
}
