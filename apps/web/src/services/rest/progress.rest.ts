import { apiFetch } from "@/lib/api/client";
import type { PlaybackProgress } from "@/types";
import type { IProgressService, SaveProgressInput } from "../interfaces/progress.service";

interface ApiReadingProgress {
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

function mapApiProgress(row: ApiReadingProgress): PlaybackProgress {
  return {
    id: row.id ?? `progress-${row.bookId}`,
    userId: "",
    bookId: row.bookId,
    chapterId: row.chapterId ?? "",
    textSegmentId: row.textSegmentId ?? "",
    pageNumber: row.pageNumber,
    audioOffsetSeconds: row.audioOffsetSeconds,
    progressPercentage: row.progressPercentage,
    lastListenedAt: row.lastListenedAt ?? new Date().toISOString(),
    completedAt: row.completedAt,
    updatedAt: row.updatedAt ?? row.lastListenedAt ?? new Date().toISOString(),
  };
}

export class ProgressRestService implements IProgressService {
  async listRecentProgress(): Promise<PlaybackProgress[]> {
    const rows = await apiFetch<ApiReadingProgress[]>("/progress");
    return rows.map(mapApiProgress);
  }

  async getProgressByBookId(bookId: string): Promise<PlaybackProgress | null> {
    const row = await apiFetch<ApiReadingProgress>(
      `/books/${encodeURIComponent(bookId)}/progress`
    );
    if (!row.id && !row.textSegmentId && row.progressPercentage === 0 && row.audioOffsetSeconds === 0) {
      return null;
    }
    return mapApiProgress(row);
  }

  async saveProgress(input: SaveProgressInput): Promise<PlaybackProgress> {
    const isUuid = (val: string | undefined) =>
      Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));

    const row = await apiFetch<ApiReadingProgress>(
      `/books/${encodeURIComponent(input.bookId)}/progress`,
      {
        method: "POST",
        body: {
          chapterId: isUuid(input.chapterId) ? input.chapterId : null,
          textSegmentId: isUuid(input.textSegmentId) ? input.textSegmentId : null,
          pageNumber: Math.max(1, input.pageNumber || 1),
          audioOffsetSeconds: Math.max(0, input.audioOffsetSeconds || 0),
          progressPercentage: Math.min(100, Math.max(0, input.progressPercentage || 0)),
        },
      }
    );

    return mapApiProgress(row);
  }
}
