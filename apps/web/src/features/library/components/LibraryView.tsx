"use client";

import { Heart, Loader2, MoreHorizontal, Pause, Pencil, Play, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout";
import { BookCoverImage } from "@/components/shared/BookCoverImage";
import { ProgressBar } from "@/components/shared/ProgressBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ROUTES } from "@/constants";
import { services } from "@/services";
import type { BookTranslationVersionSummary } from "@/services/rest/translation.rest";
import { useAuthStore, useLibraryStore, usePlayerStore, type AppBook, type Playlist } from "@/stores";
import { PlaylistCard } from "./PlaylistCard";
import { PlaylistDialog, type PlaylistDialogSubmitPayload } from "./PlaylistDialog";
import { SaveToCollectionDialog, type SaveToCollectionBook } from "./SaveToCollectionDialog";

export function LibraryView() {
  const [searchQuery, setSearchQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState<Playlist | null>(null);
  const [isSavingCollection, setIsSavingCollection] = useState(false);
  const [bookPendingDelete, setBookPendingDelete] = useState<AppBook | null>(null);
  const [saveDialogBook, setSaveDialogBook] = useState<SaveToCollectionBook | null>(null);
  const [isDeletingBook, setIsDeletingBook] = useState(false);
  const [versionsByBookId, setVersionsByBookId] = useState<
    Record<string, BookTranslationVersionSummary[]>
  >({});
  const [bookPendingEdit, setBookPendingEdit] = useState<AppBook | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  const [isSavingMetadata, setIsSavingMetadata] = useState(false);

  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const hasCheckedSession = useAuthStore((s) => s.hasCheckedSession);
  const isAdmin = user?.role === "ADMIN";

  const {
    books,
    playlists,
    collectionsLoading,
    collectionsError,
    favouriteBookIds,
    toggleFavouriteBook,
    toggleFavouritePlaylist,
    upsertCollection,
    removeCollection,
    syncCollectionsFromServer,
    setCollectionsLoading,
    setCollectionsError,
    updateBookDetails,
    removeBook,
  } = useLibraryStore();

  const { activeBookId, isPlaying, setActiveBook, togglePlay, setIsPlaying } = usePlayerStore();

  useEffect(() => {
    if (!hasCheckedSession || !isAuthenticated || !user?.id) return;
    let active = true;
    setCollectionsLoading(true);
    void services.collections
      .listCollections()
      .then((list) => {
        if (!active) return;
        syncCollectionsFromServer(list);
      })
      .catch((err) => {
        if (!active) return;
        setCollectionsError(
          err instanceof Error ? err.message : "Could not load collections."
        );
      });
    return () => {
      active = false;
    };
  }, [
    hasCheckedSession,
    isAuthenticated,
    user?.id,
    setCollectionsLoading,
    syncCollectionsFromServer,
    setCollectionsError,
  ]);

  useEffect(() => {
    if (!user?.id || books.length === 0) return;
    let active = true;
    void Promise.all(
      books.slice(0, 15).map(async (b) => {
        const sum = await services.translation.getBookSummary(b.id).catch(() => null);
        return [b.id, sum?.versions ?? []] as const;
      })
    ).then((entries) => {
      if (!active) return;
      const next: Record<string, BookTranslationVersionSummary[]> = {};
      for (const [id, versions] of entries) {
        if (versions.length > 0) next[id] = versions;
      }
      setVersionsByBookId(next);
    });
    return () => {
      active = false;
    };
  }, [user?.id, books]);

  const handleDeleteBookTranslation = async (bookId: string, targetLanguage: string) => {
    try {
      await services.translation.deleteBookTranslation(bookId, targetLanguage);
      setVersionsByBookId((prev) => {
        const remaining = (prev[bookId] ?? []).filter(
          (v) => v.targetLanguage !== targetLanguage
        );
        return { ...prev, [bookId]: remaining };
      });
      toast.success("Removed translated version (original book kept intact).");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete translation.");
    }
  };

  const canManagePlaylist = (pl: Playlist): boolean => {
    if (pl.isAdminCurated) return isAdmin;
    if (!pl.ownerId || !user?.id) return true;
    return pl.ownerId === user.id;
  };

  const filteredPlaylists = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return playlists;
    return playlists.filter(
      (pl) =>
        pl.name.toLowerCase().includes(q) ||
        pl.description.toLowerCase().includes(q)
    );
  }, [playlists, searchQuery]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return books;
    return books.filter(
      (b) => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)
    );
  }, [books, searchQuery]);

  const favouritePlaylists = useMemo(
    () => filteredPlaylists.filter((pl) => pl.isFavourite),
    [filteredPlaylists]
  );

  const favouriteBooks = useMemo(
    () => filteredBooks.filter((b) => favouriteBookIds.includes(b.id)),
    [filteredBooks, favouriteBookIds]
  );

  const handlePlayBook = (book: AppBook) => {
    if (activeBookId === book.id) {
      togglePlay();
    } else {
      setActiveBook(book.id, book.chapterLabel);
      setIsPlaying(true);
      toast.message(`Playing "${book.title}" — ${book.chapterLabel}`);
    }
  };

  const handlePlayPlaylist = (playlist: Playlist) => {
    const firstBookId = playlist.bookIds[0];
    const firstBook = books.find((b) => b.id === firstBookId) ?? books[0];
    if (firstBook) {
      setActiveBook(firstBook.id, firstBook.chapterLabel);
      setIsPlaying(true);
      toast.message(`Playing "${playlist.name}"`, {
        description: `Starting with ${firstBook.title}`,
      });
    } else {
      toast.info("Add a book to this collection first.");
    }
  };

  const handleRefreshCollections = async () => {
    setCollectionsLoading(true);
    try {
      const list = await services.collections.listCollections();
      syncCollectionsFromServer(list);
    } catch (err) {
      setCollectionsError(err instanceof Error ? err.message : "Could not load collections.");
    }
  };

  const handleToggleCollectionFavourite = async (playlist: Playlist) => {
    const nextFav = !playlist.isFavourite;
    toggleFavouritePlaylist(playlist.id);
    try {
      await services.collections.setFavourite(playlist.id, nextFav);
      toast.success(nextFav ? "Added to favourites." : "Removed from favourites.");
    } catch (err) {
      toggleFavouritePlaylist(playlist.id);
      toast.error(err instanceof Error ? err.message : "Failed to update favourite.");
    }
  };

  const handleDeleteCollection = async (playlist: Playlist) => {
    try {
      await services.collections.deleteCollection(playlist.id);
      removeCollection(playlist.id);
      toast.success(`Deleted "${playlist.name}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete collection.");
    }
  };

  const handleAddBookToCollection = async (playlist: Playlist, book: AppBook) => {
    try {
      const updated = await services.collections.addBook(playlist.id, book.id);
      upsertCollection(updated);
      toast.success(`Added "${book.title}" to "${playlist.name}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add book to collection.");
    }
  };

  const handleDialogSubmit = async (payload: PlaylistDialogSubmitPayload) => {
    setIsSavingCollection(true);
    try {
      if (editingPlaylist) {
        const updated = await services.collections.updateCollection(editingPlaylist.id, {
          title: payload.title,
          description: payload.description || null,
          visibility: payload.visibility,
          ...(isAdmin
            ? {
                accessTier: payload.accessTier,
                isAdminCurated: payload.isAdminCurated,
              }
            : {}),
        });
        upsertCollection(updated);
        toast.success(`Updated collection "${updated.title}".`);
      } else {
        const created = await services.collections.createCollection({
          title: payload.title,
          description: payload.description || null,
          visibility: payload.visibility,
          ...(isAdmin
            ? {
                accessTier: payload.accessTier,
                isAdminCurated: payload.isAdminCurated,
              }
            : {}),
        });
        upsertCollection(created);
        toast.success(`Created collection "${created.title}".`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save collection.");
    } finally {
      setIsSavingCollection(false);
    }
  };

  const manageablePlaylists = playlists.filter(canManagePlaylist);

  const renderBookGrid = (items: AppBook[]) => (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
      {items.map((book) => {
        const isBookPlaying = isPlaying && activeBookId === book.id;
        const isFav = favouriteBookIds.includes(book.id);

        return (
          <article
            key={book.id}
            className="group flex flex-col rounded-2xl border border-border/70 bg-card/85 p-3.5 backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[0_14px_30px_rgba(24,13,34,0.1)]"
          >
            <div className="relative mb-3 aspect-[2/3] w-full overflow-hidden rounded-xl border border-border/50 bg-muted shadow-xs">
              <Link href={ROUTES.PLAYER(book.id)} className="block h-full w-full">
                <BookCoverImage
                  src={book.coverUrl}
                  title={book.title}
                  author={book.author}
                  alt={`${book.title} by ${book.author}`}
                  className="transition-transform duration-300 group-hover:scale-[1.02]"
                />
              </Link>
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label={`More options for ${book.title}`}
                  className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-xs hover:bg-black/55"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48 bg-card">
                  <DropdownMenuItem
                    onClick={() => toggleFavouriteBook(book.id)}
                    className="cursor-pointer"
                  >
                    <Heart className="mr-2 h-3.5 w-3.5" />
                    <span>{isFav ? "Remove from Favorites" : "Add to Favorites"}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      setSaveDialogBook({
                        id: book.id,
                        title: book.title,
                        author: book.author,
                        coverUrl: book.coverUrl,
                        genre: book.genre,
                        durationSeconds: book.durationSeconds,
                        inMyLibrary: true,
                        isCatalogueBook: false,
                      })
                    }
                    className="cursor-pointer"
                  >
                    <Plus className="mr-2 h-3.5 w-3.5" />
                    <span>Save to Collection...</span>
                  </DropdownMenuItem>
                  {manageablePlaylists.length > 0 && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuGroup>
                        <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">
                          Add to collection
                        </DropdownMenuLabel>
                        {manageablePlaylists.slice(0, 5).map((pl) => (
                          <DropdownMenuItem
                            key={pl.id}
                            onClick={() => void handleAddBookToCollection(pl, book)}
                            className="cursor-pointer"
                          >
                            <Plus className="mr-2 h-3.5 w-3.5" />
                            <span className="truncate">{pl.name}</span>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuGroup>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => {
                      setBookPendingEdit(book);
                      setEditTitle(book.title);
                      setEditAuthor(book.author || "");
                    }}
                    className="cursor-pointer"
                  >
                    <Pencil className="mr-2 h-3.5 w-3.5" />
                    <span>Edit Details</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setBookPendingDelete(book)}
                    className="cursor-pointer text-destructive focus:text-destructive"
                  >
                    <Trash2 className="mr-2 h-3.5 w-3.5" />
                    <span>Delete Book</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div className="mb-2.5 flex flex-1 items-start justify-between gap-2">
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
                onClick={() => handlePlayBook(book)}
                aria-label={isBookPlaying ? `Pause ${book.title}` : `Play ${book.title}`}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-background/80 text-foreground hover:bg-muted"
              >
                {isBookPlaying ? (
                  <Pause className="h-3 w-3 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-3 w-3 fill-current" />
                )}
              </button>
            </div>

            <ProgressBar value={book.progressPercentage} label={`${book.title} progress`} />

            {versionsByBookId[book.id] && versionsByBookId[book.id].length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1">
                <Link
                  href={ROUTES.PLAYER(book.id)}
                  className="rounded-full border border-border bg-background/80 px-2 py-0.5 text-[10px] font-medium text-foreground hover:bg-muted"
                >
                  Original
                </Link>
                {versionsByBookId[book.id].map((v) => (
                  <span
                    key={v.targetLanguage}
                    className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary"
                  >
                    <Link
                      href={`${ROUTES.PLAYER(book.id)}?lang=${encodeURIComponent(v.targetLanguage)}`}
                      className="hover:underline"
                    >
                      {v.languageName} · {v.status === "COMPLETED" ? "Ready" : `${v.progressPercentage}%`}
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleDeleteBookTranslation(book.id, v.targetLanguage)}
                      aria-label={`Delete ${v.languageName} translation for ${book.title}`}
                      className="rounded-full hover:text-destructive"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );

  return (
    <AppShell searchQuery={searchQuery} onSearchChange={setSearchQuery}>
      <div className="space-y-6 pt-1">
        {/* Editorial Header */}
        <section className="relative overflow-hidden rounded-2xl border border-border/70 bg-gradient-to-br from-card/90 via-card/75 to-primary/10 p-6 backdrop-blur-md shadow-[0_12px_36px_rgba(24,13,34,0.06)]">
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-primary">
              Personal Shelf
            </p>
            <h1 className="font-serif text-3xl font-medium tracking-[-0.015em] text-foreground sm:text-[36px]">
              Your Library
            </h1>
            <p className="font-serif text-base italic text-muted-foreground sm:text-[18px]">
              A world of stories, at your fingertips.
            </p>
          </div>
        </section>

        {/* Tabs & New Collection */}
        <Tabs defaultValue="playlists" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/80 pb-2">
            <TabsList className="h-auto gap-6 bg-transparent p-0">
              <TabsTrigger
                value="playlists"
                className="rounded-none border-b-2 border-transparent bg-transparent px-0 pb-2 text-[14px] font-medium text-muted-foreground shadow-none data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                Collections
              </TabsTrigger>
              <TabsTrigger
                value="books"
                className="rounded-none border-b-2 border-transparent bg-transparent px-0 pb-2 text-[14px] font-medium text-muted-foreground shadow-none data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                Books
              </TabsTrigger>
              <TabsTrigger
                value="favorites"
                className="rounded-none border-b-2 border-transparent bg-transparent px-0 pb-2 text-[14px] font-medium text-muted-foreground shadow-none data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                Favorites
              </TabsTrigger>
            </TabsList>

            <button
              type="button"
              onClick={() => {
                setEditingPlaylist(null);
                setDialogOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-1.5 text-[13px] font-medium text-foreground transition-colors hover:bg-muted"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Collection</span>
            </button>
          </div>

          <TabsContent value="playlists" className="mt-0">
            {collectionsLoading || !hasCheckedSession ? (
              <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-6 py-12 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>Loading collections...</span>
              </div>
            ) : collectionsError ? (
              <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-10 text-center">
                <p className="font-serif text-lg text-foreground">Could not load collections</p>
                <p className="mt-1 text-sm text-muted-foreground">{collectionsError}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleRefreshCollections()}
                  className="mt-4 rounded-full"
                >
                  Retry
                </Button>
              </div>
            ) : filteredPlaylists.length === 0 ? (
              <div className="rounded-xl border border-border bg-card px-6 py-10 text-center">
                <p className="font-serif text-lg text-foreground">No collections found</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Create a new collection to organise your listening library.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {filteredPlaylists.map((playlist) => (
                  <PlaylistCard
                    key={playlist.id}
                    playlist={playlist}
                    canManage={canManagePlaylist(playlist)}
                    onPlay={handlePlayPlaylist}
                    onRename={(pl) => {
                      setEditingPlaylist(pl);
                      setDialogOpen(true);
                    }}
                    onToggleFavourite={() => void handleToggleCollectionFavourite(playlist)}
                    onDelete={(pl) => void handleDeleteCollection(pl)}
                  />
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="books" className="mt-0">
            {filteredBooks.length === 0 ? (
              <div className="rounded-xl border border-border bg-card px-6 py-10 text-center">
                <p className="font-serif text-lg text-foreground">No books found</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Upload a PDF, EPUB, or TXT book to start building your library.
                </p>
              </div>
            ) : (
              renderBookGrid(filteredBooks)
            )}
          </TabsContent>

          <TabsContent value="favorites" className="mt-0 space-y-8">
            <div className="space-y-3">
              <h2 className="font-serif text-xl font-medium text-foreground">
                Favourite Collections
              </h2>
              {favouritePlaylists.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No favourite collections yet. Mark any collection from its menu.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {favouritePlaylists.map((playlist) => (
                    <PlaylistCard
                      key={playlist.id}
                      playlist={playlist}
                      canManage={canManagePlaylist(playlist)}
                      onPlay={handlePlayPlaylist}
                      onRename={(pl) => {
                        setEditingPlaylist(pl);
                        setDialogOpen(true);
                      }}
                      onToggleFavourite={() => void handleToggleCollectionFavourite(playlist)}
                      onDelete={(pl) => void handleDeleteCollection(pl)}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <h2 className="font-serif text-xl font-medium text-foreground">Favourite Books</h2>
              {favouriteBooks.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No favourite books yet. Tap the heart icon on any book.
                </p>
              ) : (
                renderBookGrid(favouriteBooks)
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <PlaylistDialog
        key={editingPlaylist?.id ?? "new"}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        mode={editingPlaylist ? "edit" : "create"}
        isAdmin={isAdmin}
        initialName={editingPlaylist?.name ?? ""}
        initialDescription={editingPlaylist?.description ?? ""}
        initialVisibility={editingPlaylist?.visibility ?? "PRIVATE"}
        initialAccessTier={editingPlaylist?.accessTier ?? "FREE"}
        initialIsAdminCurated={editingPlaylist?.isAdminCurated ?? false}
        isSubmitting={isSavingCollection}
        onSubmit={handleDialogSubmit}
      />

      <Dialog
        open={Boolean(bookPendingDelete)}
        onOpenChange={(open) => {
          if (!open && !isDeletingBook) setBookPendingDelete(null);
        }}
      >
        <DialogContent className="border-border bg-card sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl font-medium">Delete Book</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Remove &ldquo;{bookPendingDelete?.title}&rdquo; and its cached audio files from your
              Reamora library? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isDeletingBook}
              onClick={() => setBookPendingDelete(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeletingBook}
              onClick={async () => {
                if (!bookPendingDelete) return;
                setIsDeletingBook(true);
                try {
                  await services.library.deleteBook(bookPendingDelete.id);
                  removeBook(bookPendingDelete.id);
                  toast.success(`Deleted "${bookPendingDelete.title}".`);
                  setBookPendingDelete(null);
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Failed to delete book.");
                } finally {
                  setIsDeletingBook(false);
                }
              }}
            >
              {isDeletingBook ? "Deleting..." : "Delete Book"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(bookPendingEdit)}
        onOpenChange={(open) => {
          if (!open && !isSavingMetadata) setBookPendingEdit(null);
        }}
      >
        <DialogContent className="border-border bg-card sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl font-medium">Edit Book Details</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Update the display title or author name shown in your library.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1">
              <label htmlFor="edit-book-title" className="text-xs font-medium text-foreground">
                Title
              </label>
              <Input
                id="edit-book-title"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                disabled={isSavingMetadata}
                className="bg-background"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="edit-book-author" className="text-xs font-medium text-foreground">
                Author
              </label>
              <Input
                id="edit-book-author"
                value={editAuthor}
                onChange={(e) => setEditAuthor(e.target.value)}
                placeholder="Optional author name"
                disabled={isSavingMetadata}
                className="bg-background"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSavingMetadata}
              onClick={() => setBookPendingEdit(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isSavingMetadata || !editTitle.trim()}
              onClick={async () => {
                if (!bookPendingEdit || !editTitle.trim()) return;
                setIsSavingMetadata(true);
                try {
                  const updated = await services.library.updateBookMetadata(bookPendingEdit.id, {
                    title: editTitle.trim(),
                    author: editAuthor.trim() || null,
                  });
                  updateBookDetails(bookPendingEdit.id, {
                    title: updated.title,
                    author: updated.author ?? "",
                    ...(updated.coverUrl ? { coverUrl: updated.coverUrl } : {}),
                  });
                  toast.success("Book details updated.");
                  setBookPendingEdit(null);
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Failed to update book details.");
                } finally {
                  setIsSavingMetadata(false);
                }
              }}
            >
              {isSavingMetadata ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SaveToCollectionDialog
        open={Boolean(saveDialogBook)}
        onOpenChange={(open) => {
          if (!open) setSaveDialogBook(null);
        }}
        book={saveDialogBook}
      />
    </AppShell>
  );
}
