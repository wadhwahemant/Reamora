"use client";

import { BookMarked, Check, FolderPlus, Library, Loader2, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { buildFallbackBookCoverDataUrl } from "@/lib/book-cover";
import { services } from "@/services";
import { useAuthStore, useLibraryStore } from "@/stores";

export interface SaveToCollectionBook {
  id: string;
  title: string;
  author?: string | null;
  coverUrl?: string | null;
  genre?: string;
  durationSeconds?: number;
  inMyLibrary?: boolean;
  isCatalogueBook?: boolean;
}

interface SaveToCollectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  book: SaveToCollectionBook | null;
  onLibraryStateChange?: (inMyLibrary: boolean) => void;
}

export function SaveToCollectionDialog({
  open,
  onOpenChange,
  book,
  onLibraryStateChange,
}: SaveToCollectionDialogProps) {
  const user = useAuthStore((s) => s.user);
  const {
    books,
    playlists,
    addUploadedBook,
    upsertCollection,
    syncCollectionsFromServer,
  } = useLibraryStore();

  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open && playlists.length === 0) {
      void services.collections
        .listCollections()
        .then((cols) => syncCollectionsFromServer(cols))
        .catch(() => undefined);
    }
  }, [open, playlists.length, syncCollectionsFromServer]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setIsCreating(false);
      setNewName("");
      setNewDescription("");
      setErrorMessage(null);
    }
    onOpenChange(nextOpen);
  };

  if (!book) return null;

  const isAlreadyInLibrary =
    Boolean(book.inMyLibrary) || books.some((b) => b.id === book.id);

  const ownedCollections = playlists.filter((pl) => {
    if (pl.isAdminCurated) return user?.role === "ADMIN";
    if (!pl.ownerId || !user?.id) return true;
    return pl.ownerId === user.id;
  });

  const ensureBookInLibrary = async () => {
    if (!book.isCatalogueBook || isAlreadyInLibrary) {
      return;
    }
    await services.catalogue.addToLibrary(book.id);
    addUploadedBook({
      id: book.id,
      title: book.title,
      author: book.author || "Reamora Catalogue",
      genre: book.genre || "Classic Literature",
      coverUrl:
        book.coverUrl ||
        buildFallbackBookCoverDataUrl(book.title, book.author, "EPUB"),
      progressPercentage: 0,
      chapterLabel: "Chapter 1",
      durationSeconds: book.durationSeconds || 1800,
      processingStatus: "READY",
    });
    onLibraryStateChange?.(true);
  };

  const handleSaveDirectlyToLibrary = async () => {
    setErrorMessage(null);
    setPendingActionId("direct-library");
    try {
      await ensureBookInLibrary();
      toast.success(
        isAlreadyInLibrary
          ? `"${book.title}" is already in My Library.`
          : `Saved "${book.title}" to My Library.`
      );
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not save to Library.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setPendingActionId(null);
    }
  };

  const handleRemoveFromLibrary = async () => {
    if (!book.isCatalogueBook) return;
    setErrorMessage(null);
    setPendingActionId("remove-library");
    try {
      await services.catalogue.removeFromLibrary(book.id);
      onLibraryStateChange?.(false);
      toast.success(`Removed "${book.title}" from My Library.`);
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not remove from Library.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setPendingActionId(null);
    }
  };

  const handleSelectCollection = async (collectionId: string, collectionName: string) => {
    setErrorMessage(null);
    setPendingActionId(collectionId);
    try {
      await ensureBookInLibrary();
      const updated = await services.collections.addBook(collectionId, book.id);
      upsertCollection(updated);
      toast.success(`Saved "${book.title}" to "${collectionName}".`);
      onOpenChange(false);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not add book to collection.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setPendingActionId(null);
    }
  };

  const handleCreateAndSave = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (!trimmedName) {
      setErrorMessage("Please enter a collection name.");
      return;
    }

    setErrorMessage(null);
    setPendingActionId("create-collection");
    try {
      await ensureBookInLibrary();
      const created = await services.collections.createCollection({
        title: trimmedName,
        description: newDescription.trim() || null,
        visibility: "PRIVATE",
      });
      const updated = await services.collections.addBook(created.id, book.id);
      upsertCollection(updated);
      toast.success(`Created "${trimmedName}" and added "${book.title}".`);
      onOpenChange(false);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not create collection.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setPendingActionId(null);
    }
  };

  const coverSrc =
    book.coverUrl || buildFallbackBookCoverDataUrl(book.title, book.author, "EPUB");

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="border-border bg-card sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl font-medium">
            Save to Library &amp; Collections
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Choose a collection or save directly to your Library.
          </DialogDescription>
        </DialogHeader>

        {/* Book Preview */}
        <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/70 p-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={coverSrc}
            alt={book.title}
            className="h-14 w-10 shrink-0 rounded-md border border-border/50 object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground">{book.title}</p>
            <p className="truncate text-xs text-muted-foreground">
              {book.author || "Reamora Library"}
            </p>
          </div>
          {isAlreadyInLibrary && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/12 px-2 py-0.5 text-[10.5px] font-medium text-primary">
              <Check className="h-3 w-3" /> In Library
            </span>
          )}
        </div>

        {errorMessage && (
          <p role="alert" className="text-xs text-destructive">
            {errorMessage}
          </p>
        )}

        {!isCreating ? (
          <div className="space-y-3">
            {/* Save directly to Library without collection */}
            <button
              type="button"
              disabled={pendingActionId !== null}
              onClick={() => void handleSaveDirectlyToLibrary()}
              className="flex w-full items-center justify-between rounded-xl border border-border bg-background/60 px-3.5 py-2.5 text-left text-sm transition-colors hover:border-primary/40 hover:bg-muted/60 disabled:opacity-60"
            >
              <span className="flex items-center gap-2.5">
                <Library className="h-4 w-4 text-primary" />
                <span>
                  {isAlreadyInLibrary
                    ? "Keep in My Library (no collection)"
                    : "Save to My Library only"}
                </span>
              </span>
              {pendingActionId === "direct-library" && (
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
              )}
            </button>

            {/* Existing Collections */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                Your Collections
              </p>
              <div className="max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
                {ownedCollections.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border px-3 py-3 text-center text-xs text-muted-foreground">
                    No collections yet. Create one below.
                  </p>
                ) : (
                  ownedCollections.map((col) => {
                    const alreadyInCol = col.bookIds.includes(book.id);
                    const isBusy = pendingActionId === col.id;
                    return (
                      <button
                        key={col.id}
                        type="button"
                        disabled={pendingActionId !== null || alreadyInCol}
                        onClick={() => void handleSelectCollection(col.id, col.name)}
                        className="flex w-full items-center justify-between rounded-xl border border-border/80 bg-background/40 px-3.5 py-2 text-left text-sm transition-colors hover:border-primary/40 hover:bg-muted/60 disabled:cursor-default disabled:opacity-75"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">{col.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {col.bookIds.length}{" "}
                            {col.bookIds.length === 1 ? "book" : "books"}
                          </p>
                        </div>
                        {isBusy ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                        ) : alreadyInCol ? (
                          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-primary">
                            <Check className="h-3.5 w-3.5" /> Added
                          </span>
                        ) : (
                          <BookMarked className="h-4 w-4 shrink-0 text-muted-foreground" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* + Create New Collection */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsCreating(true)}
                className="gap-1.5"
              >
                <Plus className="h-3.5 w-3.5 text-primary" />
                <span>Create New Collection</span>
              </Button>

              {book.isCatalogueBook && isAlreadyInLibrary && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={pendingActionId !== null}
                  onClick={() => void handleRemoveFromLibrary()}
                  className="gap-1.5 text-destructive hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </Button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleCreateAndSave(e)} className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="new-collection-name" className="text-xs font-medium text-foreground">
                Collection name
              </label>
              <Input
                id="new-collection-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Weekend Classics"
                maxLength={120}
                required
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="new-collection-desc" className="text-xs font-medium text-foreground">
                Description (optional)
              </label>
              <Input
                id="new-collection-desc"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Short note about this collection"
                maxLength={500}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsCreating(false)}
                disabled={pendingActionId !== null}
              >
                Back
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={pendingActionId !== null}
                className="gap-1.5"
              >
                {pendingActionId === "create-collection" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FolderPlus className="h-3.5 w-3.5" />
                )}
                <span>Create &amp; Save Book</span>
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
