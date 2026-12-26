"use client";

import {
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  CloudUpload,
  FolderOpen,
  Heart,
  Loader2,
  Pause,
  Play,
  Star,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout";
import { GenreFilter } from "@/components/shared/GenreFilter";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ROUTES } from "@/constants";
import { services } from "@/services";
import type { CatalogueBookItem, PublicCatalogueResponse } from "@/services/rest/catalogue.rest";
import { useLibraryStore, usePlayerStore, type AppBook } from "@/stores";

const EXPLORE_GENRES = [
  "All",
  "Classic Literature",
  "Fiction",
  "Self-Help",
  "Science",
  "History",
  "Fantasy",
  "Non-Fiction",
] as const;

type ExploreGenre = string;

export function ExploreView() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedGenre, setSelectedGenre] = useState<ExploreGenre>("All");
  const [catalogue, setCatalogue] = useState<PublicCatalogueResponse | null>(null);
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [selectedCatalogueBook, setSelectedCatalogueBook] =
    useState<CatalogueBookItem | null>(null);
  const [togglingLibraryId, setTogglingLibraryId] = useState<string | null>(null);

  const {
    books,
    favouriteBookIds,
    toggleFavouriteBook,
    setUploadDialogOpen,
    addUploadedBook,
  } = useLibraryStore();
  const { activeBookId, isPlaying, setActiveBook, togglePlay, setIsPlaying } = usePlayerStore();

  const loadCatalogue = useCallback(async () => {
    setCatalogueLoading(true);
    try {
      const res = await services.catalogue.listPublicCatalogue();
      setCatalogue(res);
    } catch {
      // Keep personal/library books visible even if catalogue endpoint is offline
    } finally {
      setCatalogueLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadCatalogue());
  }, [loadCatalogue]);

  const genreOptions = useMemo(() => {
    const merged = new Set<string>(EXPLORE_GENRES);
    for (const g of catalogue?.genres ?? []) {
      merged.add(g);
    }
    return Array.from(merged);
  }, [catalogue?.genres]);

  const filteredCatalogueBooks = useMemo(() => {
    const list = catalogue?.books ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((book) => {
      const matchesGenre =
        selectedGenre === "All" ||
        (book.genre ?? "").toLowerCase() === selectedGenre.toLowerCase();
      const matchesSearch =
        !q ||
        book.title.toLowerCase().includes(q) ||
        (book.author ?? "").toLowerCase().includes(q) ||
        (book.genre ?? "").toLowerCase().includes(q);
      return matchesGenre && matchesSearch;
    });
  }, [catalogue?.books, searchQuery, selectedGenre]);

  const featuredCatalogueBooks = useMemo(
    () => filteredCatalogueBooks.filter((b) => b.isFeatured).slice(0, 5),
    [filteredCatalogueBooks]
  );

  const popularCatalogueBooks = useMemo(
    () =>
      [...filteredCatalogueBooks]
        .filter((b) => b.readerCount > 0)
        .sort((a, b) => b.readerCount - a.readerCount)
        .slice(0, 5),
    [filteredCatalogueBooks]
  );

  const handleToggleCatalogueLibrary = async (book: CatalogueBookItem) => {
    setTogglingLibraryId(book.id);
    try {
      if (book.inMyLibrary) {
        await services.catalogue.removeFromLibrary(book.id);
        toast.success(`Removed "${book.title}" from My Library.`);
      } else {
        await services.catalogue.addToLibrary(book.id);
        addUploadedBook({
          id: book.id,
          title: book.title,
          author: book.author || "Reamora Catalogue",
          genre: book.genre || "Classic Literature",
          coverUrl: book.coverUrl || "/images/covers/atomic-habits.svg",
          progressPercentage: 0,
          chapterLabel: "Chapter 1",
          durationSeconds: Math.max(300, book.segmentCount * 18),
          processingStatus: "READY",
        });
        toast.success(`Added "${book.title}" to My Library.`);
      }

      setCatalogue((prev) => {
        if (!prev) return prev;
        const patch = (item: CatalogueBookItem) =>
          item.id === book.id ? { ...item, inMyLibrary: !book.inMyLibrary } : item;
        return {
          ...prev,
          books: prev.books.map(patch),
          featured: prev.featured.map(patch),
          recent: prev.recent.map(patch),
          popular: prev.popular.map(patch),
        };
      });
      setSelectedCatalogueBook((prev) =>
        prev && prev.id === book.id ? { ...prev, inMyLibrary: !book.inMyLibrary } : prev
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update library.");
    } finally {
      setTogglingLibraryId(null);
    }
  };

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
            options={genreOptions}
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

        {/* Public Reamora Catalogue */}
        <section aria-label="Reamora Public Catalogue" className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-2xl font-medium text-foreground">
              Reamora Catalogue
            </h2>
            <span className="text-xs text-muted-foreground">
              {filteredCatalogueBooks.length}{" "}
              {filteredCatalogueBooks.length === 1 ? "published book" : "published books"}
            </span>
          </div>

          {catalogueLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-card/85 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>Loading curated catalogue...</span>
            </div>
          ) : filteredCatalogueBooks.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card/85 px-6 py-8 text-center">
              <p className="font-serif text-lg text-foreground">No published catalogue books match</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Try another genre or search term.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {featuredCatalogueBooks.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    <span>Featured Classics</span>
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                    {featuredCatalogueBooks.map((book) => (
                      <article
                        key={`feat-${book.id}`}
                        className="group flex flex-col rounded-2xl border border-primary/25 bg-card/90 p-3.5 backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-[0_14px_30px_rgba(24,13,34,0.1)]"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedCatalogueBook(book)}
                          className="relative mb-3 block aspect-[3/4] w-full overflow-hidden rounded-xl border border-border/50 bg-muted text-left shadow-xs"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={book.coverUrl || "/images/covers/atomic-habits.svg"}
                            alt={`${book.title} by ${book.author ?? "Unknown"}`}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedCatalogueBook(book)}
                          className="min-w-0 text-left"
                        >
                          <h4 className="line-clamp-2 text-[13.5px] font-medium leading-snug text-foreground group-hover:text-primary">
                            {book.title}
                          </h4>
                          {book.author && (
                            <p className="truncate text-[11.5px] text-muted-foreground">
                              {book.author}
                            </p>
                          )}
                        </button>
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <Link
                            href={ROUTES.PLAYER(book.id)}
                            className="rounded-full bg-primary px-3 py-1 text-[11px] font-medium text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
                          >
                            Read Now
                          </Link>
                          <button
                            type="button"
                            disabled={togglingLibraryId === book.id}
                            onClick={() => void handleToggleCatalogueLibrary(book)}
                            aria-label={
                              book.inMyLibrary
                                ? `Remove ${book.title} from My Library`
                                : `Add ${book.title} to My Library`
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border bg-background/80 text-foreground hover:bg-muted"
                          >
                            {book.inMyLibrary ? (
                              <BookmarkCheck className="h-3.5 w-3.5 text-primary" />
                            ) : (
                              <BookmarkPlus className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}

              {popularCatalogueBooks.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    Popular in Reamora
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                    {popularCatalogueBooks.map((book) => (
                      <article
                        key={`pop-${book.id}`}
                        className="group flex flex-col rounded-2xl border border-border/70 bg-card/85 p-3.5 backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedCatalogueBook(book)}
                          className="mb-3 block aspect-[3/4] w-full overflow-hidden rounded-xl border border-border/50 bg-muted text-left"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={book.coverUrl || "/images/covers/atomic-habits.svg"}
                            alt={book.title}
                            className="h-full w-full object-cover"
                          />
                        </button>
                        <h4 className="line-clamp-2 text-[13.5px] font-medium leading-snug text-foreground">
                          {book.title}
                        </h4>
                        <p className="truncate text-[11.5px] text-muted-foreground">
                          {book.author || "Classic Literature"}
                        </p>
                      </article>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Recently Added to Catalogue
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                  {filteredCatalogueBooks.map((book) => (
                    <article
                      key={`cat-${book.id}`}
                      className="group flex flex-col rounded-2xl border border-border/70 bg-card/85 p-3.5 backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_14px_30px_rgba(24,13,34,0.1)]"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedCatalogueBook(book)}
                        className="mb-3 block aspect-[3/4] w-full overflow-hidden rounded-xl border border-border/50 bg-muted text-left shadow-xs"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={book.coverUrl || "/images/covers/atomic-habits.svg"}
                          alt={book.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedCatalogueBook(book)}
                        className="min-w-0 text-left"
                      >
                        <h4 className="line-clamp-2 text-[13.5px] font-medium leading-snug text-foreground group-hover:text-primary">
                          {book.title}
                        </h4>
                        <p className="truncate text-[11.5px] text-muted-foreground">
                          {book.author || "Reamora Catalogue"}
                        </p>
                      </button>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <Link
                          href={ROUTES.PLAYER(book.id)}
                          className="rounded-full border border-border bg-background/80 px-3 py-1 text-[11px] font-medium text-foreground hover:bg-muted"
                        >
                          Read Now
                        </Link>
                        <button
                          type="button"
                          disabled={togglingLibraryId === book.id}
                          onClick={() => void handleToggleCatalogueLibrary(book)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                        >
                          {book.inMyLibrary ? "In Library" : "+ Add"}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>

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
                      <Link
                        href={ROUTES.PLAYER(book.id)}
                        title={book.title}
                        className="min-w-0 flex-1"
                      >
                        <h3 className="line-clamp-2 text-[13.5px] font-medium leading-snug text-foreground group-hover:text-primary">
                          {book.title}
                        </h3>
                        {book.author && (
                          <p className="truncate text-[11.5px] text-muted-foreground">{book.author}</p>
                        )}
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
                  Upload a PDF, EPUB, or TXT book to start listening.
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
                      <Link
                        href={ROUTES.PLAYER(book.id)}
                        title={book.title}
                        className="min-w-0 flex-1"
                      >
                        <h3 className="line-clamp-2 text-[13.5px] font-medium leading-snug text-foreground group-hover:text-primary">
                          {book.title}
                        </h3>
                        {book.author && (
                          <p className="truncate text-[11.5px] text-muted-foreground">{book.author}</p>
                        )}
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

      {/* Catalogue Book Detail Modal */}
      <Dialog
        open={Boolean(selectedCatalogueBook)}
        onOpenChange={(open) => !open && setSelectedCatalogueBook(null)}
      >
        <DialogContent className="border-border bg-card sm:max-w-[520px]">
          {selectedCatalogueBook && (
            <>
              <DialogHeader>
                <DialogTitle className="font-serif text-2xl font-medium">
                  {selectedCatalogueBook.title}
                </DialogTitle>
                <DialogDescription>
                  {selectedCatalogueBook.author || "Unknown Author"} ·{" "}
                  {selectedCatalogueBook.genre || "Classic Literature"}
                </DialogDescription>
              </DialogHeader>

              <div className="flex flex-col gap-4 py-2 sm:flex-row">
                <div className="h-44 w-32 shrink-0 overflow-hidden rounded-xl border border-border bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selectedCatalogueBook.coverUrl || "/images/covers/atomic-habits.svg"}
                    alt={selectedCatalogueBook.title}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-2 text-xs text-muted-foreground">
                  {selectedCatalogueBook.description && (
                    <p className="leading-relaxed text-foreground">
                      {selectedCatalogueBook.description}
                    </p>
                  )}
                  <p>
                    {selectedCatalogueBook.chapterCount} chapters ·{" "}
                    {selectedCatalogueBook.segmentCount} readable segments ·{" "}
                    {selectedCatalogueBook.format}
                  </p>
                  {selectedCatalogueBook.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {selectedCatalogueBook.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-secondary px-2 py-0.5 text-[10.5px] text-foreground"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                  {selectedCatalogueBook.licenseInfo && (
                    <p className="text-[11px] italic">
                      {selectedCatalogueBook.sourceName
                        ? `${selectedCatalogueBook.sourceName} — `
                        : ""}
                      {selectedCatalogueBook.licenseInfo}
                    </p>
                  )}
                </div>
              </div>

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={togglingLibraryId === selectedCatalogueBook.id}
                  onClick={() => void handleToggleCatalogueLibrary(selectedCatalogueBook)}
                >
                  {selectedCatalogueBook.inMyLibrary ? "In My Library" : "Add to My Library"}
                </Button>
                <Link
                  href={ROUTES.PLAYER(selectedCatalogueBook.id)}
                  className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
                >
                  Read Now
                </Link>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
