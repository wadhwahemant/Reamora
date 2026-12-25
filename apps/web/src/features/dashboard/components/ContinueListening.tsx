"use client";

import { ArrowRight, BookOpen, Pause, Play } from "lucide-react";
import { ProgressBar } from "@/components/shared/ProgressBar";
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
  onTogglePlay: () => void;
  onResume: () => void;
  onViewAll: () => void;
  onUploadBook?: () => void;
}

export function ContinueListening({
  item,
  isPlaying,
  onTogglePlay,
  onResume,
  onViewAll,
  onUploadBook,
}: ContinueListeningProps) {
  return (
    <section aria-label="Continue listening" className="flex h-full flex-col justify-between gap-2.5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-serif text-2xl font-medium tracking-[-0.01em] text-foreground">
          Continue Listening
        </h2>
        <button
          type="button"
          onClick={onViewAll}
          className="group inline-flex items-center gap-1.5 text-[12.5px] font-medium text-foreground/80 transition-colors hover:text-primary"
        >
          <span>View all</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>

      {!item ? (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-medium text-foreground">
                No active audiobook yet
              </h3>
              <p className="text-xs text-muted-foreground">
                Upload a PDF to start listening with Bulbul narration and resume across sessions.
              </p>
            </div>
          </div>
          {onUploadBook && (
            <button
              type="button"
              onClick={onUploadBook}
              className="shrink-0 rounded-full bg-primary px-4 py-2 text-xs font-medium text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
            >
              Upload PDF
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <div className="h-[74px] w-[96px] shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.coverUrl}
                alt={`${item.title} cover`}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div>
                <h3 className="truncate font-serif text-[19px] font-semibold leading-tight text-foreground">
                  {item.title}
                </h3>
                <p className="text-[12px] text-muted-foreground">
                  {item.chapterLabel} · {item.progressPercentage}% listened
                </p>
              </div>
              <ProgressBar
                value={item.progressPercentage}
                showPercentage={false}
                label={`${item.title} listening progress`}
                className="max-w-[200px]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3.5 sm:shrink-0">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? `Pause ${item.title}` : `Play ${item.title}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              )}
            </button>

            <div className="hidden h-8 w-px bg-border sm:block" aria-hidden="true" />

            <button
              type="button"
              onClick={onResume}
              className="pr-1 text-[13px] font-medium text-foreground transition-colors hover:text-primary"
            >
              Resume
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
