"use client";

import { ArrowRight, Heart, Pause, Play } from "lucide-react";
import { GenreFilter } from "@/components/shared/GenreFilter";
import { ProgressBar } from "@/components/shared/ProgressBar";
import { cn } from "@/lib/utils";
import type { AppBook } from "@/stores";

export const LIBRARY_FILTER_OPTIONS = [
  "Recently Added",
  "Most Listened",
  "Favorites",
] as const;

export type LibraryFilter = (typeof LIBRARY_FILTER_OPTIONS)[number];

interface YourLibrarySectionProps {
  books: AppBook[];
  filter: LibraryFilter;
  onFilterChange: (filter: LibraryFilter) => void;
  activeBookId: string | null;
  isPlaying: boolean;
  favouriteBookIds: string[];
  onTogglePlay: (book: AppBook) => void;
  onToggleFavourite: (bookId: string) => void;
  onOpenBook: (book: AppBook) => void;
  onViewAll: () => void;
}

export function YourLibrarySection({
  books,
  filter,
  onFilterChange,
  activeBookId,
  isPlaying,
  favouriteBookIds,
  onTogglePlay,
  onToggleFavourite,
  onOpenBook,
  onViewAll,
}: YourLibrarySectionProps) {
  return (
    <section aria-label="Your Library" className="space-y-3.5">
      <h2 className="font-serif text-2xl font-medium tracking-[-0.01em] text-foreground">
        Your Library
      </h2>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <GenreFilter
          options={LIBRARY_FILTER_OPTIONS}
          selected={filter}
          onSelect={onFilterChange}
          variant="plum"
        />

        <button
          type="button"
          onClick={onViewAll}
          className="group inline-flex items-center gap-1.5 text-[12.5px] font-medium text-foreground/80 transition-colors hover:text-primary"
        >
          <span>View all</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>

      {books.length === 0 ? (
        <div className="rounded-xl border border-border bg-card px-6 py-8 text-center">
          <p className="font-serif text-lg text-foreground">No books match this view</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Try switching filter or clearing your search query.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          {books.map((book) => {
            const isBookPlaying = isPlaying && activeBookId === book.id;
            const isFav = favouriteBookIds.includes(book.id);

            return (
              <article
                key={book.id}
                className="group flex flex-col rounded-xl border border-border bg-card p-3 transition-colors hover:border-foreground/25"
              >
                <div className="relative mb-2.5 aspect-[4/3] w-full overflow-hidden rounded-lg border border-border/50 bg-muted">
                  <button
                    type="button"
                    onClick={() => onOpenBook(book)}
                    className="block h-full w-full text-left focus-visible:outline-none"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={book.coverUrl}
                      alt={`${book.title} by ${book.author}`}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFavourite(book.id)}
                    aria-label={isFav ? `Unfavourite ${book.title}` : `Favourite ${book.title}`}
                    className="absolute right-2 top-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-card/85 text-foreground backdrop-blur-xs transition-colors hover:bg-card"
                  >
                    <Heart
                      className={cn("h-3.5 w-3.5", isFav ? "fill-primary text-primary" : "text-foreground/75")}
                      strokeWidth={1.75}
                    />
                  </button>
                </div>

                <div className="mb-2 flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenBook(book)}
                    className="min-w-0 text-left focus-visible:outline-none"
                  >
                    <h3 className="truncate text-[13.5px] font-medium leading-snug text-foreground group-hover:text-primary">
                      {book.title}
                    </h3>
                    <p className="truncate text-[11.5px] text-muted-foreground">{book.author}</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onTogglePlay(book)}
                    aria-label={isBookPlaying ? `Pause ${book.title}` : `Play ${book.title}`}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted"
                  >
                    {isBookPlaying ? (
                      <Pause className="h-3 w-3 fill-current" />
                    ) : (
                      <Play className="ml-0.5 h-3 w-3 fill-current" />
                    )}
                  </button>
                </div>

                <ProgressBar value={book.progressPercentage} label={`${book.title} progress`} />
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
