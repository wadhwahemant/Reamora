import { create } from "zustand";
import type { BookNarrationSegment } from "@/lib/book-parser";
import type { Book, DocumentAiJobStatus, DocumentAiLanguage, PlaybackProgress } from "@/types";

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
  name: string;
  description: string;
  coverUrl: string;
  bookIds: string[];
  totalDurationLabel: string;
  isFavourite: boolean;
}

const DEFAULT_PLAYLISTS: Playlist[] = [
  {
    id: "pl-currently-reading",
    name: "Currently Reading",
    description: "Active audiobooks in your personal listening rotation.",
    coverUrl: "/images/welcome-artwork.jpg",
    bookIds: [],
    totalDurationLabel: "Queue",
    isFavourite: true,
  },
];

interface LibraryStoreState {
  hasHydrated: boolean;
  isSyncing: boolean;
  setHasHydrated: (hydrated: boolean) => void;
  setIsSyncing: (syncing: boolean) => void;
  books: AppBook[];
  parsedBooks: Record<string, StoredParsedBook>;
  readingPositions: Record<string, StoredReadingPosition>;
  companionThreads: Record<string, StoredCompanionThread>;
  playlists: Playlist[];
  favouriteBookIds: string[];
  uploadDialogOpen: boolean;
  setUploadDialogOpen: (open: boolean) => void;
  syncFromServer: (books: Book[], recentProgress: PlaybackProgress[]) => void;
  resetLibrary: () => void;
  addUploadedBook: (book: AppBook) => void;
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
  return {
    id: book.id,
    title: book.title,
    author: book.author || "Unknown Author",
    genre: book.categories?.[0] || "Library",
    coverUrl: book.coverUrl || "/images/covers/atomic-habits.svg",
    progressPercentage: Math.round(progress?.progressPercentage ?? 0),
    chapterLabel: progress?.pageNumber ? `Page ${progress.pageNumber}` : "Chapter 1",
    durationSeconds: book.estimatedDurationSeconds || 3600,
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
  parsedBooks: {},
  readingPositions: {},
  companionThreads: {},
  playlists: DEFAULT_PLAYLISTS,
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
  resetLibrary: () =>
    set({
      books: [],
      parsedBooks: {},
      readingPositions: {},
      companionThreads: {},
      favouriteBookIds: [],
      hasHydrated: true,
      isSyncing: false,
    }),
  addUploadedBook: (book) =>
    set((state) => ({
      books: [book, ...state.books.filter((b) => b.id !== book.id)],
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
