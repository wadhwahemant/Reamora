"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Pause,
  Pencil,
  Play,
  Plus,
  Shuffle,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout";
import { ProgressBar } from "@/components/shared/ProgressBar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROUTES } from "@/constants";
import { useLibraryStore, usePlayerStore, type AppBook } from "@/stores";
import { PlaylistDialog } from "./PlaylistDialog";

interface PlaylistDetailViewProps {
  playlistId: string;
}

function getShuffledBookIndex(length: number): number {
  return Math.floor(Math.random() * length);
}

export function PlaylistDetailView({ playlistId }: PlaylistDetailViewProps) {
  const router = useRouter();
  const [renameOpen, setRenameOpen] = useState(false);

  const {
    books,
    playlists,
    renamePlaylist,
    deletePlaylist,
    addBookToPlaylist,
    removeBookFromPlaylist,
  } = useLibraryStore();

  const { activeBookId, isPlaying, setActiveBook, togglePlay, setIsPlaying } = usePlayerStore();

  const playlist = playlists.find((pl) => pl.id === playlistId);

  if (!playlist) {
    return (
      <AppShell>
        <div className="space-y-4 py-12 text-center">
          <h1 className="font-serif text-3xl font-medium text-foreground">Playlist not found</h1>
          <p className="text-sm text-muted-foreground">
            This playlist may have been removed.
          </p>
          <Link
            href={ROUTES.LIBRARY}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-muted"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Library</span>
          </Link>
        </div>
      </AppShell>
    );
  }

  const playlistBooks = playlist.bookIds
    .map((id) => books.find((b) => b.id === id))
    .filter((b): b is AppBook => Boolean(b));

  const availableToAdd = books.filter((b) => !playlist.bookIds.includes(b.id));

  const handlePlayBook = (book: AppBook) => {
    if (activeBookId === book.id) {
      togglePlay();
    } else {
      setActiveBook(book.id, book.chapterLabel);
      setIsPlaying(true);
      toast.message(`Playing "${book.title}"`);
    }
  };

  const handlePlayAll = (shuffle = false) => {
    if (playlistBooks.length === 0) {
      toast.info("Add a book to this playlist first.");
      return;
    }
    const target = shuffle
      ? playlistBooks[getShuffledBookIndex(playlistBooks.length)]
      : playlistBooks[0];
    setActiveBook(target.id, target.chapterLabel);
    setIsPlaying(true);
    toast.message(shuffle ? `Shuffling "${playlist.name}"` : `Playing "${playlist.name}"`, {
      description: `Now playing ${target.title}`,
    });
  };

  return (
    <AppShell>
      <div className="space-y-8">
        <div>
          <Link
            href={ROUTES.LIBRARY}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Library</span>
          </Link>
        </div>

        {/* Playlist Header */}
        <section className="flex flex-col gap-6 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center">
          <div className="h-40 w-full shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted sm:w-56">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={playlist.coverUrl}
              alt={playlist.name}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="flex-1 space-y-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
              PLAYLIST
            </p>
            <h1 className="font-serif text-3xl font-medium text-foreground sm:text-4xl">
              {playlist.name}
            </h1>
            <p className="max-w-xl text-sm text-muted-foreground">{playlist.description}</p>
            <p className="text-xs font-medium text-muted-foreground">
              {playlistBooks.length} {playlistBooks.length === 1 ? "book" : "books"} •{" "}
              {playlist.totalDurationLabel}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <Button
                type="button"
                onClick={() => handlePlayAll(false)}
                className="rounded-full bg-primary text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
              >
                <Play className="mr-1.5 h-3.5 w-3.5 fill-current" />
                Play All
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => handlePlayAll(true)}
                className="rounded-full"
              >
                <Shuffle className="mr-1.5 h-3.5 w-3.5" />
                Shuffle
              </Button>

              {availableToAdd.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-background px-3.5 text-xs font-medium text-foreground hover:bg-muted">
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Book</span>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56 bg-card">
                    {availableToAdd.map((book) => (
                      <DropdownMenuItem
                        key={book.id}
                        onClick={() => {
                          addBookToPlaylist(playlist.id, book.id);
                          toast.success(`Added "${book.title}" to "${playlist.name}".`);
                        }}
                        className="cursor-pointer"
                      >
                        <Plus className="mr-2 h-3.5 w-3.5" />
                        <span className="truncate">{book.title}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setRenameOpen(true)}
                className="rounded-full"
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" />
                Rename
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  deletePlaylist(playlist.id);
                  toast.success(`Deleted "${playlist.name}".`);
                  router.push(ROUTES.LIBRARY);
                }}
                className="rounded-full text-destructive hover:text-destructive"
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                Delete
              </Button>
            </div>
          </div>
        </section>

        {/* Books in Playlist */}
        <section className="space-y-3">
          <h2 className="font-serif text-2xl font-medium text-foreground">Books in Playlist</h2>

          {playlistBooks.length === 0 ? (
            <div className="rounded-xl border border-border bg-card px-6 py-10 text-center">
              <p className="font-serif text-lg text-foreground">This playlist is empty</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Use the Add Book button above to add titles from your library.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border bg-card">
              {playlistBooks.map((book, index) => {
                const isBookPlaying = isPlaying && activeBookId === book.id;
                return (
                  <div
                    key={book.id}
                    className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:flex-nowrap"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span className="w-5 text-center text-xs tabular-nums text-muted-foreground">
                        {index + 1}
                      </span>
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-md border border-border/60 bg-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={book.coverUrl}
                          alt={book.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-medium text-foreground">
                          {book.title}
                        </h3>
                        <p className="truncate text-xs text-muted-foreground">
                          {book.author} · {book.chapterLabel}
                        </p>
                      </div>
                    </div>

                    <div className="flex w-full items-center justify-end gap-4 sm:w-auto">
                      <div className="w-28">
                        <ProgressBar value={book.progressPercentage} />
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePlayBook(book)}
                        aria-label={isBookPlaying ? `Pause ${book.title}` : `Play ${book.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background text-foreground hover:bg-muted"
                      >
                        {isBookPlaying ? (
                          <Pause className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          removeBookFromPlaylist(playlist.id, book.id);
                          toast.success(`Removed "${book.title}" from "${playlist.name}".`);
                        }}
                        aria-label={`Remove ${book.title} from playlist`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <PlaylistDialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        mode="rename"
        initialName={playlist.name}
        onSubmit={(name) => {
          renamePlaylist(playlist.id, name);
          toast.success(`Renamed playlist to "${name}".`);
        }}
      />
    </AppShell>
  );
}
