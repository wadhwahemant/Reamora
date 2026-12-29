"use client";

import {
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  CloudUpload,
  Loader2,
  Star,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/layout";
import { BookCoverImage } from "@/components/shared/BookCoverImage";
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
import { SaveToCollectionDialog, type SaveToCollectionBook } from "@/features/library/components/SaveToCollectionDialog";
import { services } from "@/services";
import type { CatalogueBookItem } from "@/services/rest/catalogue.rest";
import { useAuthStore, useLibraryStore, type AppBook } from "@/stores";

const TAG_TO_GENRE_ALIASES: Record<string, string> = {
  classic: "Classic Literature",
  "classic-literature": "Classic Literature",
  "classic literature": "Classic Literature",
  fantasy: "Fantasy",
  mystery: "Mystery",
  detective: "Mystery",
  gothic: "Gothic & Horror",
  horror: "Gothic & Horror",
  "gothic-horror": "Gothic & Horror",
  "gothic & horror": "Gothic & Horror",
  "sci-fi": "Science Fiction",
  "science-fiction": "Science Fiction",
  "science fiction": "Science Fiction",
  adventure: "Adventure",
};

function getCatalogueBookGenres(
  book: Pick<CatalogueBookItem, "genre" | "tags">,
  availableGenres?: ReadonlySet<string>
): string[] {
  const genres = new Set<string>();
  const primary = book.genre?.trim();
  if (primary) {
    genres.add(primary);
  }
  for (const rawTag of book.tags ?? []) {
    const mapped = TAG_TO_GENRE_ALIASES[rawTag.trim().toLowerCase()];
    if (mapped && (!availableGenres || availableGenres.has(mapped))) {
      genres.add(mapped);
    }
  }
  return Array.from(genres);
}

type ExploreGenre = string;

export function ExploreView() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedGenre, setSelectedGenre] = useState<ExploreGenre>("All");
  const {
    books,
    catalogue,
    setCatalogue,
    setUploadDialogOpen,
  } = useLibraryStore();
  const [catalogueLoading, setCatalogueLoading] = useState(() => !catalogue);
  const [catalogueError, setCatalogueError] = useState<string | null>(null);
  const [selectedCatalogueBook, setSelectedCatalogueBook] =
    useState<CatalogueBookItem | null>(null);
  const [saveDialogBook, setSaveDialogBook] = useState<SaveToCollectionBook | null>(null);
  const togglingLibraryId: string | null = null;
  const requestIdRef = useRef(0);

  const { hasCheckedSession, isAuthenticated } = useAuthStore();

  const loadCatalogue = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    const hasExisting = Boolean(useLibraryStore.getState().catalogue);
    if (!hasExisting) {
      setCatalogueLoading(true);
    }
    setCatalogueError(null);
    try {
      const res = await services.catalogue.listPublicCatalogue();
      if (reqId !== requestIdRef.current) return;
      setCatalogue(res);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      if (!useLibraryStore.getState().catalogue) {
        setCatalogueError(
          err instanceof Error ? err.message : "Could not load the Reamora catalogue."
        );
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setCatalogueLoading(false);
      }
    }
  }, [setCatalogue]);

  useEffect(() => {
    if (!hasCheckedSession || !isAuthenticated) return;
    void Promise.resolve().then(() => loadCatalogue());
  }, [hasCheckedSession, isAuthenticated, loadCatalogue]);

  const showCatalogueLoading =
    !catalogue && (!hasCheckedSession || (isAuthenticated && catalogueLoading));

  const publishedPrimaryGenres = useMemo(() => {
    const set = new Set<string>();
    for (const book of catalogue?.books ?? []) {
      const g = book.genre?.trim();
      if (g) set.add(g);
    }
    return set;
  }, [catalogue?.books]);

  const { genreOptions, genreCounts } = useMemo(() => {
    const publishedBooks = catalogue?.books ?? [];
    const counts: Record<string, number> = {
      All: publishedBooks.length,
    };
    for (const book of publishedBooks) {
      for (const g of getCatalogueBookGenres(book, publishedPrimaryGenres)) {
        counts[g] = (counts[g] ?? 0) + 1;
      }
    }
    const dynamicGenres = Object.keys(counts)
      .filter((g) => g !== "All" && counts[g] > 0)
      .sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0) || a.localeCompare(b));

    return {
      genreOptions: ["All", ...dynamicGenres],
      genreCounts: counts,
    };
  }, [catalogue?.books, publishedPrimaryGenres]);

  const activeGenre = genreOptions.includes(selectedGenre) ? selectedGenre : "All";

  const filteredCatalogueBooks = useMemo(() => {
    const list = catalogue?.books ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((book) => {
      const bookGenres = getCatalogueBookGenres(book, publishedPrimaryGenres);
      const matchesGenre =
        activeGenre === "All" ||
        bookGenres.some((g) => g.toLowerCase() === activeGenre.toLowerCase());
      const matchesSearch =
        !q ||
        book.title.toLowerCase().includes(q) ||
        (book.author ?? "").toLowerCase().includes(q) ||
        bookGenres.some((g) => g.toLowerCase().includes(q)) ||
        (book.tags ?? []).some((t) => t.toLowerCase().includes(q));
      return matchesGenre && matchesSearch;
    });
  }, [catalogue?.books, publishedPrimaryGenres, searchQuery, activeGenre]);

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

  const openSaveToCollection = (book: CatalogueBookItem) => {
    setSaveDialogBook({
      id: book.id,
      title: book.title,
      author: book.author,
      coverUrl: book.coverUrl,
      genre: book.genre || "Classic Literature",
      durationSeconds: Math.max(300, book.segmentCount * 18),
      inMyLibrary: book.inMyLibrary,
      isCatalogueBook: true,
    });
  };

  const syncCatalogueInLibraryState = (bookId: string, inMyLibrary: boolean) => {
    const prev = useLibraryStore.getState().catalogue;
    if (prev) {
      const patch = (item: CatalogueBookItem) =>
        item.id === bookId ? { ...item, inMyLibrary } : item;
      setCatalogue({
        ...prev,
        books: prev.books.map(patch),
        featured: prev.featured.map(patch),
        recent: prev.recent.map(patch),
        popular: prev.popular.map(patch),
      });
    }
    setSelectedCatalogueBook((prevSel) =>
      prevSel && prevSel.id === bookId ? { ...prevSel, inMyLibrary } : prevSel
    );
  };

  const handleToggleCatalogueLibrary = async (book: CatalogueBookItem) => {
    openSaveToCollection(book);
  };

  const catalogueById = useMemo(() => {
    const map = new Map<string, CatalogueBookItem>();
    for (const item of catalogue?.books ?? []) {
      map.set(item.id, item);
    }
    return map;
  }, [catalogue?.books]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((book) => {
      const matchedCat = catalogueById.get(book.id);
      const bookGenres = matchedCat
        ? getCatalogueBookGenres(matchedCat, publishedPrimaryGenres)
        : book.genre && book.genre !== "Uploaded"
          ? [book.genre]
          : [];
      const matchesGenre =
        activeGenre === "All" ||
        bookGenres.some((g) => g.toLowerCase() === activeGenre.toLowerCase());
      const matchesSearch =
        !q ||
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        bookGenres.some((g) => g.toLowerCase().includes(q)) ||
        (matchedCat?.tags ?? []).some((t) => t.toLowerCase().includes(q));
      return matchesGenre && matchesSearch;
    });
  }, [books, catalogueById, publishedPrimaryGenres, searchQuery, activeGenre]);

  const handleResetFilters = () => {
    setSelectedGenre("All");
    setSearchQuery("");
  };

  const hasActiveFilters = activeGenre !== "All" || searchQuery.trim().length > 0;

  const userUploadedBooks = useMemo(
    () => books.filter((b) => b.genre === "Uploaded"),
    [books]
  );

  const openSaveToCollectionForAppBook = (book: AppBook) => {
    const matchedCat = catalogue?.books.find((c) => c.id === book.id);
    if (matchedCat) {
      openSaveToCollection(matchedCat);
      return;
    }
    setSaveDialogBook({
      id: book.id,
      title: book.title,
      author: book.author || null,
      coverUrl: book.coverUrl || null,
      genre: book.genre || "Classic Literature",
      durationSeconds: book.durationSeconds || 300,
      inMyLibrary: true,
      isCatalogueBook: false,
    });
  };

  const renderUnifiedExploreCard = (params: {
    key: string;
    id: string;
    title: string;
    author: string | null;
    coverUrl: string | null;
    inMyLibrary: boolean;
    featured?: boolean;
    onInspect?: () => void;
    onSave: () => void;
  }) => (
    <article
      key={params.key}
      className={
        params.featured
          ? "group flex flex-col rounded-2xl border border-primary/25 bg-card/90 p-3.5 backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-[0_14px_30px_rgba(24,13,34,0.1)]"
          : "group flex flex-col rounded-2xl border border-border/70 bg-card/85 p-3.5 backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_14px_30px_rgba(24,13,34,0.1)]"
      }
    >
      {params.onInspect ? (
        <>
          <button
            type="button"
            onClick={params.onInspect}
            className="relative mb-3 block aspect-[2/3] w-full overflow-hidden rounded-xl border border-border/50 bg-muted text-left shadow-xs"
          >
            <BookCoverImage
              src={params.coverUrl}
              title={params.title}
              author={params.author}
              alt={`${params.title} by ${params.author ?? "Unknown"}`}
              className="transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </button>
          <button
            type="button"
            onClick={params.onInspect}
            className="min-w-0 flex-1 text-left"
          >
            <h4 className="line-clamp-2 text-[13.5px] font-medium leading-snug text-foreground group-hover:text-primary">
              {params.title}
            </h4>
            <p className="truncate text-[11.5px] text-muted-foreground">
              {params.author || "Classic Literature"}
            </p>
          </button>
        </>
      ) : (
        <>
          <Link
            href={ROUTES.PLAYER(params.id)}
            className="relative mb-3 block aspect-[2/3] w-full overflow-hidden rounded-xl border border-border/50 bg-muted text-left shadow-xs"
          >
            <BookCoverImage
              src={params.coverUrl}
              title={params.title}
              author={params.author}
              alt={`${params.title} by ${params.author ?? "Unknown"}`}
              className="transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </Link>
          <Link href={ROUTES.PLAYER(params.id)} className="min-w-0 flex-1 text-left">
            <h4 className="line-clamp-2 text-[13.5px] font-medium leading-snug text-foreground group-hover:text-primary">
              {params.title}
            </h4>
            <p className="truncate text-[11.5px] text-muted-foreground">
              {params.author || "Classic Literature"}
            </p>
          </Link>
        </>
      )}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <Link
          href={ROUTES.PLAYER(params.id)}
          onClick={(e) => e.stopPropagation()}
          className="rounded-full bg-primary px-3 py-1 text-[11px] font-medium text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
        >
          Read Now
        </Link>
        <button
          type="button"
          disabled={togglingLibraryId === params.id}
          onClick={(e) => {
            e.stopPropagation();
            params.onSave();
          }}
          aria-label={
            params.inMyLibrary
              ? `Remove ${params.title} from My Library`
              : `Add ${params.title} to My Library`
          }
          title={params.inMyLibrary ? "Saved to Library" : "Save to Library"}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-background/80 text-foreground hover:bg-muted"
        >
          {params.inMyLibrary ? (
            <BookmarkCheck className="h-3.5 w-3.5 text-primary" />
          ) : (
            <BookmarkPlus className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </article>
  );

  const renderCatalogueCard = (book: CatalogueBookItem, keyPrefix: string, featured = false) =>
    renderUnifiedExploreCard({
      key: `${keyPrefix}-${book.id}`,
      id: book.id,
      title: book.title,
      author: book.author,
      coverUrl: book.coverUrl,
      inMyLibrary: book.inMyLibrary,
      featured,
      onInspect: () => setSelectedCatalogueBook(book),
      onSave: () => void handleToggleCatalogueLibrary(book),
    });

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
              {showCatalogueLoading
                ? "Loading..."
                : `${filteredCatalogueBooks.length} ${
                    filteredCatalogueBooks.length === 1 ? "title" : "titles"
                  }`}
            </span>
          </div>
        </section>

        {/* Genre Filters + Upload CTA */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <GenreFilter
            options={genreOptions}
            selected={activeGenre}
            onSelect={setSelectedGenre}
            counts={catalogue ? genreCounts : undefined}
            variant="dark"
            scrollable
            className="min-w-0 flex-1 py-0.5"
          />

          <div className="flex shrink-0 items-center gap-2.5">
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
              {showCatalogueLoading
                ? "Loading..."
                : `${filteredCatalogueBooks.length} ${
                    filteredCatalogueBooks.length === 1 ? "published book" : "published books"
                  }`}
            </span>
          </div>

          {showCatalogueLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-card/85 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>Loading curated catalogue...</span>
            </div>
          ) : catalogueError ? (
            <div className="rounded-2xl border border-border bg-card/85 px-6 py-8 text-center">
              <p className="font-serif text-lg text-foreground">Unable to load catalogue</p>
              <p className="mt-1 text-xs text-muted-foreground">{catalogueError}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3 rounded-full"
                onClick={() => void loadCatalogue()}
              >
                Retry
              </Button>
            </div>
          ) : catalogue && catalogue.books.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card/85 px-6 py-8 text-center">
              <p className="font-serif text-lg text-foreground">No books published yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Published catalogue titles will appear here automatically.
              </p>
            </div>
          ) : filteredCatalogueBooks.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card/85 px-6 py-8 text-center">
              <p className="font-serif text-lg text-foreground">No published catalogue books match</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Try another genre or search term.
              </p>
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3 rounded-full"
                  onClick={handleResetFilters}
                >
                  Reset filters
                </Button>
              )}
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
                    {featuredCatalogueBooks.map((book) =>
                      renderCatalogueCard(book, "feat", true)
                    )}
                  </div>
                </div>
              )}

              {popularCatalogueBooks.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    Popular in Reamora
                  </h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                    {popularCatalogueBooks.map((book) =>
                      renderCatalogueCard(book, "pop")
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Recently Added to Catalogue
                </h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
                  {filteredCatalogueBooks.map((book) =>
                    renderCatalogueCard(book, "cat")
                  )}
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
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3 rounded-full"
                  onClick={handleResetFilters}
                >
                  Reset filters
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
              {filteredBooks.map((book) => {
                const matchedCat = catalogue?.books.find((c) => c.id === book.id);
                return renderUnifiedExploreCard({
                  key: `pick-${book.id}`,
                  id: book.id,
                  title: book.title,
                  author: book.author || null,
                  coverUrl: book.coverUrl,
                  inMyLibrary: matchedCat ? matchedCat.inMyLibrary : true,
                  onInspect: matchedCat ? () => setSelectedCatalogueBook(matchedCat) : undefined,
                  onSave: () => openSaveToCollectionForAppBook(book),
                });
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
              {userUploadedBooks.map((book) =>
                renderUnifiedExploreCard({
                  key: `upload-${book.id}`,
                  id: book.id,
                  title: book.title,
                  author: book.author || null,
                  coverUrl: book.coverUrl,
                  inMyLibrary: true,
                  onSave: () => openSaveToCollectionForAppBook(book),
                })
              )}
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
                <div className="aspect-[2/3] w-32 shrink-0 overflow-hidden rounded-xl border border-border bg-muted">
                  <BookCoverImage
                    src={selectedCatalogueBook.coverUrl}
                    title={selectedCatalogueBook.title}
                    author={selectedCatalogueBook.author}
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

      <SaveToCollectionDialog
        open={Boolean(saveDialogBook)}
        onOpenChange={(open) => {
          if (!open) setSaveDialogBook(null);
        }}
        book={saveDialogBook}
        onLibraryStateChange={(inMyLibrary) => {
          if (saveDialogBook) {
            syncCatalogueInLibraryState(saveDialogBook.id, inMyLibrary);
          }
        }}
      />
    </AppShell>
  );
}
