"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout";
import { ROUTES } from "@/constants";
import { useLibraryStore, usePlayerStore, type AppBook } from "@/stores";
import {
  continueListeningMock,
  dailyQuotesMock,
  recentlyPlayedMock,
  recommendedBooksMock,
} from "../mocks/dashboard.mock";
import { ContinueListening } from "./ContinueListening";
import { DailyQuoteCard } from "./DailyQuoteCard";
import { RecentlyPlayedSection } from "./RecentlyPlayedSection";
import { RecommendedSection } from "./RecommendedSection";
import { type LibraryFilter, YourLibrarySection } from "./YourLibrarySection";

export function HomeDashboard() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>("Recently Added");

  const { books, favouriteBookIds, toggleFavouriteBook } = useLibraryStore();
  const { activeBookId, isPlaying, setActiveBook, togglePlay, setIsPlaying } = usePlayerStore();

  const libraryBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = books.filter((b) => b.id !== continueListeningMock.bookId);

    if (libraryFilter === "Most Listened") {
      list = [...list].sort((a, b) => b.progressPercentage - a.progressPercentage);
    } else if (libraryFilter === "Favorites") {
      list = list.filter((b) => favouriteBookIds.includes(b.id));
    }

    if (q) {
      list = list.filter(
        (b) => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)
      );
    }

    return list.slice(0, 5);
  }, [books, searchQuery, libraryFilter, favouriteBookIds]);

  const handleToggleContinuePlay = () => {
    if (activeBookId === continueListeningMock.bookId) {
      togglePlay();
    } else {
      setActiveBook(continueListeningMock.bookId, continueListeningMock.chapterLabel);
      setIsPlaying(true);
      toast.message(
        `Playing "${continueListeningMock.title}" (${continueListeningMock.chapterLabel})`
      );
    }
  };

  const handleToggleBookPlay = (book: AppBook) => {
    if (activeBookId === book.id) {
      togglePlay();
    } else {
      setActiveBook(book.id, book.chapterLabel);
      setIsPlaying(true);
      toast.message(`Playing "${book.title}" — ${book.chapterLabel}`);
    }
  };

  const handleOpenBook = (book: AppBook) => {
    setActiveBook(book.id, book.chapterLabel);
    setIsPlaying(true);
    toast.message(`Now playing "${book.title}"`, {
      description: `${book.chapterLabel} · ${book.progressPercentage}% completed`,
    });
  };

  const handleResume = () => {
    setActiveBook(continueListeningMock.bookId, continueListeningMock.chapterLabel);
    setIsPlaying(true);
    toast.message(`Resumed "${continueListeningMock.title}"`, {
      description: `${continueListeningMock.chapterLabel} · ${continueListeningMock.progressPercentage}% listened`,
    });
  };

  return (
    <AppShell searchQuery={searchQuery} onSearchChange={setSearchQuery}>
      <div className="space-y-6">
        {/* Top Row: Continue Listening + Daily Literary Quote */}
        <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-[1.25fr_1fr]">
          <ContinueListening
            item={continueListeningMock}
            isPlaying={isPlaying && activeBookId === continueListeningMock.bookId}
            onTogglePlay={handleToggleContinuePlay}
            onResume={handleResume}
            onViewAll={() => router.push(ROUTES.LIBRARY)}
          />

          <DailyQuoteCard item={dailyQuotesMock[0]} />
        </div>

        {/* Middle Row: Your Library Grid with Filters */}
        <YourLibrarySection
          books={libraryBooks}
          filter={libraryFilter}
          onFilterChange={setLibraryFilter}
          activeBookId={activeBookId}
          isPlaying={isPlaying}
          favouriteBookIds={favouriteBookIds}
          onTogglePlay={handleToggleBookPlay}
          onToggleFavourite={(id) => {
            toggleFavouriteBook(id);
            toast.success("Updated favourites.");
          }}
          onOpenBook={handleOpenBook}
          onViewAll={() => router.push(ROUTES.LIBRARY)}
        />

        {/* Bottom Row: Recommended for You */}
        <RecommendedSection
          items={recommendedBooksMock}
          onSelectBook={(item) =>
            toast.info(`"${item.title}" by ${item.author}`, {
              description: `${item.genre} · Available in Explore`,
            })
          }
          onViewAll={() => router.push(ROUTES.EXPLORE)}
        />

        {/* Compact Listening History */}
        <RecentlyPlayedSection
          items={recentlyPlayedMock}
          onSelectBook={(item) => {
            setActiveBook(item.bookId, item.chapterLabel);
            setIsPlaying(true);
            toast.message(`Resumed "${item.title}" — ${item.chapterLabel}`);
          }}
        />
      </div>
    </AppShell>
  );
}
