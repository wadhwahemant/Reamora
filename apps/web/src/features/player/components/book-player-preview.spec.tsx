import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { seedDevPreviewLibrary } from "@/lib/dev-preview";
import { services } from "@/services";
import { useAuthStore, useLibraryStore } from "@/stores";
import { BookPlayerView } from "./BookPlayerView";

const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    replace: replaceMock,
  }),
  usePathname: () => "/player/book-1",
  useSearchParams: () => new URLSearchParams(),
}));

describe("BookPlayerView in Development Preview Mode", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_DEV_PREVIEW_MODE", "true");
    useLibraryStore.getState().resetLibrary();
    useAuthStore.setState({
      user: {
        id: "00000000-0000-4000-8000-0000000000d1",
        email: "dev-preview@reamora.local",
        displayName: "Dev Preview Reader",
        avatarUrl: null,
        role: "USER",
        createdAt: "2026-12-26T00:00:00.000Z",
        updatedAt: "2026-12-26T00:00:00.000Z",
      },
      isAuthenticated: true,
      isDevPreview: true,
      hasCheckedSession: true,
      isLoading: false,
    });
    seedDevPreviewLibrary();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("renders /player/book-1 with sample chapters and no repeated initialization loops", async () => {
    const getBookSpy = vi.spyOn(services.library, "getBookById");
    const getSegmentsSpy = vi.spyOn(services.library, "getBookSegments");

    render(<BookPlayerView bookId="book-1" />);

    const headings = await screen.findAllByRole("heading", {
      name: "The Midnight Cartographer",
    });
    expect(headings.length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Chapter 1: The Salt-Stained Drawer/i).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Open audio player" })).toBeInTheDocument();

    // Wait a tick to ensure no infinite useEffect loop fires
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    expect(getBookSpy).not.toHaveBeenCalled();
    expect(getSegmentsSpy).not.toHaveBeenCalled();
  });

  it("shows unavailable-audio state instead of simulating playback when clicking Play in preview", async () => {
    render(<BookPlayerView bookId="book-1" />);

    // Expand collapsed audio player, then click Play in preview
    fireEvent.click(await screen.findByRole("button", { name: "Open audio player" }));
    const playBtn = await screen.findByRole("button", { name: "Play narration" });
    fireEvent.click(playBtn);

    expect(
      await screen.findByText(/unavailable in Dev Preview/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play narration" })).toBeInTheDocument();
  });

  it("updates reading position stably when selecting segments without re-triggering loader", async () => {
    const getBookSpy = vi.spyOn(services.library, "getBookById");
    const saveProgressSpy = vi.spyOn(services.progress, "saveProgress");

    render(<BookPlayerView bookId="book-1" />);
    await screen.findAllByRole("heading", { name: "The Midnight Cartographer" });

    fireEvent.click(screen.getByRole("button", { name: "Open audio player" }));
    const nextBtn = screen.getByRole("button", { name: "Next segment" });
    fireEvent.click(nextBtn);

    await waitFor(() => {
      const pos = useLibraryStore.getState().readingPositions["book-1"];
      expect(pos?.segmentIndex).toBe(1);
    });

    expect(saveProgressSpy).toHaveBeenCalled();
    expect(getBookSpy).not.toHaveBeenCalled();
  });

  it("renders Book not found gracefully for missing bookId without looping", async () => {
    const getBookSpy = vi.spyOn(services.library, "getBookById");

    render(<BookPlayerView bookId="missing-book-999" />);

    expect(await screen.findByRole("heading", { name: "Book not found" })).toBeInTheDocument();
    expect(getBookSpy).toHaveBeenCalledTimes(1);
  });

  it("renders empty-segments state gracefully when a book has no parsed segments", async () => {
    useLibraryStore.setState((state) => ({
      books: [
        {
          id: "empty-book-1",
          title: "Empty Draft",
          author: "Test Author",
          genre: "Uploaded",
          coverUrl: "/images/covers/atomic-habits.svg",
          progressPercentage: 0,
          chapterLabel: "Chapter 1",
          durationSeconds: 3600,
        },
        ...state.books,
      ],
    }));

    vi.spyOn(services.library, "getBookById").mockResolvedValue({
      id: "empty-book-1",
      userId: "u-1",
      title: "Empty Draft",
      author: "Test Author",
      description: null,
      isbn: null,
      publisher: null,
      language: "en",
      coverUrl: null,
      fileName: "empty.pdf",
      fileSize: 1000,
      totalPages: 1,
      totalChapters: 0,
      estimatedDurationSeconds: 60,
      processingStatus: "READY",
      processingError: null,
      categories: ["Uploaded"],
      createdAt: "2026-12-26T00:00:00.000Z",
      updatedAt: "2026-12-26T00:00:00.000Z",
    });
    vi.spyOn(services.library, "getBookChapters").mockResolvedValue([]);
    vi.spyOn(services.library, "getBookSegments").mockResolvedValue([]);
    vi.spyOn(services.progress, "getProgressByBookId").mockResolvedValue(null);

    render(<BookPlayerView bookId="empty-book-1" />);

    expect(
      await screen.findByText(/No readable text segments yet/i)
    ).toBeInTheDocument();
  });

  it("toggles collapsible Chapters drawer, renders two-row audio dock, and paginates without dropping segments", async () => {
    const { paginateBookSegments } = await import("./BookReaderPage");
    const parsed = useLibraryStore.getState().parsedBooks["book-1"];
    const pages = paginateBookSegments(parsed.segments);
    const uniqueSegments = new Set(
      pages.flatMap((p) => p.items.map((i) => i.globalIndex))
    );
    expect(uniqueSegments.size).toBe(parsed.segments.length);

    render(<BookPlayerView bookId="book-1" />);
    await screen.findAllByRole("heading", { name: "The Midnight Cartographer" });

    // Minimal floating header + AI controls
    const chaptersBtn = screen.getByRole("button", { name: "Toggle Chapters sidebar" });
    expect(chaptersBtn).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Open Story Companion" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Appearance Studio" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Clarify Aloud/i })).not.toBeInTheDocument();

    // Collapsed by default: floating Open audio player button is visible, dock is hidden
    const openPlayerBtn = screen.getByRole("button", { name: "Open audio player" });
    expect(openPlayerBtn).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByLabelText("Book Player Controls")).not.toBeInTheDocument();

    // Expand audio player dock
    fireEvent.click(openPlayerBtn);
    expect(screen.getByLabelText("Book Player Controls")).toBeInTheDocument();
    expect(screen.getByLabelText("Book reading progress")).toBeInTheDocument();
    expect(screen.getByText(/% completed/i)).toBeInTheDocument();
    expect(screen.getByText(/Page \d+ of \d+/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Playback speed")).toBeInTheDocument();
    expect(screen.getByLabelText("Volume")).toBeInTheDocument();
    expect(screen.getByLabelText("Select narrator")).toBeInTheDocument();

    // Collapse audio player dock without unmounting <audio>
    fireEvent.click(screen.getByRole("button", { name: "Collapse audio player" }));
    expect(screen.queryByLabelText("Book Player Controls")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open audio player" })).toBeInTheDocument();

    // Open Chapters drawer
    fireEvent.click(chaptersBtn);
    expect(chaptersBtn).toHaveAttribute("aria-expanded", "true");
    expect(
      await screen.findByRole("complementary", { name: "Chapter Table of Contents" })
    ).toBeInTheDocument();
  });

  it("computes character-weighted entire-book progress continuously and seeks to the right segment", async () => {
    const {
      buildBookProgressIndex,
      computeBookProgressPercentage,
      findSegmentIndexForPercentage,
    } = await import("../utils/book-progress");

    const weightedSegments = [
      {
        id: "s1",
        index: 0,
        sectionIndex: 1,
        sectionTitle: "Ch 1",
        pageNumber: 1,
        type: "paragraph" as const,
        text: "A".repeat(100),
      },
      {
        id: "s2",
        index: 1,
        sectionIndex: 1,
        sectionTitle: "Ch 1",
        pageNumber: 1,
        type: "paragraph" as const,
        text: "B".repeat(300),
      },
      {
        id: "s3",
        index: 2,
        sectionIndex: 2,
        sectionTitle: "Ch 2",
        pageNumber: 2,
        type: "paragraph" as const,
        text: "C".repeat(600),
      },
    ];

    const idx = buildBookProgressIndex(weightedSegments);
    expect(idx.totalChars).toBe(1000);

    // Halfway through s1 (100 chars out of 1000) -> 5%
    expect(computeBookProgressPercentage(idx, 0, 5, 10)).toBeCloseTo(5, 1);
    // Start of s2 -> 10% (continuous, does not reset to 0)
    expect(computeBookProgressPercentage(idx, 1, 0, 10)).toBeCloseTo(10, 1);
    // Halfway through s3 (400 + 300 = 700 chars) -> 70%
    expect(computeBookProgressPercentage(idx, 2, 5, 10)).toBeCloseTo(70, 1);

    // Seeking to 25% lands in s2 (100..400); seeking to 65% lands in s3 (400..1000)
    expect(findSegmentIndexForPercentage(idx, 25)).toBe(1);
    expect(findSegmentIndexForPercentage(idx, 65)).toBe(2);
  });

  it("activates and exits browser Fullscreen API on the reader container and syncs with fullscreenchange", async () => {
    render(<BookPlayerView bookId="book-1" />);

    const backdrop = await screen.findByTestId("book-player-backdrop");
    let currentFullscreenElement: Element | null = null;

    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => currentFullscreenElement,
    });

    const requestFullscreenMock = vi.fn().mockImplementation(async () => {
      currentFullscreenElement = backdrop;
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    const exitFullscreenMock = vi.fn().mockImplementation(async () => {
      currentFullscreenElement = null;
      document.dispatchEvent(new Event("fullscreenchange"));
    });

    Object.defineProperty(backdrop, "requestFullscreen", {
      configurable: true,
      value: requestFullscreenMock,
    });
    Object.defineProperty(document, "exitFullscreen", {
      configurable: true,
      value: exitFullscreenMock,
    });

    const enterBtn = screen.getByRole("button", { name: "Enter full-screen reading mode" });
    fireEvent.click(enterBtn);

    await waitFor(() => {
      expect(requestFullscreenMock).toHaveBeenCalledTimes(1);
      expect(
        screen.getByRole("button", { name: "Exit full-screen reading mode" })
      ).toBeInTheDocument();
    });

    // Non-essential header is hidden while essential playback remains available
    expect(screen.queryByRole("button", { name: "Toggle Chapters sidebar" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play narration" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Exit full-screen reading mode" }));

    await waitFor(() => {
      expect(exitFullscreenMock).toHaveBeenCalledTimes(1);
      expect(
        screen.getByRole("button", { name: "Enter full-screen reading mode" })
      ).toBeInTheDocument();
    });
  });

  it("renders minimal 3-part bottom controls, moves Settings out of top toolbar, and opens Ask Your Narrator on CapsLock", async () => {
    render(<BookPlayerView bookId="book-1" />);

    await screen.findByTestId("book-player-backdrop");

    // 3-button bottom bar: Translate (left), Expand arrow (center), Settings (right)
    expect(
      screen.queryByText("Press CAPS LOCK to ask your narrator anything")
    ).not.toBeInTheDocument();
    const translateBtn = screen.getByRole("button", { name: "Translate Book" });
    const expandBtn = screen.getByRole("button", { name: "Open audio player" });
    const settingsBtns = screen.getAllByRole("button", { name: "Appearance Studio" });
    expect(settingsBtns).toHaveLength(1);
    expect(translateBtn.compareDocumentPosition(expandBtn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(expandBtn.compareDocumentPosition(settingsBtns[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Cluttered buttons removed from bottom bar
    expect(screen.queryByRole("button", { name: /Listen/i })).not.toBeInTheDocument();
    expect(screen.queryByText("Clarify Aloud")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open Interactive Voice Mode" })).not.toBeInTheDocument();

    // Alt+A opens Ask Your Narrator
    fireEvent.keyDown(window, { key: "a", code: "KeyA", altKey: true });
    expect(
      await screen.findByRole("dialog", { name: "Ask Your Narrator" })
    ).toBeInTheDocument();
  });
});
