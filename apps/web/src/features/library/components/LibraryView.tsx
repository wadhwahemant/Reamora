"use client";

import { Heart, MoreHorizontal, Pause, Play, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout";
import { ProgressBar } from "@/components/shared/ProgressBar";
import { Button } from "@/components/ui/button";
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
import { useLibraryStore, usePlayerStore, type AppBook, type Playlist } from "@/stores";
import { PlaylistCard } from "./PlaylistCard";
import { PlaylistDialog } from "./PlaylistDialog";

export function LibraryView() {
  const [searchQuery, setSearchQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState<Playlist | null>(null);
  const [bookPendingDelete, setBookPendingDelete] = useState<AppBook | null>(null);
  const [isDeletingBook, setIsDeletingBook] = useState(false);

  const {
    books,
    playlists,
    favouriteBookIds,
    toggleFavouriteBook,
    toggleFavouritePlaylist,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addBookToPlaylist,
    removeBook,
  } = useLibraryStore();

  const { activeBookId, isPlaying, setActiveBook, togglePlay, setIsPlaying } = usePlayerStore();

  const filteredPlaylists = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return playlists;
    return playlists.filter((pl) => pl.name.toLowerCase().includes(q));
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
    }
  };

  const renderBookGrid = (items: AppBook[]) => (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((book) => {
        const isBookPlaying = isPlaying && activeBookId === book.id;
        const isFav = favouriteBookIds.includes(book.id);

        return (
          <article
            key={book.id}
            className="group flex flex-col rounded-xl border border-border bg-card p-3 transition-colors hover:border-foreground/25"
          >
            <div className="relative mb-3 aspect-square overflow-hidden rounded-lg border border-border/50 bg-muted">
              <Link href={ROUTES.PLAYER(book.id)} className="block h-full w-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={book.coverUrl}
                  alt={`${book.title} by ${book.author}`}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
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
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">
                      Add to playlist
                    </DropdownMenuLabel>
                    {playlists.slice(0, 5).map((pl) => (
                      <DropdownMenuItem
                        key={pl.id}
                        onClick={() => {
                          addBookToPlaylist(pl.id, book.id);
                          toast.success(`Added "${book.title}" to "${pl.name}".`);
                        }}
                        className="cursor-pointer"
                      >
                        <Plus className="mr-2 h-3.5 w-3.5" />
                        <span className="truncate">{pl.name}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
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

            <div className="mb-2.5 flex items-start justify-between gap-2">
              <Link href={ROUTES.PLAYER(book.id)} className="min-w-0 flex-1">
                <h3 className="truncate text-[14px] font-medium text-foreground group-hover:text-primary">
                  {book.title}
                </h3>
                <p className="truncate text-[12px] text-muted-foreground">{book.author}</p>
              </Link>
              <button
                type="button"
                onClick={() => handlePlayBook(book)}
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

            <ProgressBar value={book.progressPercentage} label={`${book.title} progress`} />
          </article>
        );
      })}
    </div>
  );

  return (
    <AppShell searchQuery={searchQuery} onSearchChange={setSearchQuery}>
      <div className="space-y-4 pt-1">
        {/* Compact Header */}
        <section className="space-y-0.5">
          <h1 className="font-serif text-3xl font-medium tracking-[-0.015em] text-foreground sm:text-[34px]">
            Your Library
          </h1>
          <p className="font-serif text-base italic text-primary sm:text-[18px]">
            A world of stories, at your fingertips.
          </p>
        </section>

        {/* Tabs & New Playlist */}
        <Tabs defaultValue="playlists" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/80 pb-2">
            <TabsList className="h-auto gap-6 bg-transparent p-0">
              <TabsTrigger
                value="playlists"
                className="rounded-none border-b-2 border-transparent bg-transparent px-0 pb-2 text-[14px] font-medium text-muted-foreground shadow-none data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                Playlists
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
              <span>New Playlist</span>
            </button>
          </div>

          <TabsContent value="playlists" className="mt-0">
            {filteredPlaylists.length === 0 ? (
              <div className="rounded-xl border border-border bg-card px-6 py-10 text-center">
                <p className="font-serif text-lg text-foreground">No playlists found</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Create a new playlist to organise your listening collection.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {filteredPlaylists.map((playlist) => (
                  <PlaylistCard
                    key={playlist.id}
                    playlist={playlist}
                    onPlay={handlePlayPlaylist}
                    onRename={(pl) => {
                      setEditingPlaylist(pl);
                      setDialogOpen(true);
                    }}
                    onToggleFavourite={(id) => {
                      toggleFavouritePlaylist(id);
                      toast.success("Updated playlist favourites.");
                    }}
                    onDelete={(pl) => {
                      deletePlaylist(pl.id);
                      toast.success(`Deleted "${pl.name}".`);
                    }}
                  />
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="books" className="mt-0">
            {renderBookGrid(filteredBooks)}
          </TabsContent>

          <TabsContent value="favorites" className="mt-0 space-y-8">
            <div className="space-y-3">
              <h2 className="font-serif text-xl font-medium text-foreground">
                Favourite Playlists
              </h2>
              {favouritePlaylists.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No favourite playlists yet. Mark any playlist from its menu.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {favouritePlaylists.map((playlist) => (
                    <PlaylistCard
                      key={playlist.id}
                      playlist={playlist}
                      onPlay={handlePlayPlaylist}
                      onRename={(pl) => {
                        setEditingPlaylist(pl);
                        setDialogOpen(true);
                      }}
                      onToggleFavourite={toggleFavouritePlaylist}
                      onDelete={(pl) => deletePlaylist(pl.id)}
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
        mode={editingPlaylist ? "rename" : "create"}
        initialName={editingPlaylist?.name ?? ""}
        initialDescription={editingPlaylist?.description ?? ""}
        onSubmit={(name, description) => {
          if (editingPlaylist) {
            renamePlaylist(editingPlaylist.id, name);
            toast.success(`Renamed playlist to "${name}".`);
          } else {
            createPlaylist(name, description || undefined);
            toast.success(`Created playlist "${name}".`);
          }
        }}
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
    </AppShell>
  );
}
