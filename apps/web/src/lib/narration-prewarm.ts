import { services } from "@/services";

export type NarrationSegmentResult = Awaited<
  ReturnType<typeof services.library.generateSegmentNarration>
>;

export interface PrewarmEmotionMeta {
  emotion: string;
  intensity?: string;
  delivery?: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const sharedAudioUrlCache = new Map<string, string>();
export const sharedEmotionCache = new Map<string, PrewarmEmotionMeta | null>();
export const sharedInFlightNarrationRequests = new Map<
  string,
  Promise<NarrationSegmentResult | null>
>();
export const sharedPreloadedAudioMap = new Map<string, HTMLAudioElement>();

export function buildSharedNarrationKey(
  bookId: string,
  segmentId: string,
  narratorDbId: string,
  speed: number,
  language?: string
): string {
  const langKey = (language || "").trim().toLowerCase() || "default";
  return `${bookId}:${segmentId}:${narratorDbId}:${speed.toFixed(2)}:${langKey}`;
}

export function prewarmAudioElement(cacheKey: string, audioUrl: string): void {
  if (typeof Audio === "undefined" || !audioUrl) return;
  if (sharedPreloadedAudioMap.has(cacheKey)) return;

  const preloader = new Audio();
  preloader.preload = "auto";
  preloader.src = audioUrl;
  if (typeof preloader.load === "function") {
    preloader.load();
  }
  sharedPreloadedAudioMap.set(cacheKey, preloader);

  if (sharedPreloadedAudioMap.size > 8) {
    const oldestKey = sharedPreloadedAudioMap.keys().next().value;
    if (oldestKey) {
      sharedPreloadedAudioMap.delete(oldestKey);
    }
  }
}

export interface FetchSegmentNarrationParams {
  bookId: string;
  segmentId: string;
  narratorDbId: string;
  speed: number;
  language?: string;
  signal?: AbortSignal;
}

export async function fetchOrReuseSegmentNarration({
  bookId,
  segmentId,
  narratorDbId,
  speed,
  language,
  signal,
}: FetchSegmentNarrationParams): Promise<{
  audioUrl?: string;
  emotion: PrewarmEmotionMeta | null;
  generationStatus?: NarrationSegmentResult["generationStatus"];
} | null> {
  if (!UUID_REGEX.test(bookId) || !UUID_REGEX.test(segmentId)) {
    return null;
  }

  const cacheKey = buildSharedNarrationKey(
    bookId,
    segmentId,
    narratorDbId,
    speed,
    language
  );
  const cachedUrl = sharedAudioUrlCache.get(cacheKey);
  if (cachedUrl) {
    return {
      audioUrl: cachedUrl,
      emotion: sharedEmotionCache.get(cacheKey) ?? null,
      generationStatus: "COMPLETED",
    };
  }

  const existingInFlight = sharedInFlightNarrationRequests.get(cacheKey);
  if (existingInFlight) {
    const res = await existingInFlight;
    if (!res || signal?.aborted) return null;
    return {
      audioUrl: res.audioUrl ?? undefined,
      emotion: res.emotion?.emotion
        ? {
            emotion: res.emotion.emotion,
            intensity: res.emotion.intensity,
            delivery: res.emotion.delivery,
          }
        : sharedEmotionCache.get(cacheKey) ?? null,
      generationStatus: res.generationStatus,
    };
  }

  const promise = services.library
    .generateSegmentNarration(
      bookId,
      {
        textSegmentId: segmentId,
        narratorId: narratorDbId,
        speed,
        ...(language ? { language } : {}),
      },
      signal
    )
    .then((res) => {
      if (res.audioUrl) {
        sharedAudioUrlCache.set(cacheKey, res.audioUrl);
        prewarmAudioElement(cacheKey, res.audioUrl);
      }
      const emotionMeta = res.emotion?.emotion
        ? {
            emotion: res.emotion.emotion,
            intensity: res.emotion.intensity,
            delivery: res.emotion.delivery,
          }
        : null;
      if (emotionMeta) {
        sharedEmotionCache.set(cacheKey, emotionMeta);
      }
      return res;
    })
    .finally(() => {
      sharedInFlightNarrationRequests.delete(cacheKey);
    });

  sharedInFlightNarrationRequests.set(cacheKey, promise);
  const res = await promise;
  if (!res || signal?.aborted) return null;
  return {
    audioUrl: res.audioUrl ?? undefined,
    emotion: res.emotion?.emotion
      ? {
          emotion: res.emotion.emotion,
          intensity: res.emotion.intensity,
          delivery: res.emotion.delivery,
        }
      : sharedEmotionCache.get(cacheKey) ?? null,
    generationStatus: res.generationStatus,
  };
}

export function clearSharedNarrationPrewarmCache(): void {
  sharedAudioUrlCache.clear();
  sharedEmotionCache.clear();
  sharedInFlightNarrationRequests.clear();
  sharedPreloadedAudioMap.clear();
}
