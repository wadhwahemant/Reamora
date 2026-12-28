export interface NarrationLatencyMeasurement {
  source: string;
  interactionCompletedAt: number | null;
  targetAudioReadyAt: number | null;
  resumeRequestedAt: number | null;
  playInvokedAt: number | null;
  audioPlayingAt: number | null;
  completionToPlayRequestMs: number | null;
  completionToAudioStartMs: number | null;
  targetAudioPrepMs: number | null;
  updatedAt: number;
}

const initialMeasurement = (): NarrationLatencyMeasurement => ({
  source: "none",
  interactionCompletedAt: null,
  targetAudioReadyAt: null,
  resumeRequestedAt: null,
  playInvokedAt: null,
  audioPlayingAt: null,
  completionToPlayRequestMs: null,
  completionToAudioStartMs: null,
  targetAudioPrepMs: null,
  updatedAt: Date.now(),
});

let current: NarrationLatencyMeasurement = initialMeasurement();
const history: NarrationLatencyMeasurement[] = [];

function roundMs(value: number): number {
  return Math.round(value * 100) / 100;
}

function syncGlobal(): void {
  if (typeof window === "undefined") return;
  const win = window as Window & {
    __REAMORA_LATENCY__?: {
      latest: NarrationLatencyMeasurement;
      history: NarrationLatencyMeasurement[];
    };
  };
  win.__REAMORA_LATENCY__ = {
    latest: { ...current },
    history: [...history],
  };
}

export function markInteractionCompleted(source: string): void {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  current = {
    ...initialMeasurement(),
    source,
    interactionCompletedAt: now,
    updatedAt: Date.now(),
  };
  syncGlobal();
}

export function markResumeRequested(source?: string): void {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (current.interactionCompletedAt === null) {
    current = {
      ...initialMeasurement(),
      source: source ?? "direct-resume",
      interactionCompletedAt: now,
    };
  }
  current.resumeRequestedAt = now;
  current.updatedAt = Date.now();
  syncGlobal();
}

export function markTargetAudioReady(): void {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (current.targetAudioReadyAt === null) {
    current.targetAudioReadyAt = now;
    if (current.interactionCompletedAt !== null) {
      current.targetAudioPrepMs = roundMs(now - current.interactionCompletedAt);
    }
    current.updatedAt = Date.now();
    syncGlobal();
  }
}

export function markPlayInvoked(): void {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  current.playInvokedAt = now;
  if (current.targetAudioReadyAt === null) {
    current.targetAudioReadyAt = now;
    if (current.interactionCompletedAt !== null) {
      current.targetAudioPrepMs = roundMs(now - current.interactionCompletedAt);
    }
  }
  if (current.interactionCompletedAt !== null) {
    current.completionToPlayRequestMs = roundMs(now - current.interactionCompletedAt);
  }
  current.updatedAt = Date.now();
  syncGlobal();
}

export function markAudioPlaying(): void {
  if (current.playInvokedAt === null || current.audioPlayingAt !== null) return;
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  current.audioPlayingAt = now;
  if (current.interactionCompletedAt !== null) {
    current.completionToAudioStartMs = roundMs(now - current.interactionCompletedAt);
  }
  current.updatedAt = Date.now();
  history.push({ ...current });
  if (history.length > 30) {
    history.shift();
  }
  syncGlobal();
}
