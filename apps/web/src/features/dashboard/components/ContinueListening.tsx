"use client";

import { ArrowRight, BookOpen, Loader2, Pause, Play } from "lucide-react";
import type { AppBook, StoredReadingPosition } from "@/stores";
import type { DashboardContinueListeningItem } from "../mocks/dashboard.mock";

export function selectContinueListeningItem(
  books: AppBook[],
  readingPositions: Record<string, StoredReadingPosition>
): DashboardContinueListeningItem | null {
  if (books.length === 0) return null;

  const bookMap = new Map(books.map((b) => [b.id, b]));
  const recentPos = Object.values(readingPositions)
    .filter((pos) => bookMap.has(pos.bookId))
    .sort((a, b) => Date.parse(b.updatedAt || "0") - Date.parse(a.updatedAt || "0"))[0];

  const targetBook =
    (recentPos ? bookMap.get(recentPos.bookId) : undefined) ??
    [...books].sort((a, b) => b.progressPercentage - a.progressPercentage)[0];

  if (!targetBook) return null;

  return {
    bookId: targetBook.id,
    title: targetBook.title,
    author: targetBook.author,
    chapterLabel:
      recentPos?.pageNumber && !targetBook.chapterLabel
        ? `Page ${recentPos.pageNumber}`
        : targetBook.chapterLabel || "Chapter 1",
    progressPercentage: Math.round(
      recentPos?.progressPercentage ?? targetBook.progressPercentage ?? 0
    ),
    coverUrl: targetBook.coverUrl,
  };
}

interface ContinueListeningProps {
  item: DashboardContinueListeningItem | null;
  isPlaying: boolean;
  isLoading?: boolean;
  onTogglePlay: () => void;
  onResume: () => void;
  onViewAll: () => void;
  onUploadBook?: () => void;
}

export function ContinueListening({
  item,
  isPlaying,
  isLoading = false,
  onTogglePlay,
  onResume,
  onViewAll,
  onUploadBook,
}: ContinueListeningProps) {
  return (
    <section
      aria-label="Continue listening"
      className="flex h-full flex-col justify-between rounded-2xl border border-border/75 bg-card/85 p-5 shadow-[0_10px_30px_rgba(32,16,46,0.06)] backdrop-blur-md"
    >
      {!item ? (
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
              <BookOpen className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-primary">
                Currently Reading
              </p>
              <h2 className="font-serif text-xl font-medium text-foreground">
                No active audiobook yet
              </h2>
              <p className="text-xs text-muted-foreground">
                Upload a PDF, EPUB, or TXT book to start listening with Bulbul narration and resume across sessions.
              </p>
            </div>
          </div>
          {onUploadBook && (
            <button
              type="button"
              onClick={onUploadBook}
              className="shrink-0 rounded-full bg-primary px-4 py-2 text-xs font-medium text-primary-foreground transition-colors hover:bg-[var(--reamora-accent-hover)]"
            >
              Upload PDF
            </button>
          )}
        </div>
      ) : (
        <div className="flex h-full items-center justify-between gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <button
              type="button"
              onClick={onResume}
              className="h-[88px] w-[66px] shrink-0 overflow-hidden rounded-lg border border-border/70 bg-muted shadow-sm transition-transform hover:scale-[1.03]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.coverUrl}
                alt={`${item.title} cover`}
                className="h-full w-full object-cover"
              />
            </button>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-primary">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                  <span>Currently Reading</span>
                </span>
                <button
                  type="button"
                  onClick={onViewAll}
                  className="ml-auto text-[11px] font-medium text-muted-foreground hover:text-primary"
                >
                  View all
                </button>
              </div>
              <h2 className="truncate font-serif text-xl font-medium leading-tight text-foreground sm:text-[22px]">
                {item.title}
              </h2>
              <p className="text-xs text-muted-foreground">
                {item.chapterLabel} · {item.progressPercentage}% listened
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onTogglePlay}
              disabled={isLoading}
              aria-label={
                isLoading
                  ? `Loading ${item.title}`
                  : isPlaying
                    ? `Pause ${item.title}`
                    : `Play ${item.title}`
              }
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-background text-foreground transition-colors hover:bg-muted disabled:opacity-70"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={onResume}
              aria-label={`Resume ${item.title}`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-transform hover:scale-[1.04] hover:bg-[var(--reamora-accent-hover)]"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
