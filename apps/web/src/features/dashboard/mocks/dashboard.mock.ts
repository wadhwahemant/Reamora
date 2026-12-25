export interface DashboardContinueListeningItem {
  bookId: string;
  title: string;
  author: string;
  chapterLabel: string;
  progressPercentage: number;
  coverUrl: string;
}

export interface DashboardBookItem {
  id: string;
  title: string;
  author: string;
  progressPercentage: number;
  coverUrl: string;
  chapterLabel: string;
}

export interface DailyQuoteItem {
  id: string;
  quote: string;
  bookTitle: string;
  author: string;
}

export interface RecommendedBookItem {
  id: string;
  title: string;
  author: string;
  genre: string;
  coverUrl: string;
  chapterLabel: string;
}

export interface RecentlyPlayedItem {
  bookId: string;
  title: string;
  author: string;
  chapterLabel: string;
  lastListenedLabel: string;
  coverUrl: string;
}

export const dashboardUser = {
  name: "Aryan",
  email: "aryan@reamora.app",
};

export const continueListeningMock: DashboardContinueListeningItem = {
  bookId: "book-little-prince",
  title: "The Little Prince",
  author: "Antoine de Saint-Exupéry",
  chapterLabel: "Chapter 3",
  progressPercentage: 68,
  coverUrl: "/images/covers/little-prince.jpg",
};

// Mock literary quotes from fictional works (no invented quotes attributed to real authors)
export const dailyQuotesMock: DailyQuoteItem[] = [
  {
    id: "quote-1",
    quote:
      "Every harbour remembers the ships that never returned, if only someone listens closely enough.",
    bookTitle: "The Midnight Cartographer",
    author: "Elena Vance",
  },
  {
    id: "quote-2",
    quote:
      "A calm system does not compete with the task at hand; it recedes until needed and speaks only with clear intent.",
    bookTitle: "Designing Calm Systems",
    author: "Siddharth Rao",
  },
];

export const recommendedBooksMock: RecommendedBookItem[] = [
  {
    id: "rec-hail-mary",
    title: "Project Hail Mary",
    author: "Andy Weir",
    genre: "Sci-Fi",
    coverUrl: "/images/covers/project-hail-mary.svg",
    chapterLabel: "Chapter 1",
  },
  {
    id: "rec-ikigai",
    title: "Ikigai",
    author: "Héctor García & Francesc Miralles",
    genre: "Self-Help",
    coverUrl: "/images/covers/ikigai.svg",
    chapterLabel: "Chapter 1",
  },
  {
    id: "rec-sapiens",
    title: "Sapiens",
    author: "Yuval Noah Harari",
    genre: "History",
    coverUrl: "/images/covers/sapiens.svg",
    chapterLabel: "Part One",
  },
];

export const recentlyPlayedMock: RecentlyPlayedItem[] = [
  {
    bookId: "book-little-prince",
    title: "The Little Prince",
    author: "Antoine de Saint-Exupéry",
    chapterLabel: "Chapter 3",
    lastListenedLabel: "Today, 8:15 PM",
    coverUrl: "/images/covers/little-prince.jpg",
  },
  {
    bookId: "book-atomic-habits",
    title: "Atomic Habits",
    author: "James Clear",
    chapterLabel: "Chapter 11",
    lastListenedLabel: "Yesterday",
    coverUrl: "/images/covers/atomic-habits.svg",
  },
  {
    bookId: "book-harry-potter",
    title: "Harry Potter",
    author: "J.K. Rowling",
    chapterLabel: "Chapter 16",
    lastListenedLabel: "2 days ago",
    coverUrl: "/images/covers/harry-potter.svg",
  },
];
