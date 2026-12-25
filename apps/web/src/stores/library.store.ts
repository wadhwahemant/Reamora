import { create } from "zustand";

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
  books: AppBook[];
  playlists: Playlist[];
  favouriteBookIds: string[];
  uploadDialogOpen: boolean;
  setUploadDialogOpen: (open: boolean) => void;
  addUploadedBook: (book: AppBook) => void;
  toggleFavouriteBook: (bookId: string) => void;
  toggleFavouritePlaylist: (playlistId: string) => void;
  createPlaylist: (name: string, description?: string) => Playlist;
  renamePlaylist: (playlistId: string, name: string) => void;
  deletePlaylist: (playlistId: string) => void;
  addBookToPlaylist: (playlistId: string, bookId: string) => void;
  removeBookFromPlaylist: (playlistId: string, bookId: string) => void;
}

export const useLibraryStore = create<LibraryStoreState>((set) => ({
  books: INITIAL_BOOKS,
  playlists: INITIAL_PLAYLISTS,
  favouriteBookIds: ["book-little-prince", "book-harry-potter"],
  uploadDialogOpen: false,
  setUploadDialogOpen: (uploadDialogOpen) => set({ uploadDialogOpen }),
  addUploadedBook: (book) =>
    set((state) => ({
      books: [{ ...book, isUploaded: true }, ...state.books],
    })),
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
}));
