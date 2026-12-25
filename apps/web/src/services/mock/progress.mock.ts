import { mockPlaybackProgress } from "@/mocks";
import type { PlaybackProgress } from "@/types";
import type { IProgressService, SaveProgressInput } from "../interfaces/progress.service";

const delay = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));

export class MockProgressService implements IProgressService {
  private progressRecords: PlaybackProgress[] = [...mockPlaybackProgress];

  async listRecentProgress(): Promise<PlaybackProgress[]> {
    await delay(120);
    return [...this.progressRecords].sort(
      (a, b) => new Date(b.lastListenedAt).getTime() - new Date(a.lastListenedAt).getTime()
    );
  }

  async getProgressByBookId(bookId: string): Promise<PlaybackProgress | null> {
    await delay(100);
    const record = this.progressRecords.find((p) => p.bookId === bookId);
    return record ? { ...record } : null;
  }

  async saveProgress(input: SaveProgressInput): Promise<PlaybackProgress> {
    await delay(100);
    const now = new Date().toISOString();
    const index = this.progressRecords.findIndex((p) => p.bookId === input.bookId);

    if (index >= 0) {
      this.progressRecords[index] = {
        ...this.progressRecords[index],
        ...input,
        lastListenedAt: now,
        updatedAt: now,
        completedAt: input.progressPercentage >= 100 ? now : null,
      };
      return { ...this.progressRecords[index] };
    }

    const created: PlaybackProgress = {
      id: `prog-${Date.now()}`,
      userId: "user-1",
      ...input,
      lastListenedAt: now,
      completedAt: input.progressPercentage >= 100 ? now : null,
      updatedAt: now,
    };
    this.progressRecords.unshift(created);
    return { ...created };
  }
}
