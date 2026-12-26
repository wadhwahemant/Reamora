import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { services } from "@/services";
import { useLibraryStore, useSettingsStore } from "@/stores";
import { StoryCompanionDrawer } from "./StoryCompanionDrawer";

describe("StoryCompanionDrawer context scope & spoiler unlocking", () => {
  const bookId = "22222222-2222-4222-8222-222222222222";
  const conversationId = "55555555-5555-4555-8555-555555555555";
  const segments: BookNarrationSegment[] = [
    {
      id: "33333333-3333-4333-8333-333333333331",
      index: 0,
      sectionIndex: 1,
      sectionTitle: "Chapter 1",
      pageNumber: 1,
      type: "paragraph",
      text: "Opening clarity paragraph.",
    },
    {
      id: "33333333-3333-4333-8333-333333333332",
      index: 1,
      sectionIndex: 2,
      sectionTitle: "Chapter 2",
      pageNumber: 2,
      type: "paragraph",
      text: "Future plot revelation.",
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

  it("lets the reader choose Read So Far or unlock Full Book context cleanly", async () => {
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

    const streamSpy = vi
      .spyOn(services.companion, "streamMessage")
      .mockResolvedValue({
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
          content: "Here is a clear summary of Chapter 1 so far.",
          inputType: "TEXT",
          audioUrl: null,
          createdAt: new Date().toISOString(),
        },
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

    expect(screen.getByRole("button", { name: "Smart" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "This Passage" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Read So Far" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Full Book" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Read So Far" }));
    fireEvent.click(screen.getByRole("button", { name: "Summarize what I've read so far" }));

    await waitFor(() => {
      expect(streamSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId,
          contextScope: "READ_SUMMARY",
        })
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Full Book" }));

    await waitFor(() => {
      expect(updateSpoilerSpy).toHaveBeenCalledWith(conversationId, true);
    });
    expect(screen.getByText(/Spoiler Protection: OFF/i)).toBeInTheDocument();
  });

  it("triggers Define Word, Explain Paragraph, and Summarize Chapter Reader Help actions", async () => {
    let helpSeq = 0;
    const streamSpy = vi
      .spyOn(services.companion, "streamMessage")
      .mockImplementation(async (params) => {
        helpSeq += 1;
        return {
          userMessage: {
            id: `u-msg-help-${helpSeq}`,
            conversationId,
            role: "USER",
            content: params.content,
            inputType: "TEXT",
            createdAt: new Date().toISOString(),
          },
          assistantMessage: {
            id: `a-msg-help-${helpSeq}`,
            conversationId,
            role: "ASSISTANT",
            content: `Reader Help response ${helpSeq} grounded in Chapter 1.`,
            inputType: "TEXT",
            audioUrl: null,
            createdAt: new Date().toISOString(),
          },
        };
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

    // 1. Define Word
    fireEvent.click(screen.getByRole("button", { name: "Define Word" }));
    const wordInput = screen.getByLabelText("Word or phrase to define");
    fireEvent.change(wordInput, { target: { value: "clarity" } });
    fireEvent.click(screen.getByRole("button", { name: "Define" }));

    await waitFor(() => {
      expect(streamSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId,
          contextScope: "CURRENT_PASSAGE",
          helpAction: "DEFINE_WORD",
          targetText: "clarity",
        })
      );
    });

    // 2. Explain Paragraph
    fireEvent.click(screen.getByRole("button", { name: "Explain Paragraph" }));

    await waitFor(() => {
      expect(streamSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId,
          contextScope: "CURRENT_PASSAGE",
          helpAction: "EXPLAIN_PARAGRAPH",
          targetText: "Opening clarity paragraph.",
        })
      );
    });

    // 3. Summarize Chapter
    fireEvent.click(screen.getByRole("button", { name: "Summarize Chapter" }));

    await waitFor(() => {
      expect(streamSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId,
          contextScope: "READ_SUMMARY",
          helpAction: "SUMMARIZE_CHAPTER",
        })
      );
    });
  });
});
