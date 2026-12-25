import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { mockTextSegments } from "@/mocks";
import type { DocumentAiJobStatus, DocumentAiLanguage } from "@/types";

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
  createdAt: string;
}

export interface StoredCompanionThread {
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

export const INITIAL_BOOKS: AppBook[] = [
  {
    id: "book-little-prince",
    title: "The Little Prince",
    author: "Antoine de Saint-Exupéry",
    genre: "Fiction",
    coverUrl: "/images/covers/little-prince.jpg",
    progressPercentage: 68,
    chapterLabel: "Chapter 3",
    durationSeconds: 7200,
  },
  {
    id: "book-atomic-habits",
    title: "Atomic Habits",
    author: "James Clear",
    genre: "Self-Help",
    coverUrl: "/images/covers/atomic-habits.svg",
    progressPercentage: 72,
    chapterLabel: "Chapter 11",
    durationSeconds: 19800,
    isUploaded: true,
  },
  {
    id: "book-1984",
    title: "1984",
    author: "George Orwell",
    genre: "Fiction",
    coverUrl: "/images/covers/1984.svg",
    progressPercentage: 34,
    chapterLabel: "Part One, Ch. 6",
    durationSeconds: 28800,
    isUploaded: true,
  },
  {
    id: "book-dune",
    title: "Dune",
    author: "Frank Herbert",
    genre: "Fantasy",
    coverUrl: "/images/covers/dune.svg",
    progressPercentage: 18,
    chapterLabel: "Book I, Ch. 4",
    durationSeconds: 43200,
    isUploaded: true,
  },
  {
    id: "book-harry-potter",
    title: "Harry Potter",
    author: "J.K. Rowling",
    genre: "Fantasy",
    coverUrl: "/images/covers/harry-potter.svg",
    progressPercentage: 91,
    chapterLabel: "Chapter 16",
    durationSeconds: 31200,
    isUploaded: true,
  },
  {
    id: "book-alchemist",
    title: "The Alchemist",
    author: "Paulo Coelho",
    genre: "Fiction",
    coverUrl: "/images/covers/alchemist.svg",
    progressPercentage: 63,
    chapterLabel: "Part Two, Ch. 5",
    durationSeconds: 14400,
    isUploaded: true,
  },
];

export const INITIAL_PLAYLISTS: Playlist[] = [
  {
    id: "pl-fiction",
    name: "My Fiction Collection",
    description: "Atmospheric novels and timeless literary stories for evening listening.",
    coverUrl: "/images/covers/harry-potter.svg",
    bookIds: ["book-little-prince", "book-1984", "book-harry-potter"],
    totalDurationLabel: "8h 24m",
    isFavourite: true,
  },
  {
    id: "pl-self-improvement",
    name: "Self Improvement",
    description: "Focused habits, deep work, and thoughtful non-fiction.",
    coverUrl: "/images/welcome-artwork.jpg",
    bookIds: ["book-atomic-habits"],
    totalDurationLabel: "5h 12m",
    isFavourite: false,
  },
  {
    id: "pl-scifi",
    name: "Sci-Fi & Space",
    description: "Expansive worlds, desert planets, and speculative futures.",
    coverUrl: "/images/covers/dune.svg",
    bookIds: ["book-dune", "book-1984"],
    totalDurationLabel: "7h 50m",
    isFavourite: true,
  },
  {
    id: "pl-thrillers",
    name: "Thrillers",
    description: "Gripping mysteries and dystopian suspense.",
    coverUrl: "/images/covers/1984.svg",
    bookIds: ["book-1984"],
    totalDurationLabel: "5h 20m",
    isFavourite: false,
  },
  {
    id: "pl-classics",
    name: "Classics",
    description: "Enduring works that reward slow, attentive listening.",
    coverUrl: "/images/covers/little-prince.jpg",
    bookIds: ["book-little-prince", "book-1984"],
    totalDurationLabel: "10h 32m",
    isFavourite: false,
  },
  {
    id: "pl-weekend",
    name: "Weekend Listening",
    description: "Unrushed stories suited for quiet Saturday mornings.",
    coverUrl: "/images/covers/atomic-habits.svg",
    bookIds: ["book-little-prince", "book-atomic-habits"],
    totalDurationLabel: "4h 18m",
    isFavourite: false,
  },
  {
    id: "pl-favourites",
    name: "Favourite Stories",
    description: "Personal highlights and chapters worth revisiting.",
    coverUrl: "/images/covers/dune.svg",
    bookIds: ["book-harry-potter", "book-little-prince"],
    totalDurationLabel: "6h 44m",
    isFavourite: true,
  },
  {
    id: "pl-to-finish",
    name: "To Finish",
    description: "Books currently in progress across your queue.",
    coverUrl: "/images/welcome-artwork.jpg",
    bookIds: ["book-dune", "book-1984"],
    totalDurationLabel: "3h 12m",
    isFavourite: false,
  },
];

interface LibraryStoreState {
  hasHydrated: boolean;
  setHasHydrated: (hydrated: boolean) => void;
  books: AppBook[];
  parsedBooks: Record<string, StoredParsedBook>;
  readingPositions: Record<string, StoredReadingPosition>;
  companionThreads: Record<string, StoredCompanionThread>;
  playlists: Playlist[];
  favouriteBookIds: string[];
  uploadDialogOpen: boolean;
  setUploadDialogOpen: (open: boolean) => void;
  addUploadedBook: (book: AppBook) => void;
  saveParsedBook: (parsed: StoredParsedBook) => void;
  saveReadingPosition: (pos: StoredReadingPosition) => void;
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

export const useLibraryStore = create<LibraryStoreState>()(
  persist(
    (set) => ({
      hasHydrated: false,
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
      books: INITIAL_BOOKS,
      parsedBooks: {},
      readingPositions: {},
      companionThreads: {},
      playlists: INITIAL_PLAYLISTS,
      favouriteBookIds: ["book-little-prince", "book-harry-potter"],
      uploadDialogOpen: false,
      setUploadDialogOpen: (uploadDialogOpen) => set({ uploadDialogOpen }),
      addUploadedBook: (book) =>
        set((state) => ({
          books: [{ ...book, isUploaded: true }, ...state.books],
        })),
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
          const nextFurthest = Math.max(prevFurthest, pos.segmentIndex, pos.furthestSegmentIndex ?? 0);
          const pct =
            totalSegments > 0
              ? Math.min(100, Math.round(((pos.segmentIndex + 1) / totalSegments) * 100))
              : undefined;

          return {
            readingPositions: {
              ...state.readingPositions,
              [pos.bookId]: {
                ...pos,
                furthestSegmentIndex: nextFurthest,
              },
            },
            books:
              pct !== undefined
                ? state.books.map((b) =>
                    b.id === pos.bookId ? { ...b, progressPercentage: pct } : b
                  )
                : state.books,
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
          totalDurationLabel: "0h 00m",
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
    }),
    {
      name: "reamora-library-v1",
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
      partialize: (state) => ({
        books: state.books,
        parsedBooks: state.parsedBooks,
        readingPositions: state.readingPositions,
        companionThreads: state.companionThreads,
        playlists: state.playlists,
        favouriteBookIds: state.favouriteBookIds,
      }),
    }
  )
);

/**
 * Helper to resolve readable segments for a book (either Sarvam-parsed PDF or sample mock).
 */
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

  // Fallback sample segments for pre-seeded mock library books
  return mockTextSegments.slice(0, 4).map((seg, idx) => ({
    id: `${bookId}-sample-${idx}`,
    index: idx,
    sectionIndex: 1,
    sectionTitle: book.chapterLabel || "Chapter 1",
    pageNumber: idx + 1,
    type: "paragraph" as const,
    text: seg.text,
  }));
}
