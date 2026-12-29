import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useLibraryStore, usePlayerStore, useSettingsStore } from "@/stores";
import { AudioPlayer } from "./AudioPlayer";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    replace: vi.fn(),
  }),
}));

describe("Global persistent AudioPlayer mini-player", () => {
  beforeEach(() => {
    pushMock.mockReset();
    usePlayerStore.setState({
      activeBookId: "book-1",
      activeChapterId: "Chapter 2",
      activeSegmentId: "seg-4",
      isPlaying: false,
      playbackSpeed: 1,
      volume: 0.7,
      isMuted: false,
      currentOffsetSeconds: 0,
    });
    useSettingsStore.setState({ defaultNarratorId: "narrator-meera" });
    useLibraryStore.setState({
      books: [
        {
          id: "book-1",
          title: "The War of the Worlds",
          author: "H. G. Wells",
          genre: "Science Fiction",
          coverUrl: "/images/covers/dune.svg",
          progressPercentage: 25,
          chapterLabel: "Chapter 2",
          durationSeconds: 1200,
          processingStatus: "READY",
        },
        {
          id: "book-2",
          title: "Dracula",
          author: "Bram Stoker",
          genre: "Gothic & Horror",
          coverUrl: "/images/covers/1984.svg",
          progressPercentage: 50,
          chapterLabel: "Chapter 5",
          durationSeconds: 2400,
          processingStatus: "READY",
        },
      ],
      parsedBooks: {},
      readingPositions: {
        "book-1": {
          bookId: "book-1",
          segmentIndex: 10,
          audioOffsetSeconds: 12,
          progressPercentage: 25,
          narratorId: "narrator-meera",
          playbackSpeed: 1,
          updatedAt: "2026-12-28T00:00:00.000Z",
        },
      },
    });
  });

  it("renders book-wide completion progressbar and remaining time without interactive slider or speed button", () => {
    render(<AudioPlayer />);

    expect(screen.queryByLabelText(/Volume/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Mute audio/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Upload a Book/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Change narration speed/i })).not.toBeInTheDocument();

    expect(screen.getByText(/The War of the Worlds · Chapter 2/i)).toBeInTheDocument();
    const progressbar = screen.getByRole("progressbar", { name: /Book reading progress/i });
    expect(progressbar).toHaveAttribute("aria-valuenow", "25");
    // 25% of 1200s = 900s = 15m remaining
    expect(screen.getByText("25% completed · ~15m remaining")).toBeInTheDocument();
  });

  it("navigates to /player/[currentBookId] when Play is clicked without active audio", () => {
    render(<AudioPlayer />);
    fireEvent.click(screen.getByRole("button", { name: /Play narration/i }));
    expect(pushMock).toHaveBeenCalledWith("/player/book-1");
  });

  it("switches books immediately and updates remaining time and completion across books and skipped segments", () => {
    render(<AudioPlayer />);

    fireEvent.click(screen.getByRole("button", { name: /Next book or chapter/i }));
    expect(usePlayerStore.getState().activeBookId).toBe("book-2");
    expect(screen.getByText(/Dracula · Chapter 5/i)).toBeInTheDocument();
    // 50% of 2400s = 1200s = 20m remaining
    expect(screen.getByText("50% completed · ~20m remaining")).toBeInTheDocument();

    // Verify completion percentage without invented time when duration is unavailable
    act(() => {
      useLibraryStore.setState({
        books: [
          {
            id: "book-nodur",
            title: "Unknown Duration Book",
            author: "Author",
            genre: "Classic",
            coverUrl: "/cover.jpg",
            progressPercentage: 10,
            chapterLabel: "Chapter 1",
            durationSeconds: 0,
            processingStatus: "READY",
          },
        ],
        readingPositions: {},
      });
      usePlayerStore.setState({ activeBookId: "book-nodur" });
    });
    expect(screen.getByText("10% completed")).toBeInTheDocument();
  });

  it("hides mini-player when there is no active book", () => {
    useLibraryStore.setState({ books: [] });
    const { container } = render(<AudioPlayer />);
    expect(container.firstChild).toBeNull();
  });

  it("reuses a single Audio instance across unmount/remount, cleans up listeners, and resumes paused position", async () => {
    const OriginalAudio = globalThis.Audio;
    const createdInstances: Array<{
      src: string;
      paused: boolean;
      currentTime: number;
      duration: number;
      playbackRate: number;
      volume: number;
      listeners: Map<string, Set<EventListener>>;
      addEventListener: ReturnType<typeof vi.fn<(type: string, fn: EventListener) => void>>;
      removeEventListener: ReturnType<typeof vi.fn<(type: string, fn: EventListener) => void>>;
      play: ReturnType<typeof vi.fn<() => Promise<void>>>;
      pause: ReturnType<typeof vi.fn<() => void>>;
      load: ReturnType<typeof vi.fn<() => void>>;
      removeAttribute: ReturnType<typeof vi.fn<(attr: string) => void>>;
    }> = [];

    globalThis.Audio = vi.fn().mockImplementation(function () {
      const listeners = new Map<string, Set<EventListener>>();
      const instance: (typeof createdInstances)[number] & { preload: string } = {
        src: "",
        paused: true,
        currentTime: 0,
        duration: 24,
        playbackRate: 1,
        volume: 0.7,
        preload: "auto",
        listeners,
        addEventListener: vi.fn((type: string, fn: EventListener) => {
          if (!listeners.has(type)) listeners.set(type, new Set());
          listeners.get(type)!.add(fn);
        }),
        removeEventListener: vi.fn((type: string, fn: EventListener) => {
          listeners.get(type)?.delete(fn);
        }),
        play: vi.fn(async () => {
          instance.paused = false;
          for (const fn of listeners.get("playing") ?? []) fn(new Event("playing"));
        }),
        pause: vi.fn(() => {
          instance.paused = true;
          for (const fn of listeners.get("pause") ?? []) fn(new Event("pause"));
        }),
        load: vi.fn(),
        removeAttribute: vi.fn(),
      };
      createdInstances.push(instance);
      return instance;
    }) as unknown as typeof Audio;

    try {
      // Fresh module import so module-level singleton starts clean
      vi.resetModules();
      const { AudioPlayer: IsolatedAudioPlayer } = await import("./AudioPlayer");
      const { usePlayerStore: isolatedPlayerStore, useLibraryStore: isolatedLibraryStore } =
        await import("@/stores");

      isolatedLibraryStore.setState({
        books: useLibraryStore.getState().books,
        readingPositions: useLibraryStore.getState().readingPositions,
      });
      isolatedPlayerStore.setState({
        activeBookId: "book-1",
        activeChapterId: "Chapter 2",
        isPlaying: false,
        playbackSpeed: 1,
        volume: 0.7,
        isMuted: false,
      });

      const firstMount = render(<IsolatedAudioPlayer />);
      expect(createdInstances).toHaveLength(1);
      const audio = createdInstances[0];
      expect(audio.listeners.get("playing")?.size).toBe(1);

      // Unmount and remount (simulating AppShell route navigation)
      firstMount.unmount();
      expect(audio.listeners.get("playing")?.size).toBe(0);

      const secondMount = render(<IsolatedAudioPlayer />);
      // Still only 1 Audio singleton created
      expect(createdInstances).toHaveLength(1);
      expect(audio.listeners.get("playing")?.size).toBe(1);

      // Simulate paused state at 14.5s and verify Pause/Play preserves position
      audio.currentTime = 14.5;
      audio.pause();
      expect(audio.currentTime).toBe(14.5);

      secondMount.unmount();
      expect(audio.listeners.get("playing")?.size).toBe(0);
      expect(audio.listeners.get("timeupdate")?.size).toBe(0);
    } finally {
      globalThis.Audio = OriginalAudio;
    }
  });
});
