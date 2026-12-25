"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout";
import { ROUTES } from "@/constants";
import { useLibraryStore, usePlayerStore, type AppBook } from "@/stores";
import { dailyQuotesMock, recommendedBooksMock } from "../mocks/dashboard.mock";
import { ContinueListening, selectContinueListeningItem } from "./ContinueListening";
import { DailyQuoteCard } from "./DailyQuoteCard";
import { RecentlyPlayedSection } from "./RecentlyPlayedSection";
import { RecommendedSection } from "./RecommendedSection";
import { VoiceModePromoCard } from "./VoiceModePromoCard";
import { type LibraryFilter, YourLibrarySection } from "./YourLibrarySection";

export function HomeDashboard() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>("Recently Added");

  const {
    books,
    readingPositions,
    favouriteBookIds,
    toggleFavouriteBook,
    setUploadDialogOpen,
  } = useLibraryStore();
  const { activeBookId, isPlaying, setActiveBook, togglePlay, setIsPlaying } = usePlayerStore();

  const continueItem = useMemo(
    () => selectContinueListeningItem(books, readingPositions),
    [books, readingPositions]
  );

  const recentItems = useMemo(() => {
    const bookMap = new Map(books.map((b) => [b.id, b]));
    return Object.values(readingPositions)
      .filter((pos) => bookMap.has(pos.bookId))
      .sort((a, b) => Date.parse(b.updatedAt || "0") - Date.parse(a.updatedAt || "0"))
      .slice(0, 4)
      .map((pos) => {
        const b = bookMap.get(pos.bookId)!;
        return {
          bookId: b.id,
          title: b.title,
          author: b.author,
          chapterLabel: pos.pageNumber ? `Page ${pos.pageNumber}` : b.chapterLabel,
          lastListenedLabel: `${Math.round(pos.progressPercentage ?? b.progressPercentage)}% read`,
          coverUrl: b.coverUrl,
        };
      });
  }, [books, readingPositions]);

  const libraryBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = continueItem ? books.filter((b) => b.id !== continueItem.bookId) : books;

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
  }, [books, continueItem, searchQuery, libraryFilter, favouriteBookIds]);

  const handleToggleContinuePlay = () => {
    if (!continueItem) return;
    if (activeBookId === continueItem.bookId) {
      togglePlay();
    } else {
      setActiveBook(continueItem.bookId, continueItem.chapterLabel);
      setIsPlaying(true);
      toast.message(`Playing "${continueItem.title}" (${continueItem.chapterLabel})`);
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
    router.push(ROUTES.PLAYER(book.id));
  };

  const handleResume = () => {
    if (!continueItem) return;
    router.push(ROUTES.PLAYER(continueItem.bookId));
  };

  return (
    <AppShell searchQuery={searchQuery} onSearchChange={setSearchQuery}>
      <div className="space-y-6">
        {/* Top Row: Continue Listening + Daily Literary Quote */}
        <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-[1.25fr_1fr]">
          <ContinueListening
            item={continueItem}
            isPlaying={Boolean(continueItem && isPlaying && activeBookId === continueItem.bookId)}
            onTogglePlay={handleToggleContinuePlay}
            onResume={handleResume}
            onViewAll={() => router.push(ROUTES.LIBRARY)}
            onUploadBook={() => setUploadDialogOpen(true)}
          />

          <DailyQuoteCard item={dailyQuotesMock[0]} />
        </div>

        {/* Paid Interactive Voice & Reading Mode Showcase + Pricing */}
        <VoiceModePromoCard
          targetBookId={continueItem?.bookId ?? books[0]?.id ?? null}
          targetBookTitle={continueItem?.title ?? books[0]?.title ?? null}
          onOpenVoiceInPlayer={(bookId) =>
            router.push(`${ROUTES.PLAYER(bookId)}?voice=1`)
          }
          onUploadBook={() => setUploadDialogOpen(true)}
        />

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

        {/* Dynamic Listening History (from readingPositions) */}
        {recentItems.length > 0 && (
          <RecentlyPlayedSection
            items={recentItems}
            onSelectBook={(item) => router.push(ROUTES.PLAYER(item.bookId))}
          />
        )}

        {/* Bottom Row: Recommended for You */}
        <RecommendedSection
          items={recommendedBooksMock}
          onSelectBook={(item) =>
            toast.info(`"${item.title}" by ${item.author}`, {
              description: `${item.genre} · Upload your copy anytime to listen`,
            })
          }
          onViewAll={() => router.push(ROUTES.EXPLORE)}
        />
      </div>
    </AppShell>
  );
}
