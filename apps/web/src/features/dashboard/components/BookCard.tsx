"use client";

import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DashboardBookItem } from "../mocks/dashboard.mock";

interface BookCardProps {
  book: DashboardBookItem;
  isPlaying: boolean;
  onTogglePlay: (book: DashboardBookItem) => void;
  onOpenBook: (book: DashboardBookItem) => void;
}

export function BookCard({ book, isPlaying, onTogglePlay, onOpenBook }: BookCardProps) {
  return (
    <article
      className={cn(
        "group flex flex-col rounded-xl border border-border bg-card p-3 transition-colors hover:border-foreground/25"
      )}
    >
      <button
        type="button"
        onClick={() => onOpenBook(book)}
        className="mb-3 block aspect-square w-full overflow-hidden rounded-lg border border-border/50 bg-muted text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={book.coverUrl}
          alt={`${book.title} by ${book.author}`}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </button>

      <div className="mb-2.5 flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpenBook(book)}
          title={book.title}
          className="min-w-0 text-left focus-visible:outline-none"
        >
          <h3 className="line-clamp-2 text-[14px] font-medium leading-snug text-foreground group-hover:text-primary">
            {book.title}
          </h3>
          {book.author && (
            <p className="truncate text-[12px] text-muted-foreground">{book.author}</p>
          )}
        </button>

        <button
          type="button"
          onClick={() => onTogglePlay(book)}
          aria-label={isPlaying ? `Pause ${book.title}` : `Play ${book.title}`}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {isPlaying ? (
            <Pause className="h-3.5 w-3.5 fill-current" />
          ) : (
            <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
          )}
        </button>
      </div>

      <div className="mt-auto flex items-center gap-3 pt-0.5">
        <div
          className="h-[3px] flex-1 overflow-hidden rounded-full bg-secondary"
          role="progressbar"
          aria-valuenow={book.progressPercentage}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${book.title} listening progress`}
        >
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${book.progressPercentage}%` }}
          />
        </div>
        <span className="shrink-0 text-[11px] font-medium tabular-nums text-muted-foreground">
          {book.progressPercentage}%
        </span>
      </div>
    </article>
  );
}
