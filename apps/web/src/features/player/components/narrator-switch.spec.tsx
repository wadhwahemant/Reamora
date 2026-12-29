import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NARRATORS_MOCK } from "@/features/narrators";
import { services } from "@/services";
import { useSettingsStore } from "@/stores/settings.store";
import { useBookNarration } from "../hooks/use-book-narration";

function createMockAudioElement() {
  const listeners = new Map<string, Set<() => void>>();
  const playMock = vi.fn().mockImplementation(function (this: { paused: boolean }) {
    this.paused = false;
    listeners.get("play")?.forEach((fn) => fn());
    listeners.get("playing")?.forEach((fn) => fn());
    return Promise.resolve();
  });
  const pauseMock = vi.fn().mockImplementation(function (this: { paused: boolean }) {
    this.paused = true;
    listeners.get("pause")?.forEach((fn) => fn());
  });

  const el = {
    src: "",
    currentTime: 0,
    duration: 20,
    paused: true,
    playbackRate: 1,
    volume: 1,
    play: playMock,
    pause: pauseMock,
    emitEnded: () => {
      listeners.get("ended")?.forEach((fn) => fn());
    },
    addEventListener: vi.fn((ev: string, cb: () => void) => {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev)!.add(cb);
    }),
    removeEventListener: vi.fn((ev: string, cb: () => void) => {
      listeners.get(ev)?.delete(cb);
    }),
  } as unknown as HTMLAudioElement;

  return { el, playMock, pauseMock };
}

