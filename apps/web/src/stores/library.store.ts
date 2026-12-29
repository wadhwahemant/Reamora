import { create } from "zustand";
import { buildFallbackBookCoverDataUrl } from "@/lib/book-cover";
import type { BookNarrationSegment } from "@/lib/book-parser";
import type { PublicCatalogueResponse } from "@/services/rest/catalogue.rest";
import type {
  AccessTier,
  Book,
  Collection,
  CollectionVisibility,
  DocumentAiJobStatus,
  DocumentAiLanguage,
  PlaybackProgress,
} from "@/types";

export interface AppBook {
  id: string;
  title: string;
  author: string;
  genre: string;
  coverUrl: string;
  progressPercentage: number;
  chapterLabel: string;
  durationSeconds: number;
  isUploaded?: boolean;
  processingStatus?: string;
}

export interface StoredParsedBook {
  bookId: string;
  title: string;
  author: string;
  language: DocumentAiLanguage;
  pageCount: number | null;
  sectionCount: number;
  markdown: string;
  segments: BookNarrationSegment[];
  status: DocumentAiJobStatus;
  createdAt: string;
}

export interface StoredReadingPosition {
  bookId: string;
  chapterId?: string | null;
  textSegmentId?: string | null;
  pageNumber?: number;
  progressPercentage?: number;
  segmentIndex: number;
  furthestSegmentIndex?: number;
  audioOffsetSeconds: number;
  narratorId: string;
  playbackSpeed: number;
  updatedAt: string;
}

export interface StoredCompanionMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  audioUrl?: string | null;
  createdAt: string;
}

export interface StoredCompanionThread {
  conversationId?: string;
  bookId: string;
  spoilerProtectionEnabled: boolean;
  messages: StoredCompanionMessage[];
  updatedAt: string;
}

export interface Playlist {
  id: string;
  ownerId?: string;
  name: string;
  description: string;
  coverUrl: string;
  bookIds: string[];
  totalDurationLabel: string;
  isFavourite: boolean;
  visibility?: CollectionVisibility;
  accessTier?: AccessTier;
  isAdminCurated?: boolean;
}

export function mapApiCollectionToPlaylist(col: Collection): Playlist {
  return {
    id: col.id,
    ownerId: col.ownerId,
    name: col.title,
    description: col.description ?? "",
    coverUrl: col.coverUrl || "/images/welcome-artwork.jpg",
    bookIds: col.bookIds,
    totalDurationLabel: col.isAdminCurated
      ? "Curated"
      : col.visibility === "PUBLIC"
        ? "Public"
        : "Private",
    isFavourite: col.isFavourite,
    visibility: col.visibility,
    accessTier: col.accessTier,
    isAdminCurated: col.isAdminCurated,
  };
}

interface LibraryStoreState {
  hasHydrated: boolean;
  isSyncing: boolean;
  setHasHydrated: (hydrated: boolean) => void;
  setIsSyncing: (syncing: boolean) => void;
  books: AppBook[];
  catalogue: PublicCatalogueResponse | null;
  setCatalogue: (catalogue: PublicCatalogueResponse | null) => void;
  parsedBooks: Record<string, StoredParsedBook>;
  readingPositions: Record<string, StoredReadingPosition>;
  companionThreads: Record<string, StoredCompanionThread>;
  playlists: Playlist[];
  collectionsLoading: boolean;
  collectionsError: string | null;
  favouriteBookIds: string[];
  uploadDialogOpen: boolean;
  setUploadDialogOpen: (open: boolean) => void;
  syncFromServer: (books: Book[], recentProgress: PlaybackProgress[]) => void;
  syncCollectionsFromServer: (collections: Collection[]) => void;
  setCollectionsLoading: (loading: boolean) => void;
  setCollectionsError: (error: string | null) => void;
  upsertCollection: (collection: Collection) => void;
  removeCollection: (collectionId: string) => void;
  reorderPlaylistBooks: (playlistId: string, bookIds: string[]) => void;
  resetLibrary: () => void;
  addUploadedBook: (book: AppBook) => void;
  updateBookDetails: (
    bookId: string,
    patch: Partial<Pick<AppBook, "title" | "author" | "coverUrl">>
  ) => void;
  removeBook: (bookId: string) => void;
  saveParsedBook: (parsed: StoredParsedBook) => void;
  saveReadingPosition: (pos: StoredReadingPosition) => void;
  setCompanionConversationId: (bookId: string, conversationId: string) => void;
  setCompanionMessages: (bookId: string, messages: StoredCompanionMessage[]) => void;
  setCompanionSpoilerProtection: (bookId: string, enabled: boolean) => void;
  clearCompanionThread: (bookId: string) => void;
  toggleFavouriteBook: (bookId: string) => void;
  toggleFavouritePlaylist: (playlistId: string) => void;
  createPlaylist: (name: string, description?: string) => Playlist;
  renamePlaylist: (playlistId: string, name: string) => void;
  deletePlaylist: (playlistId: string) => void;
  addBookToPlaylist: (playlistId: string, bookId: string) => void;
  removeBookFromPlaylist: (playlistId: string, bookId: string) => void;
}

