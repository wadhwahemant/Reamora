"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Loader2,
  Pause,
  Pencil,
  Play,
  Plus,
  Shuffle,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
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
import { services } from "@/services";
import { useAuthStore, useLibraryStore, usePlayerStore, type AppBook } from "@/stores";
import type { CollectionDetail } from "@/types";
import { PlaylistDialog, type PlaylistDialogSubmitPayload } from "./PlaylistDialog";

interface PlaylistDetailViewProps {
  playlistId: string;
}

function getShuffledBookIndex(length: number): number {
  return Math.floor(Math.random() * length);
}

export function PlaylistDetailView({ playlistId }: PlaylistDetailViewProps) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [detail, setDetail] = useState<CollectionDetail | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === "ADMIN";

  const {
    books,
    playlists,
    upsertCollection,
    removeCollection,
  } = useLibraryStore();

  const { activeBookId, isPlaying, setActiveBook, togglePlay, setIsPlaying } = usePlayerStore();

  useEffect(() => {
    let active = true;

    void services.collections
      .getCollectionDetail(playlistId)
      .then((res) => {
        if (!active) return;
        setLoadError(null);
        setDetail(res);
        upsertCollection(res);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : "Collection not found.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [playlistId, upsertCollection]);

  const fallbackPlaylist = playlists.find((pl) => pl.id === playlistId);

  if (isLoading && !detail && !fallbackPlaylist) {
    return (
      <AppShell>
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Loading collection...</span>
        </div>
      </AppShell>
    );
  }

  if (!detail && !fallbackPlaylist) {
    return (
      <AppShell>
        <div className="space-y-4 py-12 text-center">
          <h1 className="font-serif text-3xl font-medium text-foreground">Collection not found</h1>
          <p className="text-sm text-muted-foreground">
            {loadError || "This collection may have been removed or is private."}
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

  const title = detail?.title ?? fallbackPlaylist?.name ?? "Collection";
  const description = detail?.description ?? fallbackPlaylist?.description ?? "";
  const coverUrl = detail?.coverUrl ?? fallbackPlaylist?.coverUrl ?? "/images/welcome-artwork.jpg";
  const visibility = detail?.visibility ?? fallbackPlaylist?.visibility ?? "PRIVATE";
  const accessTier = detail?.accessTier ?? fallbackPlaylist?.accessTier ?? "FREE";
  const isAdminCurated = detail?.isAdminCurated ?? fallbackPlaylist?.isAdminCurated ?? false;
  const ownerId = detail?.ownerId ?? fallbackPlaylist?.ownerId;

  const canManage = isAdminCurated ? isAdmin : !ownerId || !user?.id || ownerId === user.id;

  const orderedBookIds = detail?.bookIds ?? fallbackPlaylist?.bookIds ?? [];

  const playlistBooks: AppBook[] = detail
    ? detail.books.map((item) => {
        const storeBook = books.find((b) => b.id === item.bookId);
        return (
          storeBook ?? {
            id: item.bookId,
            title: item.title,
            author: item.author || "Unknown Author",
            genre: "Collection",
            coverUrl: item.coverUrl || "/images/covers/atomic-habits.svg",
            progressPercentage: 0,
            chapterLabel: "Chapter 1",
            durationSeconds: 3600,
            isUploaded: true,
            processingStatus: item.processingStatus,
          }
        );
      })
    : orderedBookIds
        .map((id) => books.find((b) => b.id === id))
        .filter((b): b is AppBook => Boolean(b));

  const availableToAdd = books.filter((b) => !orderedBookIds.includes(b.id));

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
      toast.info("Add a book to this collection first.");
      return;
    }
    const target = shuffle
      ? playlistBooks[getShuffledBookIndex(playlistBooks.length)]
      : playlistBooks[0];
    setActiveBook(target.id, target.chapterLabel);
    setIsPlaying(true);
    toast.message(shuffle ? `Shuffling "${title}"` : `Playing "${title}"`, {
      description: `Now playing ${target.title}`,
    });
  };

  const handleAddBook = async (book: AppBook) => {
    setIsMutating(true);
    try {
      const updated = await services.collections.addBook(playlistId, book.id);
      setDetail(updated);
      upsertCollection(updated);
      toast.success(`Added "${book.title}" to "${title}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add book.");
    } finally {
      setIsMutating(false);
    }
  };

  const handleRemoveBook = async (book: AppBook) => {
    setIsMutating(true);
    try {
      const updated = await services.collections.removeBook(playlistId, book.id);
      setDetail(updated);
      upsertCollection(updated);
      toast.success(`Removed "${book.title}" from "${title}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove book.");
    } finally {
      setIsMutating(false);
    }
  };

  const handleMoveBook = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= orderedBookIds.length || isMutating) return;

    const nextIds = [...orderedBookIds];
    const [moved] = nextIds.splice(index, 1);
    nextIds.splice(targetIndex, 0, moved);

    setIsMutating(true);
    try {
      const updated = await services.collections.reorderBooks(playlistId, nextIds);
      setDetail(updated);
      upsertCollection(updated);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reorder books.");
    } finally {
      setIsMutating(false);
    }
  };

  const handleEditSubmit = async (payload: PlaylistDialogSubmitPayload) => {
    setIsMutating(true);
    try {
      const updated = await services.collections.updateCollection(playlistId, {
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
      setDetail(updated);
      upsertCollection(updated);
      toast.success(`Updated "${updated.title}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update collection.");
    } finally {
      setIsMutating(false);
    }
  };

  const handleDelete = async () => {
    setIsMutating(true);
    try {
      await services.collections.deleteCollection(playlistId);
      removeCollection(playlistId);
      toast.success(`Deleted "${title}".`);
      router.push(ROUTES.LIBRARY);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete collection.");
      setIsMutating(false);
    }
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

        {/* Collection Header */}
        <section className="flex flex-col gap-6 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center">
          <div className="h-40 w-full shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted sm:w-56">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={coverUrl} alt={title} className="h-full w-full object-cover" />
          </div>

          <div className="flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
                COLLECTION
              </span>
              <span className="rounded-full border border-border bg-background px-2 py-0.5 text-[10px] font-medium text-foreground">
                {visibility}
              </span>
              <span className="rounded-full border border-border bg-background px-2 py-0.5 text-[10px] font-medium text-foreground">
                {accessTier}
              </span>
              {isAdminCurated && (
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-foreground">
                  Admin Curated
                </span>
              )}
            </div>

            <h1 className="font-serif text-3xl font-medium text-foreground sm:text-4xl">
              {title}
            </h1>
            {description && (
              <p className="max-w-xl text-sm text-muted-foreground">{description}</p>
            )}
            <p className="text-xs font-medium text-muted-foreground">
              {playlistBooks.length} {playlistBooks.length === 1 ? "book" : "books"}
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

              {canManage && availableToAdd.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    disabled={isMutating}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-background px-3.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Book</span>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56 bg-card">
                    {availableToAdd.map((book) => (
                      <DropdownMenuItem
                        key={book.id}
                        onClick={() => void handleAddBook(book)}
                        className="cursor-pointer"
                      >
                        <Plus className="mr-2 h-3.5 w-3.5" />
                        <span className="truncate">{book.title}</span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              {canManage && (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isMutating}
                    onClick={() => setEditOpen(true)}
                    className="rounded-full"
                  >
                    <Pencil className="mr-1.5 h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isMutating}
                    onClick={() => void handleDelete()}
                    className="rounded-full text-destructive hover:text-destructive"
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    Delete
                  </Button>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Books in Collection */}
        <section className="space-y-3">
          <h2 className="font-serif text-2xl font-medium text-foreground">Books in Collection</h2>

          {playlistBooks.length === 0 ? (
            <div className="rounded-xl border border-border bg-card px-6 py-10 text-center">
              <p className="font-serif text-lg text-foreground">This collection is empty</p>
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
                        <Link
                          href={ROUTES.PLAYER(book.id)}
                          className="block truncate text-sm font-medium text-foreground hover:text-primary"
                        >
                          {book.title}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          {book.author} · {book.chapterLabel}
                        </p>
                      </div>
                    </div>

                    <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
                      <div className="mr-2 w-24">
                        <ProgressBar value={book.progressPercentage} />
                      </div>
                      {canManage && playlistBooks.length > 1 && (
                        <>
                          <button
                            type="button"
                            disabled={index === 0 || isMutating}
                            onClick={() => void handleMoveBook(index, -1)}
                            aria-label={`Move ${book.title} up`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={index === playlistBooks.length - 1 || isMutating}
                            onClick={() => void handleMoveBook(index, 1)}
                            aria-label={`Move ${book.title} down`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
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
                      {canManage && (
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => void handleRemoveBook(book)}
                          aria-label={`Remove ${book.title} from collection`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <PlaylistDialog
        key={`${playlistId}-${title}`}
        open={editOpen}
        onOpenChange={setEditOpen}
        mode="edit"
        isAdmin={isAdmin}
        initialName={title}
        initialDescription={description}
        initialVisibility={visibility}
        initialAccessTier={accessTier}
        initialIsAdminCurated={isAdminCurated}
        isSubmitting={isMutating}
        onSubmit={handleEditSubmit}
      />
    </AppShell>
  );
}
