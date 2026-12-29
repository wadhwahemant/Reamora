import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

  it("does not auto-play audio on answer, plays on Listen to response, stops on Stop voice, and cleans up on close", async () => {
    const playMock = vi.fn().mockResolvedValue(undefined);
    const pauseMock = vi.fn();
    const OriginalAudio = globalThis.Audio;
    globalThis.Audio = vi.fn().mockImplementation(function () {
      return {
        play: playMock,
        pause: pauseMock,
        currentTime: 0,
        onended: null,
        onerror: null,
      };
    }) as unknown as typeof Audio;

    try {
      useSettingsStore.getState().setCompanionVoiceEnabled(true);

      const streamSpy = vi.spyOn(services.companion, "streamMessage").mockResolvedValue({
        userMessage: {
          id: "u-msg-audio-1",
          conversationId,
          role: "USER",
          content: "Explain this paragraph",
          inputType: "TEXT",
          createdAt: new Date().toISOString(),
        },
        assistantMessage: {
          id: "a-msg-audio-1",
          conversationId,
          role: "ASSISTANT",
          content: "This paragraph introduces the setting.",
          inputType: "TEXT",
          audioUrl: null,
          createdAt: new Date().toISOString(),
        },
      });
      const speakSpy = vi
        .spyOn(services.companion, "speakWithCompanionVoice")
        .mockResolvedValue({
          audioUrl: "https://storage.local/companion-1.mp3",
          narratorName: "Meera Iyer",
        });

      const { rerender } = render(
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

      fireEvent.click(screen.getByRole("button", { name: "Explain this paragraph" }));
      await waitFor(() => {
        expect(screen.getByText("This paragraph introduces the setting.")).toBeInTheDocument();
      });

      // Must request TEXT mode and NOT auto-play audio
      expect(streamSpy).toHaveBeenCalledWith(expect.objectContaining({ responseMode: "TEXT" }));
      expect(speakSpy).not.toHaveBeenCalled();
      expect(playMock).not.toHaveBeenCalled();

      // Click "Listen to response" -> plays audio & switches to "Stop voice"
      fireEvent.click(screen.getByRole("button", { name: /Listen to response/i }));
      await waitFor(() => {
        expect(speakSpy).toHaveBeenCalledTimes(1);
        expect(playMock).toHaveBeenCalledTimes(1);
      });
      expect(screen.getByRole("button", { name: "Stop voice" })).toBeInTheDocument();

      // Click "Stop voice" -> pauses audio & resets to "Listen to response"
      fireEvent.click(screen.getByRole("button", { name: "Stop voice" }));
      expect(pauseMock).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("button", { name: /Listen to response/i })).toBeInTheDocument();

      // Play again, then close drawer -> stops audio cleanly
      fireEvent.click(screen.getByRole("button", { name: /Listen to response/i }));
      await waitFor(() => expect(playMock).toHaveBeenCalledTimes(2));

      rerender(
        <StoryCompanionDrawer
          open={false}
          onOpenChange={vi.fn()}
          bookId={bookId}
          bookTitle="Field Notes"
          bookAuthor="Test Author"
          segments={segments}
          currentSegmentIndex={0}
        />
      );
      expect(pauseMock).toHaveBeenCalledTimes(2);
    } finally {
      globalThis.Audio = OriginalAudio;
    }
  });

  it("records voice via mic button near Send, transcribes into input for review/editing, and cancels cleanly", async () => {
    const trackStopMock = vi.fn();
    const getUserMediaMock = vi.fn().mockResolvedValue({
      getTracks: () => [{ stop: trackStopMock }],
    });

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: getUserMediaMock },
    });

    class MockMediaRecorder {
      mimeType = "audio/webm";
      state = "inactive";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob(["voice-bytes"], { type: "audio/webm" }) });
        this.onstop?.();
      }
    }

    vi.stubGlobal("MediaRecorder", MockMediaRecorder);

    const transcribeSpy = vi.spyOn(services.companion, "transcribeSpeech").mockResolvedValue({
      transcript: "What did she mean by dipped suddenly down?",
      language_code: "en-IN",
      model: "saaras:v4",
      mode: "transcribe",
      request_id: "req-comp-1",
    });

    const streamSpy = vi.spyOn(services.companion, "streamMessage").mockResolvedValue({
      userMessage: {
        id: "u-msg-mic-1",
        conversationId,
        role: "USER",
        content: "What did she mean by dipped suddenly down? In chapter 1",
        inputType: "TEXT",
        createdAt: new Date().toISOString(),
      },
      assistantMessage: {
        id: "a-msg-mic-1",
        conversationId,
        role: "ASSISTANT",
        content: "The rabbit-hole turned sharply downward.",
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

    // 1. Start and cancel recording -> must not transcribe
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Record voice question" }));
    });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cancel voice recording" })).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Cancel voice recording" }));
    });
    expect(transcribeSpy).not.toHaveBeenCalled();
    expect(trackStopMock).toHaveBeenCalled();

    // 2. Start and stop recording -> transcribes into textarea without auto-sending
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Record voice question" }));
    });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Stop recording voice question" })).toBeInTheDocument();
    });

    expect(screen.getByRole("button", { name: "Send question" })).toBeDisabled();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Stop recording voice question" }));
    });

    await waitFor(() => {
      expect(transcribeSpy).toHaveBeenCalledWith(
        expect.any(Blob),
        expect.objectContaining({ fileName: "companion-question.webm" })
      );
    });

    const textarea = screen.getByLabelText("Question for Story Companion") as HTMLTextAreaElement;
    expect(textarea.value).toBe("What did she mean by dipped suddenly down?");
    expect(streamSpy).not.toHaveBeenCalled();

    // User can edit transcribed draft and click Send
    fireEvent.change(textarea, {
      target: { value: `${textarea.value} In chapter 1` },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send question" }));

    await waitFor(() => {
      expect(streamSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          content: "What did she mean by dipped suddenly down? In chapter 1",
        })
      );
    });
  });

  it("displays microphone permission error cleanly in Story Companion composer", async () => {
    vi.stubGlobal("MediaRecorder", class {});
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi
          .fn()
          .mockRejectedValue(new DOMException("Permission denied", "NotAllowedError")),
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

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Record voice question" }));
    });

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/Microphone permission was denied/i);
    });
  });
});
