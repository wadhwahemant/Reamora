import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { services } from "@/services";
import { useAuthStore, useLibraryStore, useSettingsStore } from "@/stores";
import { StoryCompanionDrawer } from "@/features/companion/components/StoryCompanionDrawer";
import { LibraryView } from "./LibraryView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
  usePathname: () => "/library",
}));

vi.mock("@/components/layout", () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

describe("Delete Book UI & Companion Bulbul voice playback", () => {
  const bookId = "22222222-2222-4222-8222-222222222222";

  beforeEach(() => {
    useAuthStore.setState({
      isAuthenticated: true,
      hasCheckedSession: true,
      user: {
        id: "11111111-1111-4111-8111-111111111111",
        email: "aryan@reamora.app",
        displayName: "Aryan",
        avatarUrl: null,
        createdAt: "2026-12-26T00:00:00.000Z",
        updatedAt: "2026-12-26T00:00:00.000Z",
      },
    });
  });

  it("removes a book from LibraryView via services.library.deleteBook", async () => {
    const deleteSpy = vi.spyOn(services.library, "deleteBook").mockResolvedValue(undefined);
    useLibraryStore.getState().resetLibrary();
    useLibraryStore.getState().addUploadedBook({
      id: bookId,
      title: "Book To Remove",
      author: "Author X",
      genre: "Uploaded",
      coverUrl: "/images/covers/dune.svg",
      progressPercentage: 10,
      chapterLabel: "Chapter 1",
      durationSeconds: 1800,
      isUploaded: true,
    });

    render(<LibraryView />);

    fireEvent.click(screen.getByRole("tab", { name: "Books" }));
    expect(screen.getByText("Book To Remove")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "More options for Book To Remove" }));
    const deleteMenuBtn = await screen.findByText("Delete Book");
    fireEvent.click(deleteMenuBtn);

    const confirmBtn = await screen.findByRole("button", { name: "Delete Book" });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(bookId);
    });
    expect(useLibraryStore.getState().books).toHaveLength(0);
  });

  it("plays Companion response voice using companionVoiceId from settings store", async () => {
    useSettingsStore.getState().setCompanionVoiceId("11110000-0000-4000-8000-000000000003");
    vi.spyOn(services.companion, "listConversations").mockResolvedValue([]);
    const speakSpy = vi
      .spyOn(services.companion, "speakWithCompanionVoice")
      .mockResolvedValue({
        audioUrl: "https://example.supabase.co/companion.mp3",
        narratorName: "Meera Iyer",
      });

    const playMock = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal(
      "Audio",
      vi.fn().mockImplementation(function AudioMock() {
        return {
          play: playMock,
          pause: vi.fn(),
          onended: null,
          onerror: null,
        };
      })
    );

    useLibraryStore.getState().setCompanionMessages(bookId, [
      {
        id: "msg-assistant-1",
        role: "assistant",
        content: "The pilot draws a boa constrictor swallowing an elephant.",
        createdAt: "2026-12-26T00:00:00.000Z",
      },
    ]);

    const segments: BookNarrationSegment[] = [
      {
        id: "seg-1",
        index: 0,
        sectionIndex: 1,
        sectionTitle: "Chapter 1",
        pageNumber: 1,
        type: "paragraph",
        text: "Sample segment",
      },
    ];

    render(
      <StoryCompanionDrawer
        open={true}
        onOpenChange={vi.fn()}
        bookId={bookId}
        bookTitle="The Little Prince"
        bookAuthor="Antoine"
        segments={segments}
        currentSegmentIndex={0}
      />
    );

    const listenBtn = screen.getByRole("button", { name: /Listen with Meera Iyer/i });
    fireEvent.click(listenBtn);

    await waitFor(() => {
      expect(speakSpy).toHaveBeenCalledWith(
        "11110000-0000-4000-8000-000000000003",
        "The pilot draws a boa constrictor swallowing an elephant."
      );
    });
    expect(playMock).toHaveBeenCalled();
  });
});
