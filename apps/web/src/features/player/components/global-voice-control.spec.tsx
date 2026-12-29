import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NARRATORS_MOCK } from "@/features/narrators";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { services } from "@/services";
import { useSettingHistoryStore } from "@/stores/setting-history.store";
import {
  DEFAULT_NARRATION_SPEED,
  DEFAULT_NARRATOR_ID,
  useSettingsStore,
} from "@/stores/settings.store";
import { DEFAULT_READER_APPEARANCE } from "../config/reader-appearance";
import { useGlobalVoiceControl } from "../hooks/use-global-voice-control";
import { useInteractionPauseManager } from "../hooks/use-interaction-pause";
import {
  markAudioPlaying,
  markInteractionCompleted,
  markPlayInvoked,
  markResumeRequested,
  markTargetAudioReady,
} from "../lib/narration-latency";
import {
  executeRegisteredPlayerAction,
  type PlayerActionContext,
} from "../lib/player-action-registry";
import { GlobalVoiceControlOverlay } from "./GlobalVoiceControlOverlay";

describe("Global Voice Control — Action Registry & Interaction Pause Manager", () => {
  const segments: BookNarrationSegment[] = [
    {
      id: "seg-1",
      index: 0,
      sectionIndex: 1,
      sectionTitle: "Chapter 1: Down the Rabbit-Hole",
      type: "paragraph",
      text: "Alice was beginning to get very tired. Her sister sat beside her. She peeked into the book.",
      pageNumber: 1,
    },
    {
      id: "seg-2",
      index: 1,
      sectionIndex: 1,
      sectionTitle: "Chapter 1: Down the Rabbit-Hole",
      type: "paragraph",
      text: "There were no pictures or conversations in it.",
      pageNumber: 2,
    },
  ];

  function createMockCtx(overrides?: Partial<PlayerActionContext>): PlayerActionContext {
    return {
      segments,
      currentSegmentIndex: 0,
      currentPage: 1,
      totalPages: 2,
      isPlaying: true,
      volume: 0.6,
      playbackSpeed: 1,
      narratorId: NARRATORS_MOCK[0].id,
      narrators: NARRATORS_MOCK,
      readerAppearance: DEFAULT_READER_APPEARANCE,
      togglePlay: vi.fn().mockResolvedValue(undefined),
      pauseAtCurrentPosition: vi.fn(),
      resumeFromSnapshot: vi.fn().mockResolvedValue(undefined),
      goToSegment: vi.fn(),
      goToReaderPage: vi.fn(async (p: number) => ({
        ok: true,
        pageNumber: p,
        totalPages: 50,
      })),
      nextSegment: vi.fn(),
      previousSegment: vi.fn(),
      setVolume: vi.fn(),
      setPlaybackSpeed: vi.fn(),
      changeNarrator: vi.fn(),
      updateReaderAppearance: vi.fn(),
      openAppearanceStudio: vi.fn(),
      openStoryCompanionWithQuestion: vi.fn(),
      enterFullscreen: vi.fn().mockResolvedValue({ ok: true }),
      exitFullscreen: vi.fn().mockResolvedValue({ ok: true }),
      goToDashboard: vi.fn(),
      ...overrides,
    };
  }

  it("executes all real-world voice command scenarios accurately (page, line, bg red, highlight red, font, fullscreen, dashboard, companion)", async () => {
    const ctx = createMockCtx({ totalPages: 50 });

    // 1. "Pause narration."
    const pauseRes = await executeRegisteredPlayerAction("pause", {}, ctx);
    expect(ctx.pauseAtCurrentPosition).toHaveBeenCalledTimes(1);
    expect(pauseRes.keepPaused).toBe(true);

    // 2. "Go to page 12, line 3 and read from there."
    const pageRes = await executeRegisteredPlayerAction(
      "go_to_page",
      { pageNumber: 12, lineNumber: 3, autoPlay: true },
      ctx
    );
    expect(ctx.goToReaderPage).toHaveBeenCalledWith(12, { lineNumber: 3, autoPlay: true });
    expect(pageRes.status).toBe("EXECUTED");
    expect(pageRes.keepPaused).toBe(true);

    // 3. "Go to the third line." (on current page 1)
    await executeRegisteredPlayerAction("jump_to_line", { lineNumber: 3 }, ctx);
    expect(ctx.goToReaderPage).toHaveBeenCalledWith(1, { lineNumber: 3, autoPlay: true });

    // 4. "Increase volume by one."
    await executeRegisteredPlayerAction("adjust_volume", { delta: 1 }, ctx);
    expect(ctx.setVolume).toHaveBeenCalledWith(0.7);

    // 5. "Change narrator to Rohan."
    await executeRegisteredPlayerAction("change_narrator", { narratorName: "Rohan" }, ctx);
    expect(ctx.changeNarrator).toHaveBeenCalledWith(NARRATORS_MOCK[1].id);

    // 6. "Change background color to red." vs "Change highlight color to red."
    await executeRegisteredPlayerAction("change_theme", { themeQuery: "red" }, ctx);
    expect(ctx.updateReaderAppearance).toHaveBeenCalledWith({
      backgroundMode: "custom",
      customBackgroundHex: "#8c1d24",
    });

    await executeRegisteredPlayerAction("change_highlight_color", { colorQuery: "red" }, ctx);
    expect(ctx.updateReaderAppearance).toHaveBeenCalledWith({
      highlightMode: "custom",
      customHighlightHex: "#df7983",
    });

    // 7. "Make the font bigger."
    await executeRegisteredPlayerAction("change_font_size", { delta: 1 }, ctx);
    expect(ctx.updateReaderAppearance).toHaveBeenCalledWith({ bodySizePx: 22 });

    // 8. Fullscreen + blocked fullscreen reporting
    const fsOk = await executeRegisteredPlayerAction("enter_fullscreen", {}, ctx);
    expect(fsOk.status).toBe("EXECUTED");
    const blockedCtx = createMockCtx({
      enterFullscreen: vi.fn().mockResolvedValue({ ok: false, error: "Blocked by browser" }),
    });
    const fsBlocked = await executeRegisteredPlayerAction("enter_fullscreen", {}, blockedCtx);
    expect(fsBlocked.status).toBe("ERROR");

    // 9. "Go back to dashboard."
    const dashRes = await executeRegisteredPlayerAction("go_to_dashboard", {}, ctx);
    expect(ctx.goToDashboard).toHaveBeenCalledTimes(1);
    expect(dashRes.status).toBe("EXECUTED");

    // 10. "Why is Alice bored?" -> Story Companion
    const compRes = await executeRegisteredPlayerAction(
      "ask_companion",
      {},
      ctx,
      "Why is Alice bored?"
    );
    expect(compRes.status).toBe("COMPANION");
    expect(ctx.openStoryCompanionWithQuestion).toHaveBeenCalledWith("Why is Alice bored?");
  });

  it("blocks unregistered actions and asks for clarification", async () => {
    const ctx = createMockCtx();
    const res = await executeRegisteredPlayerAction("eval_js", {}, ctx);
    expect(res.status).toBe("CLARIFICATION");
  });

  it("pauses on nested interactions, resumes only if previously playing, and never resumes manual pauses", () => {
    const mockSnap = { segmentIndex: 0, offsetSeconds: 5 };
    const pauseFn = vi.fn().mockReturnValue(mockSnap);
    const resumeFn = vi.fn().mockResolvedValue(undefined);

    const { result, rerender } = renderHook(
      ({ isPlaying }) =>
        useInteractionPauseManager({
          isPlaying,
          pauseAtCurrentPosition: pauseFn,
          resumeFromSnapshot: resumeFn,
        }),
      { initialProps: { isPlaying: true } }
    );

    // Start nested interactions while playing
    act(() => {
      result.current.beginInteraction("voice-control");
      result.current.beginInteraction("appearance-studio");
    });
    expect(pauseFn).toHaveBeenCalledTimes(1);

    // Ending only one keeps narration paused
    act(() => {
      result.current.endInteraction("voice-control");
    });
    expect(resumeFn).not.toHaveBeenCalled();

    // Ending the last interaction resumes
    act(() => {
      result.current.endInteraction("appearance-studio");
    });
    expect(resumeFn).toHaveBeenCalledTimes(1);

    // If manually paused, interaction must NOT auto-resume
    resumeFn.mockClear();
    rerender({ isPlaying: false });
    act(() => {
      result.current.beginInteraction("voice-control");
      result.current.endInteraction("voice-control");
    });
    expect(resumeFn).not.toHaveBeenCalled();
  });

  it("renders on-screen Tap to Speak, Stop & Send, and Cancel controls across recording states", () => {
    const onStart = vi.fn();
    const onStopAndSend = vi.fn();
    const onCancel = vi.fn();

    const { rerender } = render(
      <GlobalVoiceControlOverlay
        phase="IDLE"
        statusMessage="Hold CAPS LOCK to control your book."
        transcript=""
        showOnboardingHint={false}
        onStartListening={onStart}
        onStopAndSend={onStopAndSend}
        onRetry={vi.fn()}
        onCancel={onCancel}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Tap to speak voice command" }));
    expect(onStart).toHaveBeenCalledTimes(1);

    rerender(
      <GlobalVoiceControlOverlay
        phase="LISTENING"
        statusMessage="Listening..."
        transcript=""
        showOnboardingHint={false}
        onStartListening={onStart}
        onStopAndSend={onStopAndSend}
        onRetry={vi.fn()}
        onCancel={onCancel}
      />
    );

    expect(screen.getByText("Listening...")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Stop & Send/i }));
    expect(onStopAndSend).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("renders Undo button in SUCCESS state when canUndo is true", () => {
    const onUndo = vi.fn();
    render(
      <GlobalVoiceControlOverlay
        phase="SUCCESS"
        statusMessage="Background colour updated (red)."
        transcript="Change background to red"
        showOnboardingHint={false}
        canUndo={true}
        onStartListening={vi.fn()}
        onStopAndSend={vi.fn()}
        onRetry={vi.fn()}
        onCancel={vi.fn()}
        onUndo={onUndo}
      />
    );

    const undoBtn = screen.getByRole("button", { name: /Undo/i });
    fireEvent.click(undoBtn);
    expect(onUndo).toHaveBeenCalledTimes(1);
  });
});

describe("Global Voice Control — Universal Setting History, Undo & Reset", () => {
  const segments: BookNarrationSegment[] = [
    {
      id: "seg-1",
      index: 0,
      sectionIndex: 1,
      sectionTitle: "Chapter 1",
      type: "paragraph",
      text: "Hello world.",
      pageNumber: 1,
    },
  ];

  function createStatefulCtx(): PlayerActionContext {
    const ctx: PlayerActionContext = {
      segments,
      currentSegmentIndex: 0,
      currentPage: 1,
      totalPages: 5,
      isPlaying: false,
      volume: 0.7,
      playbackSpeed: 1,
      narratorId: NARRATORS_MOCK[0].id,
      narrators: NARRATORS_MOCK,
      readerAppearance: { ...DEFAULT_READER_APPEARANCE },
      togglePlay: vi.fn().mockResolvedValue(undefined),
      pauseAtCurrentPosition: vi.fn(),
      resumeFromSnapshot: vi.fn().mockResolvedValue(undefined),
      goToSegment: vi.fn(),
      goToReaderPage: vi.fn().mockResolvedValue({ ok: true, pageNumber: 1, totalPages: 5 }),
      nextSegment: vi.fn(),
      previousSegment: vi.fn(),
      setVolume: vi.fn((vol) => {
        ctx.volume = vol;
      }),
      setPlaybackSpeed: vi.fn((speed) => {
        ctx.playbackSpeed = speed;
      }),
      changeNarrator: vi.fn((id) => {
        ctx.narratorId = id;
      }),
      updateReaderAppearance: vi.fn((patch) => {
        ctx.readerAppearance = { ...ctx.readerAppearance, ...patch };
      }),
      openAppearanceStudio: vi.fn(),
      openStoryCompanionWithQuestion: vi.fn(),
      enterFullscreen: vi.fn().mockResolvedValue({ ok: true }),
      exitFullscreen: vi.fn().mockResolvedValue({ ok: true }),
      goToDashboard: vi.fn(),
    };
    return ctx;
  }

  beforeEach(() => {
    useSettingHistoryStore.getState().clear();
    useSettingsStore.setState({ savedPreferencesSnapshot: null });
  });

  it("changes background to red and undoes back to previous background", async () => {
    const ctx = createStatefulCtx();
    const initialBg = {
      backgroundMode: ctx.readerAppearance.backgroundMode,
      backgroundPresetId: ctx.readerAppearance.backgroundPresetId,
      customBackgroundHex: ctx.readerAppearance.customBackgroundHex,
    };

    const changeRes = await executeRegisteredPlayerAction(
      "change_theme",
      { themeQuery: "red" },
      ctx
    );
    expect(changeRes.status).toBe("EXECUTED");
    expect(ctx.readerAppearance.backgroundMode).toBe("custom");
    expect(ctx.readerAppearance.customBackgroundHex).toBe("#8c1d24");

    const undoRes = await executeRegisteredPlayerAction(
      "undo_setting",
      { target: "background" },
      ctx
    );
    expect(undoRes.status).toBe("EXECUTED");
    expect(ctx.readerAppearance.backgroundMode).toBe(initialBg.backgroundMode);
    expect(ctx.readerAppearance.backgroundPresetId).toBe(initialBg.backgroundPresetId);
    expect(ctx.readerAppearance.customBackgroundHex).toBe(initialBg.customBackgroundHex);
  });

  it("supports undo for font, font size, narrator, playback speed, and highlight colour", async () => {
    const ctx = createStatefulCtx();

    // Font
    const prevFont = ctx.readerAppearance.fontFamily;
    await executeRegisteredPlayerAction("change_font", { fontQuery: "georgia" }, ctx);
    expect(ctx.readerAppearance.fontFamily).toBe("georgia");
    await executeRegisteredPlayerAction("undo_setting", { target: "fontFamily" }, ctx);
    expect(ctx.readerAppearance.fontFamily).toBe(prevFont);

    // Font size
    const prevSize = ctx.readerAppearance.bodySizePx;
    await executeRegisteredPlayerAction("change_font_size", { sizePx: 24 }, ctx);
    expect(ctx.readerAppearance.bodySizePx).toBe(24);
    await executeRegisteredPlayerAction("undo_setting", { target: "fontSize" }, ctx);
    expect(ctx.readerAppearance.bodySizePx).toBe(prevSize);

    // Narrator
    const prevNarrator = ctx.narratorId;
    const secondNarrator = NARRATORS_MOCK[1];
    await executeRegisteredPlayerAction(
      "change_narrator",
      { narratorName: secondNarrator.name },
      ctx
    );
    expect(ctx.narratorId).toBe(secondNarrator.id);
    await executeRegisteredPlayerAction("undo_setting", { target: "narrator" }, ctx);
    expect(ctx.narratorId).toBe(prevNarrator);

    // Playback speed
    const prevSpeed = ctx.playbackSpeed;
    await executeRegisteredPlayerAction("set_speed", { speed: 1.5 }, ctx);
    expect(ctx.playbackSpeed).toBe(1.5);
    await executeRegisteredPlayerAction("undo_setting", { target: "playbackSpeed" }, ctx);
    expect(ctx.playbackSpeed).toBe(prevSpeed);

    // Highlight colour
    const prevHl = ctx.readerAppearance.highlightPresetId;
    await executeRegisteredPlayerAction("change_highlight_color", { colorQuery: "red" }, ctx);
    expect(ctx.readerAppearance.highlightMode).toBe("custom");
    await executeRegisteredPlayerAction("undo_setting", { target: "highlight" }, ctx);
    expect(ctx.readerAppearance.highlightMode).toBe("preset");
    expect(ctx.readerAppearance.highlightPresetId).toBe(prevHl);
  });

  it("supports two consecutive changes and undoing twice", async () => {
    const ctx = createStatefulCtx();
    const initialSize = ctx.readerAppearance.bodySizePx;

    await executeRegisteredPlayerAction("change_font_size", { sizePx: 22 }, ctx);
    await executeRegisteredPlayerAction("change_font_size", { sizePx: 26 }, ctx);
    expect(ctx.readerAppearance.bodySizePx).toBe(26);

    await executeRegisteredPlayerAction("undo_setting", { target: "latest" }, ctx);
    expect(ctx.readerAppearance.bodySizePx).toBe(22);

    await executeRegisteredPlayerAction("undo_setting", { target: "latest" }, ctx);
    expect(ctx.readerAppearance.bodySizePx).toBe(initialSize);
  });

  it("does not add undo history entries for failed or unchanged operations", async () => {
    const ctx = createStatefulCtx();

    const failedNarrator = await executeRegisteredPlayerAction(
      "change_narrator",
      { narratorName: "NonExistentNarratorXYZ" },
      ctx
    );
    expect(failedNarrator.status).toBe("CLARIFICATION");
    expect(useSettingHistoryStore.getState().entries).toHaveLength(0);

    const unchangedSpeed = await executeRegisteredPlayerAction(
      "set_speed",
      { speed: ctx.playbackSpeed },
      ctx
    );
    expect(unchangedSpeed.status).toBe("EXECUTED");
    expect(unchangedSpeed.undoEntryId).toBeUndefined();
    expect(useSettingHistoryStore.getState().entries).toHaveLength(0);
  });

  it("distinguishes reset (restores app defaults) from undo (restores previous value)", async () => {
    const ctx = createStatefulCtx();
    ctx.playbackSpeed = 1.25;

    // Change speed 1.25 -> 1.75
    await executeRegisteredPlayerAction("set_speed", { speed: 1.75 }, ctx);
    expect(ctx.playbackSpeed).toBe(1.75);

    // Reset restores application default (1.0), NOT previous history value (1.25)
    const resetRes = await executeRegisteredPlayerAction(
      "reset_setting",
      { target: "playbackSpeed" },
      ctx
    );
    expect(resetRes.status).toBe("EXECUTED");
    expect(ctx.playbackSpeed).toBe(DEFAULT_NARRATION_SPEED);
  });

  it("restores saved user preference separately from undo", async () => {
    const ctx = createStatefulCtx();
    const savedNarrator = NARRATORS_MOCK[2]?.id ?? DEFAULT_NARRATOR_ID;
    useSettingsStore.setState({
      savedPreferencesSnapshot: {
        narratorId: savedNarrator,
        narrationSpeed: 1.25,
      },
    });

    await executeRegisteredPlayerAction("set_speed", { speed: 1.75 }, ctx);
    expect(ctx.playbackSpeed).toBe(1.75);

    const restoreRes = await executeRegisteredPlayerAction(
      "restore_preference",
      { target: "playbackSpeed" },
      ctx
    );
    expect(restoreRes.status).toBe("EXECUTED");
    expect(ctx.playbackSpeed).toBe(1.25);
  });

  it("updates snapshot target during active interaction and records latency metrics", () => {
    const resumeFn = vi.fn().mockResolvedValue(undefined);
    const pauseFn = vi.fn().mockReturnValue({
      wasPlaying: true,
      segmentIndex: 1,
      offsetSeconds: 4.5,
      narratorId: "n1",
    });

    const { result } = renderHook(() =>
      useInteractionPauseManager({
        isPlaying: true,
        pauseAtCurrentPosition: pauseFn,
        resumeFromSnapshot: resumeFn,
      })
    );

    act(() => {
      result.current.beginInteraction("voice-control");
      result.current.beginInteraction("voice-control"); // idempotent
      result.current.updateSnapshotTarget(5, 0);
      result.current.endInteraction("voice-control");
    });

    expect(pauseFn).toHaveBeenCalledTimes(1);
    expect(resumeFn).toHaveBeenCalledWith(
      expect.objectContaining({ segmentIndex: 5, offsetSeconds: 0 })
    );

    markInteractionCompleted("voice-control");
    markResumeRequested("interaction-resume");
    markTargetAudioReady();
    markPlayInvoked();
    markAudioPlaying();

    const win = window as Window & {
      __REAMORA_LATENCY__?: {
        latest: {
          source: string;
          completionToPlayRequestMs: number | null;
          completionToAudioStartMs: number | null;
          targetAudioPrepMs: number | null;
        };
      };
    };
    expect(win.__REAMORA_LATENCY__?.latest.source).toBe("voice-control");
    expect(win.__REAMORA_LATENCY__?.latest.completionToPlayRequestMs).not.toBeNull();
    expect(win.__REAMORA_LATENCY__?.latest.completionToAudioStartMs).not.toBeNull();
    expect(win.__REAMORA_LATENCY__?.latest.targetAudioPrepMs).not.toBeNull();
  });
});

describe("mobile microphone permission flow", () => {
  const originalMediaDevices = navigator.mediaDevices;
  const originalIsSecureContext = window.isSecureContext;
  const originalMediaRecorder = window.MediaRecorder;

  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, "isSecureContext", {
      configurable: true,
      value: true,
    });
  });

  function setupMediaMocks(getUserMediaImpl: () => Promise<MediaStream>) {
    const stopTrack = vi.fn();
    const mockStream = {
      getTracks: () => [{ stop: stopTrack }],
    } as unknown as MediaStream;

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn(getUserMediaImpl),
      },
    });

    class MockMediaRecorder {
      static isTypeSupported = () => true;
      state: "inactive" | "recording" = "inactive";
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob(["audio"], { type: "audio/webm" }) });
        this.onstop?.();
      }
    }

    Object.defineProperty(window, "MediaRecorder", {
      configurable: true,
      value: MockMediaRecorder,
    });

    return { stopTrack, mockStream };
  }

  function restoreMediaMocks() {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: originalMediaDevices,
    });
    Object.defineProperty(window, "isSecureContext", {
      configurable: true,
      value: originalIsSecureContext,
    });
    Object.defineProperty(window, "MediaRecorder", {
      configurable: true,
      value: originalMediaRecorder,
    });
  }

  it("calls getUserMedia directly on first tap and transitions to PERMISSION_DENIED on NotAllowedError, then retries", async () => {
    const stopTrack = vi.fn();
    const mockStream = {
      getTracks: () => [{ stop: stopTrack }],
    } as unknown as MediaStream;

    let attempt = 0;
    setupMediaMocks(async () => {
      attempt += 1;
      if (attempt === 1) {
        const err = new Error("Permission denied");
        err.name = "NotAllowedError";
        throw err;
      }
      return mockStream;
    });

    vi.spyOn(services.companion, "transcribeSpeech").mockResolvedValue({
      transcript: "pause",
      language_code: "en-IN",
      model: "saaras:v4",
      mode: "transcribe",
    });
    vi.spyOn(services.companion, "interpretVoiceCommand").mockResolvedValue({
      classification: "PLAYER_ACTION",
      actionName: "pause",
      args: {},
      feedbackText: "Paused narration.",
      clarificationPrompt: null,
      question: null,
      model: "sarvam-105b",
    });

    const actionContext = {
      segments: [],
      currentSegmentIndex: 0,
      currentPage: 1,
      totalPages: 10,
      isPlaying: false,
      volume: 1,
      playbackSpeed: 1,
      narratorId: DEFAULT_NARRATOR_ID,
      narrators: NARRATORS_MOCK,
      readerAppearance: DEFAULT_READER_APPEARANCE,
      togglePlay: vi.fn().mockResolvedValue(undefined),
      pauseAtCurrentPosition: vi.fn(),
      resumeFromSnapshot: vi.fn().mockResolvedValue(undefined),
      goToSegment: vi.fn(),
      goToReaderPage: vi.fn(async (p: number) => ({ ok: true, pageNumber: p, totalPages: 10 })),
      nextSegment: vi.fn(),
      previousSegment: vi.fn(),
      setVolume: vi.fn(),
      setPlaybackSpeed: vi.fn(),
      changeNarrator: vi.fn(),
      updateReaderAppearance: vi.fn(),
      openAppearanceStudio: vi.fn(),
      openStoryCompanionWithQuestion: vi.fn(),
      enterFullscreen: vi.fn().mockResolvedValue({ ok: true }),
      exitFullscreen: vi.fn().mockResolvedValue({ ok: true }),
      goToDashboard: vi.fn(),
    };

    const { result } = renderHook(() =>
      useGlobalVoiceControl({
        bookId: "book-1",
        bookTitle: "Alice",
        actionContext,
        beginInteraction: vi.fn(),
        endInteraction: vi.fn(),
      })
    );

    try {
      await act(async () => {
        await result.current.startHoldToTalk();
      });

      expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
      expect(result.current.phase).toBe("PERMISSION_DENIED");

      await act(async () => {
        await result.current.retryLastTranscript();
      });

      expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(2);
      await waitFor(() => {
        expect(result.current.phase).toBe("LISTENING");
      });

      await act(async () => {
        result.current.stopHoldToTalk();
      });

      await waitFor(() => {
        expect(stopTrack).toHaveBeenCalled();
      });
    } finally {
      restoreMediaMocks();
    }
  });

  it("shows insecure context message when window.isSecureContext is false", async () => {
    Object.defineProperty(window, "isSecureContext", {
      configurable: true,
      value: false,
    });

    const actionContext = {
      segments: [],
      currentSegmentIndex: 0,
      currentPage: 1,
      totalPages: 10,
      isPlaying: false,
      volume: 1,
      playbackSpeed: 1,
      narratorId: DEFAULT_NARRATOR_ID,
      narrators: NARRATORS_MOCK,
      readerAppearance: DEFAULT_READER_APPEARANCE,
      togglePlay: vi.fn().mockResolvedValue(undefined),
      pauseAtCurrentPosition: vi.fn(),
      resumeFromSnapshot: vi.fn().mockResolvedValue(undefined),
      goToSegment: vi.fn(),
      goToReaderPage: vi.fn(async (p: number) => ({ ok: true, pageNumber: p, totalPages: 10 })),
      nextSegment: vi.fn(),
      previousSegment: vi.fn(),
      setVolume: vi.fn(),
      setPlaybackSpeed: vi.fn(),
      changeNarrator: vi.fn(),
      updateReaderAppearance: vi.fn(),
      openAppearanceStudio: vi.fn(),
      openStoryCompanionWithQuestion: vi.fn(),
      enterFullscreen: vi.fn().mockResolvedValue({ ok: true }),
      exitFullscreen: vi.fn().mockResolvedValue({ ok: true }),
      goToDashboard: vi.fn(),
    };

    const { result } = renderHook(() =>
      useGlobalVoiceControl({
        bookId: "book-1",
        bookTitle: "Alice",
        actionContext,
        beginInteraction: vi.fn(),
        endInteraction: vi.fn(),
      })
    );

    try {
      await act(async () => {
        await result.current.startHoldToTalk();
      });

      expect(result.current.phase).toBe("PERMISSION_DENIED");
      expect(result.current.permissionState).toBe("insecure");
    } finally {
      Object.defineProperty(window, "isSecureContext", {
        configurable: true,
        value: true,
      });
    }
  });

  it("renders PERMISSION_DENIED overlay with Android Chrome, iOS Safari, and dismissed guidance", () => {
    const onRetry = vi.fn();
    const onCancel = vi.fn();

    const { rerender } = render(
      <GlobalVoiceControlOverlay
        phase="PERMISSION_DENIED"
        statusMessage="Microphone blocked"
        transcript=""
        showOnboardingHint={false}
        permissionState="denied"
        platform="android-chrome"
        onStartListening={vi.fn()}
        onStopAndSend={vi.fn()}
        onRetry={onRetry}
        onCancel={onCancel}
      />
    );

    expect(screen.getByText("Microphone access is blocked")).toBeInTheDocument();
    expect(screen.getByText(/Microphone -> Allow, then tap Try again/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Close/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    rerender(
      <GlobalVoiceControlOverlay
        phase="PERMISSION_DENIED"
        statusMessage="Microphone blocked"
        transcript=""
        showOnboardingHint={false}
        permissionState="denied"
        platform="ios-safari"
        onStartListening={vi.fn()}
        onStopAndSend={vi.fn()}
        onRetry={onRetry}
        onCancel={onCancel}
      />
    );

    expect(screen.getByText(/Safari, tap aA/i)).toBeInTheDocument();

    rerender(
      <GlobalVoiceControlOverlay
        phase="PERMISSION_DENIED"
        statusMessage="Permission dismissed"
        transcript=""
        showOnboardingHint={false}
        permissionState="dismissed"
        platform="android-chrome"
        onStartListening={vi.fn()}
        onStopAndSend={vi.fn()}
        onRetry={onRetry}
        onCancel={onCancel}
      />
    );

    expect(screen.getByText("Microphone permission needed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Enable microphone/i })).toBeInTheDocument();
  });

  it("closes PERMISSION_DENIED panel automatically when returning from browser settings with granted permission", async () => {
    const originalPermissions = navigator.permissions;
    let state: PermissionState = "denied";
    Object.defineProperty(navigator, "permissions", {
      configurable: true,
      value: {
        query: vi.fn(async () => ({ state })),
      },
    });

    setupMediaMocks(async () => {
      const err = new Error("Permission denied");
      err.name = "NotAllowedError";
      throw err;
    });

    const actionContext = {
      segments: [],
      currentSegmentIndex: 0,
      currentPage: 1,
      totalPages: 10,
      isPlaying: false,
      volume: 1,
      playbackSpeed: 1,
      narratorId: DEFAULT_NARRATOR_ID,
      narrators: NARRATORS_MOCK,
      readerAppearance: DEFAULT_READER_APPEARANCE,
      togglePlay: vi.fn().mockResolvedValue(undefined),
      pauseAtCurrentPosition: vi.fn(),
      resumeFromSnapshot: vi.fn().mockResolvedValue(undefined),
      goToSegment: vi.fn(),
      goToReaderPage: vi.fn(async (p: number) => ({ ok: true, pageNumber: p, totalPages: 10 })),
      nextSegment: vi.fn(),
      previousSegment: vi.fn(),
      setVolume: vi.fn(),
      setPlaybackSpeed: vi.fn(),
      changeNarrator: vi.fn(),
      updateReaderAppearance: vi.fn(),
      openAppearanceStudio: vi.fn(),
      openStoryCompanionWithQuestion: vi.fn(),
      enterFullscreen: vi.fn().mockResolvedValue({ ok: true }),
      exitFullscreen: vi.fn().mockResolvedValue({ ok: true }),
      goToDashboard: vi.fn(),
    };

    const { result } = renderHook(() =>
      useGlobalVoiceControl({
        bookId: "book-1",
        bookTitle: "Alice",
        actionContext,
        beginInteraction: vi.fn(),
        endInteraction: vi.fn(),
      })
    );

    try {
      await act(async () => {
        await result.current.startHoldToTalk();
      });
      expect(result.current.phase).toBe("PERMISSION_DENIED");
      expect(result.current.permissionState).toBe("denied");

      state = "granted";
      await act(async () => {
        window.dispatchEvent(new Event("focus"));
      });

      await waitFor(() => {
        expect(result.current.phase).toBe("IDLE");
        expect(result.current.permissionState).toBe("granted");
      });
    } finally {
      restoreMediaMocks();
      Object.defineProperty(navigator, "permissions", {
        configurable: true,
        value: originalPermissions,
      });
    }
  });

  it("shows REQUESTING state while getUserMedia is pending, deduplicates concurrent requests, and renders unsupported state", async () => {
    let resolveStream!: (stream: MediaStream) => void;
    const mockStream = {
      getTracks: () => [{ stop: vi.fn() }],
    } as unknown as MediaStream;

    setupMediaMocks(
      () =>
        new Promise((resolve) => {
          resolveStream = resolve;
        })
    );

    const actionContext = {
      segments: [],
      currentSegmentIndex: 0,
      currentPage: 1,
      totalPages: 10,
      isPlaying: false,
      volume: 1,
      playbackSpeed: 1,
      narratorId: DEFAULT_NARRATOR_ID,
      narrators: NARRATORS_MOCK,
      readerAppearance: DEFAULT_READER_APPEARANCE,
      togglePlay: vi.fn().mockResolvedValue(undefined),
      pauseAtCurrentPosition: vi.fn(),
      resumeFromSnapshot: vi.fn().mockResolvedValue(undefined),
      goToSegment: vi.fn(),
      goToReaderPage: vi.fn(async (p: number) => ({ ok: true, pageNumber: p, totalPages: 10 })),
      nextSegment: vi.fn(),
      previousSegment: vi.fn(),
      setVolume: vi.fn(),
      setPlaybackSpeed: vi.fn(),
      changeNarrator: vi.fn(),
      updateReaderAppearance: vi.fn(),
      openAppearanceStudio: vi.fn(),
      openStoryCompanionWithQuestion: vi.fn(),
      enterFullscreen: vi.fn().mockResolvedValue({ ok: true }),
      exitFullscreen: vi.fn().mockResolvedValue({ ok: true }),
      goToDashboard: vi.fn(),
    };

    const { result } = renderHook(() =>
      useGlobalVoiceControl({
        bookId: "book-1",
        bookTitle: "Alice",
        actionContext,
        beginInteraction: vi.fn(),
        endInteraction: vi.fn(),
      })
    );

    try {
      act(() => {
        void result.current.startHoldToTalk();
        void result.current.startHoldToTalk();
      });

      expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
      expect(result.current.phase).toBe("REQUESTING");

      await act(async () => {
        resolveStream(mockStream);
      });

      expect(result.current.phase).toBe("LISTENING");
      expect(result.current.permissionState).toBe("granted");

      render(
        <GlobalVoiceControlOverlay
          phase="PERMISSION_DENIED"
          permissionState="unavailable"
          statusMessage="Unsupported"
          transcript=""
          showOnboardingHint={false}
          onStartListening={vi.fn()}
          onStopAndSend={vi.fn()}
          onRetry={vi.fn()}
          onCancel={vi.fn()}
        />
      );
      expect(screen.getByText("Microphone not supported")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Enable microphone/i })).not.toBeInTheDocument();
    } finally {
      restoreMediaMocks();
    }
  });
});
