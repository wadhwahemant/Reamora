import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { services } from "@/services";
import { useLibraryStore, useSettingsStore } from "@/stores";
import { StoryCompanionDrawer } from "./StoryCompanionDrawer";

describe("StoryCompanionDrawer layout, spoiler protection & scrolling", () => {
  const bookId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const conversationId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

  const segments: BookNarrationSegment[] = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      index: 0,
      sectionIndex: 0,
      sectionTitle: "Chapter 1",
      type: "paragraph",
      text: "Opening clarity paragraph.",
      pageNumber: 1,
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      index: 1,
      sectionIndex: 0,
      sectionTitle: "Chapter 1",
      type: "paragraph",
      text: "Second paragraph.",
      pageNumber: 1,
    },
    {
      id: "33333333-3333-4333-8333-333333333333",
      index: 2,
      sectionIndex: 1,
      sectionTitle: "Chapter 2",
      type: "paragraph",
      text: "Future twist paragraph.",
      pageNumber: 2,
    },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
    useSettingsStore.getState().setCompanionVoiceEnabled(false);
    useLibraryStore.getState().resetLibrary();
    useLibraryStore.getState().setCompanionConversationId(bookId, conversationId);
    useLibraryStore.getState().setCompanionSpoilerProtection(bookId, true);
    vi.spyOn(services.companion, "listConversations").mockResolvedValue([]);
  });

  it("renders scrollable message list, unlocks spoilers, and allows dismissing the spoiler card", async () => {
    const streamSpy = vi.spyOn(services.companion, "streamMessage").mockResolvedValue({
      userMessage: {
        id: "u-msg-1",
        conversationId,
        role: "USER",
        content: "Summarize what I've read so far",
        inputType: "TEXT",
        createdAt: new Date().toISOString(),
      },
      assistantMessage: {
        id: "a-msg-1",
        conversationId,
        role: "ASSISTANT",
        content: "Here is your grounded summary.",
        inputType: "TEXT",
        audioUrl: null,
        createdAt: new Date().toISOString(),
      },
    });
    const updateSpoilerSpy = vi
      .spyOn(services.companion, "updateSpoilerPermission")
      .mockResolvedValue({
        id: conversationId,
        bookId,
        userId: "u-1",
        title: "Story Companion",
        companionMode: "BALANCED",
        spoilerPermission: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

    render(
      <StoryCompanionDrawer
        open={true}
        onOpenChange={vi.fn()}
        bookId={bookId}
        bookTitle="Field Notes"
        bookAuthor="Test Author"
        segments={segments}
        currentSegmentIndex={0}
      />
    );

    const scrollRegion = screen.getByTestId("companion-messages-scroll");
    expect(scrollRegion).toHaveClass("min-h-0", "flex-1", "overflow-y-auto");

    // Scope/help filter pills should not be rendered
    expect(screen.queryByRole("button", { name: "Smart" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Define Word" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Summarize what I've read so far" }));

    await waitFor(() => {
      expect(streamSpy).toHaveBeenCalled();
    });
    expect(screen.getByText("Here is your grounded summary.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("switch", { name: "Toggle spoiler protection" }));

    await waitFor(() => {
      expect(updateSpoilerSpy).toHaveBeenCalledWith(conversationId, true);
    });
    expect(screen.getByText(/Spoiler Protection: OFF/i)).toBeInTheDocument();

    // Dismiss the Spoiler Protection card via X button
    fireEvent.click(screen.getByRole("button", { name: "Dismiss spoiler protection" }));
    expect(screen.queryByText(/Spoiler Protection:/i)).not.toBeInTheDocument();
  });
});
