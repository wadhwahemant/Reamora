import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ContinueListening, selectContinueListeningItem } from "./ContinueListening";
import type { AppBook, StoredReadingPosition } from "@/stores";

describe("ContinueListening dynamic selection", () => {
  const books: AppBook[] = [
    {
      id: "book-a",
      title: "Earlier Book",
      author: "Author A",
      genre: "Fiction",
      coverUrl: "/images/covers/dune.svg",
      progressPercentage: 80,
      chapterLabel: "Chapter 8",
      durationSeconds: 3600,
    },
    {
      id: "book-b",
      title: "Latest Resumed Book",
      author: "Author B",
      genre: "Non-Fiction",
      coverUrl: "/images/covers/sapiens.svg",
      progressPercentage: 35,
      chapterLabel: "Chapter 2",
      durationSeconds: 3600,
    },
  ];

  it("picks the most recently updated entry from readingPositions", () => {
    const readingPositions: Record<string, StoredReadingPosition> = {
      "book-a": {
        bookId: "book-a",
        segmentIndex: 5,
        audioOffsetSeconds: 12,
        narratorId: "11110000-0000-4000-8000-000000000001",
        playbackSpeed: 1,
        progressPercentage: 80,
        updatedAt: "2026-12-25T10:00:00.000Z",
      },
      "book-b": {
        bookId: "book-b",
        segmentIndex: 2,
        audioOffsetSeconds: 45,
        narratorId: "11110000-0000-4000-8000-000000000001",
        playbackSpeed: 1,
        progressPercentage: 35,
        pageNumber: 7,
        updatedAt: "2026-12-26T00:15:00.000Z",
      },
    };

    const selected = selectContinueListeningItem(books, readingPositions);
    expect(selected).not.toBeNull();
    expect(selected?.bookId).toBe("book-b");
    expect(selected?.title).toBe("Latest Resumed Book");
    expect(selected?.progressPercentage).toBe(35);

    render(
      <ContinueListening
        item={selected}
        isPlaying={false}
        onTogglePlay={vi.fn()}
        onResume={vi.fn()}
        onViewAll={vi.fn()}
      />
    );

    expect(screen.getByText("Latest Resumed Book")).toBeInTheDocument();
    expect(screen.getByText(/35% listened/)).toBeInTheDocument();
  });

  it("renders empty upload state when user has no books yet", () => {
    expect(selectContinueListeningItem([], {})).toBeNull();

    render(
      <ContinueListening
        item={null}
        isPlaying={false}
        onTogglePlay={vi.fn()}
        onResume={vi.fn()}
        onViewAll={vi.fn()}
        onUploadBook={vi.fn()}
      />
    );

    expect(screen.getByText("No active audiobook yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Upload PDF" })).toBeInTheDocument();
  });
});
