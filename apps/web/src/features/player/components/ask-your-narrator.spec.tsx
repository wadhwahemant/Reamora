import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { services } from "@/services";
import { useLibraryStore } from "@/stores";
import { AskYourNarratorPanel } from "./AskYourNarratorPanel";

const SAMPLE_SEGMENTS: BookNarrationSegment[] = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    index: 0,
    sectionIndex: 1,
    sectionTitle: "Chapter 1: The Beacon",
    pageNumber: 1,
    type: "paragraph",
    text: "Mira climbed the spiral stairs with the brass lantern.",
  },
  {
    id: "11111111-1111-4111-8111-111111111102",
    index: 1,
    sectionIndex: 1,
    sectionTitle: "Chapter 1: The Beacon",
    pageNumber: 1,
    type: "paragraph",
    text: "She remembered her grandfather's warning about the storm.",
  },
];

describe("AskYourNarratorPanel", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useLibraryStore.getState().resetLibrary();

    class MockAudio {
      src = "";
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      play = vi.fn().mockResolvedValue(undefined);
      pause = vi.fn();
    }
    vi.stubGlobal("Audio", MockAudio);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("handles Pause -> Ask -> Spoken Bulbul Answer (same narrator, pauses book) -> Resume Narration", async () => {
    const createConversationSpy = vi
      .spyOn(services.companion, "createConversation")
      .mockResolvedValue({
        id: "11111111-1111-4111-8111-111111111191",
        bookId: "book-1",
        userId: "user-1",
        title: "Ask Narrator",
        companionMode: "BALANCED",
        spoilerPermission: false,
        createdAt: "2026-12-26T00:00:00.000Z",
        updatedAt: "2026-12-26T00:00:00.000Z",
      });

    const streamMessageSpy = vi
      .spyOn(services.companion, "streamMessage")
      .mockImplementation(async (params) => {
        params.onToken("Mira is honoring her grandfather's duty at the lighthouse.");
        return {
          userMessage: {
            id: "u-1",
            conversationId: "11111111-1111-4111-8111-111111111191",
            role: "USER",
            content: "Why did she climb the stairs?",
            inputType: "TEXT",
            createdAt: "2026-12-26T00:00:00.000Z",
          },
          assistantMessage: {
            id: "a-1",
            conversationId: "11111111-1111-4111-8111-111111111191",
            role: "ASSISTANT",
            content: "Mira is honoring her grandfather's duty at the lighthouse.",
            inputType: "TEXT",
            createdAt: "2026-12-26T00:00:00.000Z",
          },
          spoilerShield: {
            active: true,
            currentSegmentIndex: 1,
            permittedMaxSegmentIndex: 1,
            totalSegments: 2,
            restrictedFutureContent: false,
            effectiveScope: "CURRENT_PASSAGE",
            currentSectionTitle: "Chapter 1: The Beacon",
          },
        };
      });

    const speakSpy = vi
      .spyOn(services.companion, "speakWithCompanionVoice")
      .mockResolvedValue({
        audioUrl: "data:audio/mpeg;base64,bW9jay1tcDM=",
        narratorName: "Rohan Mehta",
      });

    const onBeforePlayAnswer = vi.fn();
    const onResumeNarration = vi.fn();
    const onCloseKeepPaused = vi.fn();

    render(
      <AskYourNarratorPanel
        open={true}
        bookId="book-1"
        bookTitle="The Lighthouse Between Stars"
        segments={SAMPLE_SEGMENTS}
        currentSegmentIndex={1}
        narratorId="rohan-mehta"
        pausedSnapshot={{
          wasPlaying: true,
          segmentIndex: 1,
          offsetSeconds: 14.2,
          narratorId: "rohan-mehta",
        }}
        onBeforePlayAnswer={onBeforePlayAnswer}
        onResumeNarration={onResumeNarration}
        onCloseKeepPaused={onCloseKeepPaused}
      />
    );

    const input = screen.getByLabelText("Question for narrator");
    fireEvent.change(input, { target: { value: "Why did she climb the stairs?" } });
    fireEvent.click(screen.getByLabelText("Send question to narrator"));

    await waitFor(() => {
      expect(
        screen.getByText("Mira is honoring her grandfather's duty at the lighthouse.")
      ).toBeInTheDocument();
    });

    expect(createConversationSpy).toHaveBeenCalledTimes(1);
    expect(streamMessageSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: "11111111-1111-4111-8111-111111111191",
        interactionMode: "NARRATOR_ASK",
        currentSegmentId: SAMPLE_SEGMENTS[1].id,
      })
    );

    fireEvent.click(screen.getByRole("button", { name: /Listen/i }));

    await waitFor(() => {
      expect(onBeforePlayAnswer).toHaveBeenCalled();
      expect(speakSpy).toHaveBeenCalledWith(
        "11110000-0000-4000-8000-000000000001",
        "Mira is honoring her grandfather's duty at the lighthouse."
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Resume Narration/i }));
    expect(onResumeNarration).toHaveBeenCalledTimes(1);
  });

  it("transcribes voice input via Saaras into draft for editing without auto-submitting", async () => {
    const getUserMediaMock = vi.fn().mockResolvedValue({
      getTracks: () => [{ stop: vi.fn() }],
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

    const transcribeSpy = vi
      .spyOn(services.companion, "transcribeSpeech")
      .mockResolvedValue({
        transcript: "Who is Mira's grandfather?",
        language_code: "en-IN",
        model: "saaras:v4",
        mode: "transcribe",
        request_id: "req-1",
      });

    const streamMessageSpy = vi.spyOn(services.companion, "streamMessage");

    render(
      <AskYourNarratorPanel
        open={true}
        bookId="book-1"
        bookTitle="The Lighthouse Between Stars"
        segments={SAMPLE_SEGMENTS}
        currentSegmentIndex={0}
        narratorId="aarohi-sharma"
        pausedSnapshot={{
          wasPlaying: false,
          segmentIndex: 0,
          offsetSeconds: 0,
          narratorId: "aarohi-sharma",
        }}
        onBeforePlayAnswer={vi.fn()}
        onResumeNarration={vi.fn()}
        onCloseKeepPaused={vi.fn()}
      />
    );

    await act(async () => {
      fireEvent.click(screen.getByLabelText("Record voice question"));
    });

    await waitFor(() => {
      expect(screen.getByLabelText("Stop recording")).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByLabelText("Stop recording"));
    });

    await waitFor(() => {
      expect(transcribeSpy).toHaveBeenCalledTimes(1);
    });

    const textarea = screen.getByLabelText("Question for narrator") as HTMLTextAreaElement;
    expect(textarea.value).toBe("Who is Mira's grandfather?");
    expect(streamMessageSpy).not.toHaveBeenCalled();

    fireEvent.change(textarea, {
      target: { value: "Who is Mira's grandfather in Chapter 1?" },
    });
    expect(textarea.value).toBe("Who is Mira's grandfather in Chapter 1?");
  });

  it("shows a clear message on microphone permission denial and keeps text answer on TTS failure", async () => {
    vi.stubGlobal("MediaRecorder", class {});
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockRejectedValue(
          new DOMException("Permission denied", "NotAllowedError")
        ),
      },
    });

    vi.spyOn(services.companion, "createConversation").mockResolvedValue({
      id: "11111111-1111-4111-8111-111111111192",
      bookId: "book-1",
      userId: "user-1",
      title: "Ask Narrator",
      companionMode: "BALANCED",
      spoilerPermission: false,
      createdAt: "2026-12-26T00:00:00.000Z",
      updatedAt: "2026-12-26T00:00:00.000Z",
    });

    vi.spyOn(services.companion, "streamMessage").mockImplementation(async () => ({
      userMessage: {
        id: "u-2",
        conversationId: "11111111-1111-4111-8111-111111111192",
        role: "USER",
        content: "What happened?",
        inputType: "TEXT",
        createdAt: "2026-12-26T00:00:00.000Z",
      },
      assistantMessage: {
        id: "a-2",
        conversationId: "11111111-1111-4111-8111-111111111192",
        role: "ASSISTANT",
        content: "She lit the beacon before the storm.",
        inputType: "TEXT",
        createdAt: "2026-12-26T00:00:00.000Z",
      },
    }));

    vi.spyOn(services.companion, "speakWithCompanionVoice").mockRejectedValue(
      new Error("Bulbul service unavailable")
    );

    render(
      <AskYourNarratorPanel
        open={true}
        bookId="book-1"
        bookTitle="The Lighthouse Between Stars"
        segments={SAMPLE_SEGMENTS}
        currentSegmentIndex={0}
        narratorId="aarohi-sharma"
        pausedSnapshot={null}
        onBeforePlayAnswer={vi.fn()}
        onResumeNarration={vi.fn()}
        onCloseKeepPaused={vi.fn()}
      />
    );

    await act(async () => {
      fireEvent.click(screen.getByLabelText("Record voice question"));
    });

    await waitFor(() => {
      expect(screen.getByText(/Microphone permission was denied/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Question for narrator"), {
      target: { value: "What happened?" },
    });
    fireEvent.click(screen.getByLabelText("Send question to narrator"));

    await waitFor(() => {
      expect(
        screen.getByText("She lit the beacon before the storm.")
      ).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Listen/i }));
    });

    // Written answer remains visible even if Bulbul fails
    expect(
      screen.getByText("She lit the beacon before the storm.")
    ).toBeInTheDocument();
  });

  it("toggles Spoiler Shield and triggers Keep Paused on close", async () => {
    const convUuid = "11111111-1111-4111-8111-111111111193";
    useLibraryStore.getState().setCompanionConversationId("book-1", convUuid);

    const updateSpoilerSpy = vi
      .spyOn(services.companion, "updateSpoilerPermission")
      .mockResolvedValue({
        id: convUuid,
        bookId: "book-1",
        userId: "user-1",
        title: "Ask Narrator",
        companionMode: "BALANCED",
        spoilerPermission: true,
        createdAt: "2026-12-26T00:00:00.000Z",
        updatedAt: "2026-12-26T00:00:00.000Z",
      });

    const onCloseKeepPaused = vi.fn();

    render(
      <AskYourNarratorPanel
        open={true}
        bookId="book-1"
        bookTitle="The Lighthouse Between Stars"
        segments={SAMPLE_SEGMENTS}
        currentSegmentIndex={0}
        narratorId="aarohi-sharma"
        pausedSnapshot={{
          wasPlaying: true,
          segmentIndex: 0,
          offsetSeconds: 5,
          narratorId: "aarohi-sharma",
        }}
        onBeforePlayAnswer={vi.fn()}
        onResumeNarration={vi.fn()}
        onCloseKeepPaused={onCloseKeepPaused}
      />
    );

    expect(screen.getByText(/Spoiler Shield:\s*ON/i)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^Unlock$/i }));
    });

    await waitFor(() => {
      expect(screen.getByText(/Spoiler Shield:\s*OFF/i)).toBeInTheDocument();
    });
    expect(updateSpoilerSpy).toHaveBeenCalledWith(convUuid, true);

    fireEvent.click(screen.getByRole("button", { name: /Keep Paused/i }));
    expect(onCloseKeepPaused).toHaveBeenCalledTimes(1);
  });
});
