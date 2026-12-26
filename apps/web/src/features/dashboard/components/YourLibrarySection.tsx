"use client";

import { ArrowRight, CloudUpload, Heart, Pause, Play } from "lucide-react";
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
  onUploadBook?: () => void;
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
  onUploadBook,
}: YourLibrarySectionProps) {
  return (
    <section aria-label="Your Library" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <h2 className="font-serif text-2xl font-medium tracking-[-0.01em] text-foreground sm:text-[28px]">
            Your Library
          </h2>
          <GenreFilter
            options={LIBRARY_FILTER_OPTIONS}
            selected={filter}
            onSelect={onFilterChange}
            variant="plum"
          />
        </div>

        <button
          type="button"
          onClick={onViewAll}
          className="group inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground/80 transition-colors hover:text-primary"
        >
          <span>View all</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>

      {books.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border/75 bg-card/85 px-6 py-10 text-center">
          <p className="font-serif text-xl text-foreground">No books match this view</p>
          <p className="text-xs text-muted-foreground">
            Try switching filter, clearing your search query, or uploading a new PDF.
          </p>
          {onUploadBook && (
            <button
              type="button"
              onClick={onUploadBook}
              className="mt-1 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-xs font-medium text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              <span>Upload a Book</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {books.map((book) => {
            const isBookPlaying = isPlaying && activeBookId === book.id;
            const isFav = favouriteBookIds.includes(book.id);

            return (
              <article
                key={book.id}
                className="group flex flex-col rounded-2xl border border-border/70 bg-card/85 p-3 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-md"
              >
                <div className="relative mb-2.5 aspect-[3/4] w-full overflow-hidden rounded-xl border border-border/40 bg-muted">
                  <button
                    type="button"
                    onClick={() => onOpenBook(book)}
                    className="block h-full w-full text-left focus-visible:outline-none"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={book.coverUrl}
                      alt={`${book.title} by ${book.author}`}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFavourite(book.id)}
                    aria-label={isFav ? `Unfavourite ${book.title}` : `Favourite ${book.title}`}
                    className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-card/85 text-foreground backdrop-blur-xs transition-colors hover:bg-card"
                  >
                    <Heart
                      className={cn(
                        "h-3.5 w-3.5",
                        isFav ? "fill-primary text-primary" : "text-foreground/75"
                      )}
                      strokeWidth={1.75}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onTogglePlay(book)}
                    aria-label={isBookPlaying ? `Pause ${book.title}` : `Play ${book.title}`}
                    className="absolute bottom-2 right-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform hover:scale-105 hover:bg-[var(--reamora-accent-hover)]"
                  >
                    {isBookPlaying ? (
                      <Pause className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenBook(book)}
                  title={book.title}
                  className="min-w-0 text-left focus-visible:outline-none"
                >
                  <h3 className="line-clamp-2 font-serif text-[15px] font-medium leading-snug text-foreground group-hover:text-primary">
                    {book.title}
                  </h3>
                  {book.author && (
                    <p className="truncate text-[11.5px] text-muted-foreground">{book.author}</p>
                  )}
                </button>

                <div className="mt-auto pt-2">
                  <ProgressBar
                    value={book.progressPercentage}
                    label={`${book.title} progress`}
                  />
                </div>
              </article>
            );
          })}

          {onUploadBook && (
            <button
              type="button"
              onClick={onUploadBook}
              className="group flex min-h-[220px] flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-border bg-card/50 p-4 text-center transition-colors hover:border-primary/50 hover:bg-card/85"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-background text-primary transition-transform group-hover:scale-105">
                <CloudUpload className="h-5 w-5" />
              </div>
              <div className="space-y-0.5">
                <p className="font-serif text-base font-medium text-foreground">Add a Book</p>
                <p className="text-[11px] text-muted-foreground">PDF, EPUB, and TXT supported</p>
              </div>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
