"use client";

import { ArrowRight } from "lucide-react";
import { BookCard } from "./BookCard";
import type { DashboardBookItem } from "../mocks/dashboard.mock";

interface RecentlyUploadedProps {
  books: DashboardBookItem[];
  activeBookId: string | null;
  isPlaying: boolean;
  onTogglePlay: (book: DashboardBookItem) => void;
  onOpenBook: (book: DashboardBookItem) => void;
  onViewAll: () => void;
}

export function RecentlyUploaded({
  books,
  activeBookId,
  isPlaying,
  onTogglePlay,
  onOpenBook,
  onViewAll,
}: RecentlyUploadedProps) {
  return (
    <section aria-label="Recently uploaded books" className="space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-serif text-2xl font-medium tracking-[-0.01em] text-foreground sm:text-[27px]">
          Recently Uploaded Books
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

      {books.length === 0 ? (
        <div className="rounded-xl border border-border bg-card px-6 py-10 text-center">
          <p className="font-serif text-lg text-foreground">No matching books found</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Try clearing your search or upload a new PDF to your library.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {books.map((book) => (
            <BookCard
              key={book.id}
              book={book}
              isPlaying={isPlaying && activeBookId === book.id}
              onTogglePlay={onTogglePlay}
              onOpenBook={onOpenBook}
            />
          ))}
        </div>
      )}
    </section>
  );
}
