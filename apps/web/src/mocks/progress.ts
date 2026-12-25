import type { PlaybackProgress } from "@/types";

export const mockPlaybackProgress: PlaybackProgress[] = [
  {
    id: "prog-1",
    userId: "user-1",
    bookId: "book-1",
    chapterId: "ch-1-2",
    textSegmentId: "seg-1-4",
    pageNumber: 25,
    audioOffsetSeconds: 3,
    progressPercentage: 42,
    lastListenedAt: "2026-12-24T21:15:00.000Z",
    completedAt: null,
    updatedAt: "2026-12-24T21:15:00.000Z",
  },
  {
    id: "prog-2",
    userId: "user-1",
    bookId: "book-2",
    chapterId: "ch-2-1",
    textSegmentId: "seg-2-2",
    pageNumber: 2,
    audioOffsetSeconds: 2,
    progressPercentage: 18,
    lastListenedAt: "2026-12-22T09:30:00.000Z",
    completedAt: null,
    updatedAt: "2026-12-22T09:30:00.000Z",
  },
];