export function mapApiBookToAppBook(
  book: Book,
  progress?: PlaybackProgress
): AppBook {
  const lowerName = (book.fileName || "").toLowerCase();
  const formatLabel = lowerName.endsWith(".epub")
    ? "EPUB"
    : lowerName.endsWith(".txt")
      ? "TXT"
      : "PDF";
  return {
    id: book.id,
    title: book.title,
    author: book.author?.trim() || "",
    genre: book.categories?.[0] || formatLabel,
    coverUrl:
      book.coverUrl || buildFallbackBookCoverDataUrl(book.title, book.author, formatLabel),
    progressPercentage: Math.round(progress?.progressPercentage ?? 0),
    chapterLabel: progress?.pageNumber
      ? `Page ${progress.pageNumber}`
      : book.totalChapters > 0
        ? `${book.totalChapters} ${book.totalChapters === 1 ? "chapter" : "chapters"}`
        : "Chapter 1",
    durationSeconds:
      book.estimatedDurationSeconds > 0
        ? book.estimatedDurationSeconds
        : book.totalPages > 0
          ? book.totalPages * 90
          : 0,
    isUploaded: true,
    processingStatus: book.processingStatus,
  };
}

export const useLibraryStore = create<LibraryStoreState>((set) => ({
  hasHydrated: true,
  isSyncing: false,
  setHasHydrated: (hasHydrated) => set({ hasHydrated }),
  setIsSyncing: (isSyncing) => set({ isSyncing }),
  books: [],
  catalogue: null,
  setCatalogue: (catalogue) => set({ catalogue }),
  parsedBooks: {},
  readingPositions: {},
  companionThreads: {},
  playlists: [],
  collectionsLoading: false,
  collectionsError: null,
  favouriteBookIds: [],
  uploadDialogOpen: false,
  setUploadDialogOpen: (uploadDialogOpen) => set({ uploadDialogOpen }),
  syncFromServer: (apiBooks, recentProgress) =>
    set((state) => {
      const progressByBook = new Map(recentProgress.map((p) => [p.bookId, p]));
      const nextBooks = apiBooks.map((b) => mapApiBookToAppBook(b, progressByBook.get(b.id)));
      const nextPositions: Record<string, StoredReadingPosition> = {
        ...state.readingPositions,
      };

      for (const prog of recentProgress) {
        const existing = nextPositions[prog.bookId];
        nextPositions[prog.bookId] = {
          bookId: prog.bookId,
          chapterId: prog.chapterId,
          textSegmentId: prog.textSegmentId,
          pageNumber: prog.pageNumber,
          progressPercentage: prog.progressPercentage,
          segmentIndex: existing?.segmentIndex ?? 0,
          furthestSegmentIndex: existing?.furthestSegmentIndex ?? 0,
          audioOffsetSeconds: prog.audioOffsetSeconds,
          narratorId: existing?.narratorId ?? "",
          playbackSpeed: existing?.playbackSpeed ?? 1.0,
          updatedAt: prog.lastListenedAt,
        };
      }

      return {
        books: nextBooks,
        readingPositions: nextPositions,
        hasHydrated: true,
        isSyncing: false,
      };
    }),
  syncCollectionsFromServer: (collections) =>
    set({
      playlists: collections.map(mapApiCollectionToPlaylist),
      collectionsLoading: false,
      collectionsError: null,
    }),
  setCollectionsLoading: (collectionsLoading) => set({ collectionsLoading }),
  setCollectionsError: (collectionsError) =>
    set({ collectionsError, collectionsLoading: false }),
  upsertCollection: (collection) =>
    set((state) => {
      const mapped = mapApiCollectionToPlaylist(collection);
      const exists = state.playlists.some((pl) => pl.id === mapped.id);
      return {
        playlists: exists
          ? state.playlists.map((pl) => (pl.id === mapped.id ? mapped : pl))
          : [mapped, ...state.playlists],
      };
    }),
  removeCollection: (collectionId) =>
    set((state) => ({
      playlists: state.playlists.filter((pl) => pl.id !== collectionId),
    })),
  reorderPlaylistBooks: (playlistId, bookIds) =>
    set((state) => ({
      playlists: state.playlists.map((pl) =>
        pl.id === playlistId ? { ...pl, bookIds } : pl
      ),
    })),
  resetLibrary: () =>
    set({
      books: [],
      catalogue: null,
      parsedBooks: {},
      readingPositions: {},
      companionThreads: {},
      playlists: [],
      collectionsLoading: false,
      collectionsError: null,
      favouriteBookIds: [],
      hasHydrated: true,
      isSyncing: false,
    }),
  addUploadedBook: (book) =>
    set((state) => ({
      books: [book, ...state.books.filter((b) => b.id !== book.id)],
    })),
  updateBookDetails: (bookId, patch) =>
    set((state) => ({
      books: state.books.map((b) => (b.id === bookId ? { ...b, ...patch } : b)),
      parsedBooks: state.parsedBooks[bookId]
        ? {
            ...state.parsedBooks,
            [bookId]: {
              ...state.parsedBooks[bookId],
              ...(patch.title !== undefined ? { title: patch.title } : {}),
              ...(patch.author !== undefined ? { author: patch.author } : {}),
            },
          }
        : state.parsedBooks,
    })),
  removeBook: (bookId) =>
    set((state) => {
      const restParsed = { ...state.parsedBooks };
      delete restParsed[bookId];
      const restPositions = { ...state.readingPositions };
      delete restPositions[bookId];
      const restThreads = { ...state.companionThreads };
      delete restThreads[bookId];

      return {
        books: state.books.filter((b) => b.id !== bookId),
        parsedBooks: restParsed,
        readingPositions: restPositions,
        companionThreads: restThreads,
        favouriteBookIds: state.favouriteBookIds.filter((id) => id !== bookId),
        playlists: state.playlists.map((pl) => ({
          ...pl,
          bookIds: pl.bookIds.filter((id) => id !== bookId),
        })),
      };
    }),
  saveParsedBook: (parsed) =>
    set((state) => ({
      parsedBooks: {
        ...state.parsedBooks,
        [parsed.bookId]: parsed,
      },
    })),
  saveReadingPosition: (pos) =>
    set((state) => {
      const parsed = state.parsedBooks[pos.bookId];
      const totalSegments = parsed?.segments.length ?? 0;
      const prevFurthest = state.readingPositions[pos.bookId]?.furthestSegmentIndex ?? 0;
      const nextFurthest = Math.max(
        prevFurthest,
        pos.segmentIndex,
        pos.furthestSegmentIndex ?? 0
      );
      const computedPct =
        pos.progressPercentage !== undefined
          ? Math.round(pos.progressPercentage)
          : totalSegments > 0
            ? Math.min(100, Math.round(((pos.segmentIndex + 1) / totalSegments) * 100))
            : undefined;

      const segmentTitle = parsed?.segments[pos.segmentIndex]?.sectionTitle;

      return {
        readingPositions: {
          ...state.readingPositions,
          [pos.bookId]: {
            ...pos,
            furthestSegmentIndex: nextFurthest,
            ...(computedPct !== undefined ? { progressPercentage: computedPct } : {}),
          },
        },
        books:
          computedPct !== undefined
            ? state.books.map((b) =>
                b.id === pos.bookId
                  ? {
                      ...b,
                      progressPercentage: computedPct,
                      ...(segmentTitle ? { chapterLabel: segmentTitle } : {}),
                    }
                  : b
              )
            : state.books,
      };
    }),
  setCompanionConversationId: (bookId, conversationId) =>
    set((state) => {
      const existing = state.companionThreads[bookId];
      return {
        companionThreads: {
          ...state.companionThreads,
          [bookId]: {
            bookId,
            conversationId,
            spoilerProtectionEnabled: existing?.spoilerProtectionEnabled ?? true,
            messages: existing?.messages ?? [],
            updatedAt: new Date().toISOString(),
          },
        },
      };
    }),
  setCompanionMessages: (bookId, messages) =>
    set((state) => {
      const existing = state.companionThreads[bookId];
      return {
        companionThreads: {
          ...state.companionThreads,
          [bookId]: {
            bookId,
            conversationId: existing?.conversationId,
            spoilerProtectionEnabled: existing?.spoilerProtectionEnabled ?? true,
            messages,
            updatedAt: new Date().toISOString(),
          },
        },
      };
    }),
  setCompanionSpoilerProtection: (bookId, enabled) =>
    set((state) => {
      const existing = state.companionThreads[bookId];
      return {
        companionThreads: {
          ...state.companionThreads,
          [bookId]: {
            bookId,
            conversationId: existing?.conversationId,
            spoilerProtectionEnabled: enabled,
            messages: existing?.messages ?? [],
            updatedAt: new Date().toISOString(),
          },
        },
      };
    }),
  clearCompanionThread: (bookId) =>
    set((state) => {
      const existing = state.companionThreads[bookId];
      return {
        companionThreads: {
          ...state.companionThreads,
          [bookId]: {
            bookId,
            conversationId: undefined,
            spoilerProtectionEnabled: existing?.spoilerProtectionEnabled ?? true,
            messages: [],
            updatedAt: new Date().toISOString(),
          },
        },
      };
    }),
  toggleFavouriteBook: (bookId) =>
    set((state) => ({
      favouriteBookIds: state.favouriteBookIds.includes(bookId)
        ? state.favouriteBookIds.filter((id) => id !== bookId)
        : [...state.favouriteBookIds, bookId],
    })),
  toggleFavouritePlaylist: (playlistId) =>
    set((state) => ({
      playlists: state.playlists.map((pl) =>
        pl.id === playlistId ? { ...pl, isFavourite: !pl.isFavourite } : pl
      ),
    })),
  createPlaylist: (name, description = "Custom listening collection.") => {
    const created: Playlist = {
      id: `pl-${Date.now()}`,
      name: name.trim(),
      description,
      coverUrl: "/images/welcome-artwork.jpg",
      bookIds: [],
      totalDurationLabel: "Queue",
      isFavourite: false,
    };
    set((state) => ({ playlists: [created, ...state.playlists] }));
    return created;
  },
  renamePlaylist: (playlistId, name) =>
    set((state) => ({
      playlists: state.playlists.map((pl) =>
        pl.id === playlistId ? { ...pl, name: name.trim() || pl.name } : pl
      ),
    })),
  deletePlaylist: (playlistId) =>
    set((state) => ({
      playlists: state.playlists.filter((pl) => pl.id !== playlistId),
    })),
  addBookToPlaylist: (playlistId, bookId) =>
    set((state) => ({
      playlists: state.playlists.map((pl) =>
        pl.id === playlistId && !pl.bookIds.includes(bookId)
          ? { ...pl, bookIds: [...pl.bookIds, bookId] }
          : pl
      ),
    })),
  removeBookFromPlaylist: (playlistId, bookId) =>
    set((state) => ({
      playlists: state.playlists.map((pl) =>
        pl.id === playlistId
          ? { ...pl, bookIds: pl.bookIds.filter((id) => id !== bookId) }
          : pl
      ),
    })),
}));

export function getReadableSegmentsForBook(
  bookId: string,
  parsedBooks: Record<string, StoredParsedBook>,
  books: AppBook[]
): BookNarrationSegment[] {
  const parsed = parsedBooks[bookId];
  if (parsed && parsed.segments.length > 0) {
    return parsed.segments;
  }

  const book = books.find((b) => b.id === bookId);
  if (!book) return [];
  return [];
}