describe("Narrator switching optimization", () => {
  const bookId = "11111111-1111-4111-8111-111111111111";
  const segments = [
    {
      id: "22222222-2222-4222-8222-222222222201",
      index: 0,
      sectionIndex: 1,
      sectionTitle: "Chapter I",
      pageNumber: 1,
      type: "paragraph" as const,
      text: "First paragraph of the chapter.",
    },
    {
      id: "22222222-2222-4222-8222-222222222202",
      index: 1,
      sectionIndex: 1,
      sectionTitle: "Chapter I",
      pageNumber: 1,
      type: "paragraph" as const,
      text: "Second paragraph of the chapter.",
    },
  ];

  const narratorA = NARRATORS_MOCK[0];
  const narratorB = NARRATORS_MOCK[1];
  const narratorC = NARRATORS_MOCK[2];

  beforeEach(() => {
    vi.restoreAllMocks();
    useSettingsStore.setState({ narratorChattiness: "NONE" });
    vi.spyOn(services.narrators, "listNarrators").mockResolvedValue([]);
    vi.spyOn(services.library, "cancelPredictiveNarration").mockResolvedValue({
      cancelled: 1,
    });
    vi.spyOn(services.library, "preparePredictiveNarration").mockResolvedValue({
      scheduled: false,
      epoch: 1,
      queuedSegments: [],
    } as never);
    vi.spyOn(services.settings, "updatePreferences").mockResolvedValue({} as never);
  });

  it("preserves segment, offset, speed, and volume, auto-resumes when playing, and reuses cached narrator audio", async () => {
    const genSpy = vi
      .spyOn(services.library, "generateSegmentNarration")
      .mockImplementation(async (_bId, payload) => ({
        audioUrl: `https://cdn.local/${payload.narratorId}.mp3`,
        emotion: null,
      }) as never);

    const { el, playMock } = createMockAudioElement();
    const audioRef = { current: el };

    const { result } = renderHook(() =>
      useBookNarration({ bookId, segments, audioRef })
    );

    // Start playing segment 0 with narrator A at speed 1.25 and volume 0.75
    await act(async () => {
      result.current.setPlaybackSpeed(1.25);
      result.current.setVolume(0.75);
    });
    await act(async () => {
      result.current.goToSegment(0, true, 0);
    });

    el.currentTime = 7.5;
    playMock.mockClear();
    genSpy.mockClear();

    // Switch to narrator B while playing -> requests only current segment, preserves offset, speed, volume, and resumes
    await act(async () => {
      result.current.changeNarrator(narratorB.id);
    });

    expect(result.current.currentNarrator.id).toBe(narratorB.id);
    expect(result.current.currentSegmentIndex).toBe(0);
    expect(el.src).toBe(`https://cdn.local/${narratorB.dbId}.mp3`);
    expect(el.playbackRate).toBe(1.25);
    expect(el.volume).toBe(0.75);
    expect(playMock).toHaveBeenCalledTimes(1);

    const win = window as Window & {
      __REAMORA_LATENCY__?: { latest: { source: string; targetAudioPrepMs: number | null } };
    };
    expect(win.__REAMORA_LATENCY__?.latest.source).toBe("narrator-switch");
    expect(win.__REAMORA_LATENCY__?.latest.targetAudioPrepMs).not.toBeNull();

    // Switch back to narrator A -> segment 0 is already cached, zero new generateSegmentNarration calls for segment 0!
    genSpy.mockClear();
    await act(async () => {
      result.current.changeNarrator(narratorA.id);
    });

    expect(result.current.currentNarrator.id).toBe(narratorA.id);
    expect(el.src).toBe(`https://cdn.local/${narratorA.dbId}.mp3`);
    expect(genSpy).not.toHaveBeenCalledWith(
      bookId,
      expect.objectContaining({
        textSegmentId: segments[0].id,
        narratorId: narratorA.dbId,
      }),
      expect.anything()
    );
  });

  it("keeps narration paused when switching narrators while manually paused", async () => {
    vi.spyOn(services.library, "generateSegmentNarration").mockResolvedValue({
      audioUrl: "https://cdn.local/paused-narrator.mp3",
      emotion: null,
    } as never);

    const { el, playMock } = createMockAudioElement();
    const audioRef = { current: el };

    const { result } = renderHook(() =>
      useBookNarration({ bookId, segments, audioRef })
    );

    expect(result.current.isPlaying).toBe(false);
    playMock.mockClear();

    await act(async () => {
      result.current.changeNarrator(narratorB.id);
    });

    expect(result.current.currentNarrator.id).toBe(narratorB.id);
    expect(result.current.isPlaying).toBe(false);
    expect(playMock).not.toHaveBeenCalled();
  });

  it("prevents stale narrator audio from playing when switching narrators rapidly", async () => {
    let resolveB!: (v: never) => void;
    let resolveC!: (v: never) => void;

    vi.spyOn(services.library, "generateSegmentNarration").mockImplementation(
      (_bId, payload) => {
        if (payload.narratorId === narratorB.dbId) {
          return new Promise((r) => {
            resolveB = r as (v: never) => void;
          });
        }
        if (payload.narratorId === narratorC.dbId) {
          return new Promise((r) => {
            resolveC = r as (v: never) => void;
          });
        }
        return Promise.resolve({
          audioUrl: `https://cdn.local/${payload.narratorId}.mp3`,
          emotion: null,
        } as never);
      }
    );

    const { el, playMock } = createMockAudioElement();
    const audioRef = { current: el };

    const { result } = renderHook(() =>
      useBookNarration({ bookId, segments, audioRef })
    );

    await act(async () => {
      result.current.goToSegment(0, true, 0);
    });
    playMock.mockClear();

    // Rapid switch: A -> B -> C before B finishes
    act(() => {
      result.current.changeNarrator(narratorB.id);
    });
    act(() => {
      result.current.changeNarrator(narratorC.id);
    });

    expect(result.current.currentNarrator.id).toBe(narratorC.id);

    // Stale B resolves first -> must NOT play or overwrite src
    await act(async () => {
      resolveB({ audioUrl: "https://cdn.local/stale-B.mp3", emotion: null } as never);
    });
    expect(el.src).not.toBe("https://cdn.local/stale-B.mp3");
    expect(playMock).not.toHaveBeenCalled();

    // Latest C resolves -> plays C
    await act(async () => {
      resolveC({ audioUrl: "https://cdn.local/latest-C.mp3", emotion: null } as never);
    });
    expect(el.src).toBe("https://cdn.local/latest-C.mp3");
    expect(playMock).toHaveBeenCalledTimes(1);
  });

  it("pre-warms the immediate next segment in parallel and transitions on ended without duplicate TTS", async () => {
    const genSpy = vi
      .spyOn(services.library, "generateSegmentNarration")
      .mockImplementation(async (_bId, payload) => ({
        audioUrl: `https://cdn.local/${payload.textSegmentId}.mp3`,
        emotion: null,
      }) as never);

    const { el, playMock } = createMockAudioElement();
    const audioRef = { current: el };

    const { result } = renderHook(() =>
      useBookNarration({ bookId, segments, audioRef })
    );

    genSpy.mockClear();

    // Play segment 0 -> should immediately prefetch segment 1 in parallel
    await act(async () => {
      result.current.goToSegment(0, true, 0);
    });

    expect(el.src).toBe(`https://cdn.local/${segments[0].id}.mp3`);
    expect(genSpy).toHaveBeenCalledWith(
      bookId,
      expect.objectContaining({ textSegmentId: segments[1].id }),
      expect.anything()
    );

    genSpy.mockClear();
    playMock.mockClear();

    // Simulate segment 0 ending -> segment 1 starts immediately from cache with zero new TTS calls for segment 1
    await act(async () => {
      await result.current.handleSegmentEnded();
    });

    expect(result.current.currentSegmentIndex).toBe(1);
    expect(el.src).toBe(`https://cdn.local/${segments[1].id}.mp3`);
    expect(playMock).toHaveBeenCalledTimes(1);
    expect(genSpy).not.toHaveBeenCalledWith(
      bookId,
      expect.objectContaining({ textSegmentId: segments[1].id }),
      expect.anything()
    );

    const win = window as Window & {
      __REAMORA_LATENCY__?: {
        latest: { source: string; targetAudioPrepMs: number | null; completionToPlayRequestMs: number | null };
      };
    };
    expect(win.__REAMORA_LATENCY__?.latest.source).toBe("segment-transition");
    expect(win.__REAMORA_LATENCY__?.latest.targetAudioPrepMs).not.toBeNull();
    expect(win.__REAMORA_LATENCY__?.latest.completionToPlayRequestMs).not.toBeNull();
  });
});
