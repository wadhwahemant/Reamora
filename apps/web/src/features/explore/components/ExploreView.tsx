"use client";

import { ArrowRight, BookOpen, CloudUpload, FolderOpen, Heart, Pause, Play } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout";
import { GenreFilter } from "@/components/shared/GenreFilter";
import { ROUTES } from "@/constants";
import { useLibraryStore, usePlayerStore, type AppBook } from "@/stores";

const EXPLORE_GENRES = [
  "All",
  "Fiction",
  "Self-Help",
  "Science",
  "History",
  "Fantasy",
  "Non-Fiction",
] as const;

type ExploreGenre = (typeof EXPLORE_GENRES)[number];

export function ExploreView() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedGenre, setSelectedGenre] = useState<ExploreGenre>("All");

  const {
    books,
    favouriteBookIds,
    toggleFavouriteBook,
    setUploadDialogOpen,
  } = useLibraryStore();
  const { activeBookId, isPlaying, setActiveBook, togglePlay, setIsPlaying } = usePlayerStore();

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((book) => {
      const matchesGenre =
        selectedGenre === "All" ||
        book.genre.toLowerCase() === selectedGenre.toLowerCase();
      const matchesSearch =
        !q ||
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        book.genre.toLowerCase().includes(q);
      return matchesGenre && matchesSearch;
    });
  }, [books, searchQuery, selectedGenre]);

  const userUploadedBooks = useMemo(
    () => books.filter((b) => b.genre === "Uploaded"),
    [books]
  );

  const handleTogglePlay = (book: AppBook) => {
    if (activeBookId === book.id) {
      togglePlay();
    } else {
      setActiveBook(book.id, book.chapterLabel);
      setIsPlaying(true);
      toast.message(`Playing "${book.title}" — ${book.chapterLabel}`);
    }
  };

  return (
    <AppShell searchQuery={searchQuery} onSearchChange={setSearchQuery}>
      <div className="space-y-6">
        {/* Editorial Page Header */}
        <section className="relative overflow-hidden rounded-2xl border border-border/70 bg-gradient-to-br from-card/90 via-card/75 to-primary/10 p-6 backdrop-blur-md shadow-[0_12px_36px_rgba(24,13,34,0.06)]">
          <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-primary">
                Curated Discovery
              </p>
              <h1 className="font-serif text-3xl font-medium tracking-[-0.015em] text-foreground sm:text-[36px]">
                Explore Books
              </h1>
              <p className="font-serif text-base italic text-muted-foreground sm:text-[18px]">
                Discover new worlds, one listen at a time.
              </p>
            </div>
            <span className="rounded-full border border-border/70 bg-background/70 px-3.5 py-1 text-xs font-medium text-muted-foreground backdrop-blur-sm">
              {filteredBooks.length} {filteredBooks.length === 1 ? "title" : "titles"}
            </span>
          </div>
        </section>

        {/* Genre Filters + Upload CTA */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <GenreFilter
            options={EXPLORE_GENRES}
            selected={selectedGenre}
            onSelect={setSelectedGenre}
            variant="dark"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={ROUTES.E_COLLECTION}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-[13px] font-medium text-foreground transition-colors hover:bg-muted"
            >
              <FolderOpen className="h-4 w-4 text-primary" strokeWidth={1.8} />
              <span>E-Collection</span>
            </Link>

            <button
              type="button"
              onClick={() => setUploadDialogOpen(true)}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-[13px] font-medium text-primary-foreground transition-colors hover:bg-[var(--reamora-accent-hover)]"
            >
              <CloudUpload className="h-4 w-4" strokeWidth={1.8} />
              <span>Upload a Book</span>
            </button>
          </div>
        </div>

        {/* Popular Picks */}
        <section aria-label="Popular Picks" className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-2xl font-medium text-foreground">Popular Picks</h2>
            <button
              type="button"
              onClick={() => {
                setSelectedGenre("All");
                setSearchQuery("");
              }}
              className="group inline-flex items-center gap-1.5 text-[12.5px] font-medium text-foreground/80 hover:text-primary"
            >
              <span>See all</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>

          {filteredBooks.length === 0 ? (
            <div className="rounded-xl border border-border bg-card px-6 py-10 text-center">
              <p className="font-serif text-lg text-foreground">No books match your filters</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try switching genre or clearing your search query.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
              {filteredBooks.map((book) => {
                const isBookPlaying = isPlaying && activeBookId === book.id;
                const isFav = favouriteBookIds.includes(book.id);

                return (
                  <article
                    key={book.id}
                    className="group flex flex-col rounded-2xl border border-border/70 bg-card/85 p-3.5 backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_14px_30px_rgba(24,13,34,0.1)]"
                  >
                    <div className="relative mb-3 aspect-[3/4] overflow-hidden rounded-xl border border-border/50 bg-muted shadow-xs">
                      <Link href={ROUTES.PLAYER(book.id)} className="block h-full w-full">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={book.coverUrl}
                          alt={`${book.title} by ${book.author}`}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      </Link>
                      <button
                        type="button"
                        onClick={() => toggleFavouriteBook(book.id)}
                        aria-label={isFav ? `Remove ${book.title} from favourites` : `Favourite ${book.title}`}
                        className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-card/85 text-foreground backdrop-blur-xs transition-colors hover:bg-card"
                      >
                        <Heart
                          className={`h-3.5 w-3.5 ${isFav ? "fill-primary text-primary" : "text-foreground/70"}`}
                        />
                      </button>
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <Link href={ROUTES.PLAYER(book.id)} className="min-w-0 flex-1">
                        <h3 className="truncate text-[13.5px] font-medium text-foreground group-hover:text-primary">
                          {book.title}
                        </h3>
                        <p className="truncate text-[11.5px] text-muted-foreground">{book.author}</p>
                      </Link>

                      <button
                        type="button"
                        onClick={() => handleTogglePlay(book)}
                        aria-label={isBookPlaying ? `Pause ${book.title}` : `Play ${book.title}`}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted"
                      >
                        {isBookPlaying ? (
                          <Pause className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* My Uploads */}
        <section aria-label="My Uploads" className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-2xl font-medium text-foreground">My Uploads</h2>
            <button
              type="button"
              onClick={() => setUploadDialogOpen(true)}
              className="group inline-flex items-center gap-1.5 text-[12.5px] font-medium text-foreground/80 hover:text-primary"
            >
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>

          {userUploadedBooks.length === 0 ? (
            <div className="flex w-full items-center gap-4 rounded-2xl border border-border/70 bg-card/85 px-6 py-6 backdrop-blur-md">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-background/80 text-primary">
                <BookOpen className="h-5 w-5" strokeWidth={1.6} />
              </div>
              <div>
                <p className="font-serif text-base font-medium text-foreground">
                  You haven&apos;t uploaded any books yet.
                </p>
                <p className="text-xs text-muted-foreground">
                  Upload a PDF to start listening.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
              {userUploadedBooks.map((book) => {
                const isBookPlaying = isPlaying && activeBookId === book.id;
                return (
                  <article
                    key={book.id}
                    className="group flex flex-col rounded-2xl border border-border/70 bg-card/85 p-3.5 backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_14px_30px_rgba(24,13,34,0.1)]"
                  >
                    <Link
                      href={ROUTES.PLAYER(book.id)}
                      className="mb-3 block aspect-[3/4] overflow-hidden rounded-xl border border-border/50 bg-muted shadow-xs"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={book.coverUrl}
                        alt={book.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                    </Link>
                    <div className="flex items-start justify-between gap-2">
                      <Link href={ROUTES.PLAYER(book.id)} className="min-w-0 flex-1">
                        <h3 className="truncate text-[13.5px] font-medium text-foreground group-hover:text-primary">
                          {book.title}
                        </h3>
                        <p className="truncate text-[11.5px] text-muted-foreground">{book.author}</p>
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleTogglePlay(book)}
                        aria-label={isBookPlaying ? `Pause ${book.title}` : `Play ${book.title}`}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground hover:bg-muted"
                      >
                        {isBookPlaying ? (
                          <Pause className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
