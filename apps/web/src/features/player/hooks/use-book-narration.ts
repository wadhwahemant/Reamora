"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { toast } from "sonner";
import { isDevPreviewSession } from "@/lib/dev-preview-session";
import {
  buildSharedNarrationKey,
  prewarmAudioElement,
  sharedAudioUrlCache,
  sharedEmotionCache,
  sharedInFlightNarrationRequests,
  sharedPreloadedAudioMap,
} from "@/lib/narration-prewarm";
import {
  getNarratorProfileById,
  NARRATORS_MOCK,
  type NarratorProfile,
} from "@/features/narrators";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { services } from "@/services";
import { useAuthStore, useLibraryStore, usePlayerStore, useSettingsStore } from "@/stores";
import {
  buildBookProgressIndex,
  computeBookProgressPercentage,
  findSegmentIndexForPercentage,
} from "../utils/book-progress";
import {
  findNextEligibleSegmentIndex,
  findPreviousEligibleSegmentIndex,
  findSecondStoryPageSegmentIndex,
} from "../utils/content-filtering";
import {
  hasSpeakableNarrationText,
  prepareTextForNarration,
} from "../utils/narration-cleanup";
import {
  markAudioPlaying,
  markInteractionCompleted,
  markPlayInvoked,
  markResumeRequested,
  markTargetAudioReady,
} from "../lib/narration-latency";

function urlsMatch(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  if (typeof window === "undefined") return false;
  try {
    return new URL(a, window.location.href).href === new URL(b, window.location.href).href;
  } catch {
    return false;
  }
}

interface UseBookNarrationOptions {
  bookId: string;
  bookLanguage?: string;
  segments: BookNarrationSegment[];
  audioRef: RefObject<HTMLAudioElement | null>;
  reactionAudioRef?: RefObject<HTMLAudioElement | null>;
  skippedSegmentIndices?: Set<number>;
}

export interface ActiveNarratorReaction {
  id: string;
  textSegmentId: string;
  reactionType: string;
  reactionText: string;
  emotion: string;
  audioUrl: string | null;
}

export interface PlaybackSnapshot {
  wasPlaying: boolean;
  segmentIndex: number;
  offsetSeconds: number;
  narratorId: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function playAudioFromStart(audio: HTMLAudioElement | null | undefined): Promise<void> | undefined {
  if (!audio) return undefined;
  audio.currentTime = 0;
  return audio.play();
}

function applyAudioElementSettings(
  audio: HTMLAudioElement | null | undefined,
  playbackRate: number,
  effectiveVolume: number
): void {
  if (!audio) return;
  audio.playbackRate = Number.isFinite(playbackRate) ? playbackRate : 1.0;
  audio.volume = Number.isFinite(effectiveVolume)
    ? Math.min(1, Math.max(0, effectiveVolume))
    : 0.7;
}

function loadAndPlayAudio(
  audio: HTMLAudioElement | null | undefined,
  src: string,
  volume: number,
  playbackRate = 1.0
): Promise<void> | undefined {
  if (!audio) return undefined;
  audio.src = src;
  applyAudioElementSettings(audio, playbackRate, volume);
  return audio.play();
}

export function useBookNarration({
  bookId,
  bookLanguage,
  segments,
  audioRef,
  reactionAudioRef,
  skippedSegmentIndices,
}: UseBookNarrationOptions) {
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const preloadedAudioMapRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const loadedSegmentIdentityRef = useRef<{ segmentId: string; narratorDbId: string } | null>(null);
  const [availableNarrators, setAvailableNarrators] = useState<NarratorProfile[]>(NARRATORS_MOCK);

  useEffect(() => {
    let active = true;
    void services.narrators
      .listNarrators()
      .then((remote) => {
        if (!active || remote.length === 0) return;
        setAvailableNarrators(
          remote.map((r) => {
            const matched = NARRATORS_MOCK.find(
              (n) => n.id === r.id || n.sarvamSpeaker === r.providerVoiceId
            );
            if (matched) {
              return { ...matched, id: r.id, dbId: r.id, name: r.name, languageCode: r.language };
            }
            return {
              id: r.id,
              dbId: r.id,
              name: r.name,
              description: r.description || "",
              portraitUrl: "/images/narrators/aarohi.svg",
              tags: [r.language],
              category: "Calm",
              sarvamSpeaker: r.providerVoiceId,
              languageCode: r.language,
              sampleLine: "",
            };
          })
        );
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  const emotionCacheRef = useRef<
    Map<string, { emotion: string; intensity?: string; delivery?: string } | null>
  >(new Map());
  const durationCacheRef = useRef<Map<string, number>>(new Map());
  const abortRef = useRef<AbortController | null>(null);
  const prefetchAbortRef = useRef<AbortController | null>(null);
  const pendingNextSegmentIndexRef = useRef<number | null>(null);
  const pendingSwitchAutoPlayRef = useRef<boolean>(false);
  const reactionEpochRef = useRef<number>(0);
  const reactedSegmentIdsRef = useRef<Set<string>>(new Set());
  const lastReactionSegmentIndexRef = useRef<number | null>(null);
  const prewarmedReactionsRef = useRef<
    Map<string, Promise<Awaited<ReturnType<typeof services.library.evaluateNarratorReaction>> | null>>
  >(new Map());
  const settledReactionsRef = useRef<
    Map<string, Awaited<ReturnType<typeof services.library.evaluateNarratorReaction>> | null>
  >(new Map());
  const latestProgressSyncRef = useRef<Promise<unknown>>(Promise.resolve());
  const isMountedRef = useRef<boolean>(true);

  const defaultNarratorId = useSettingsStore((s) => s.defaultNarratorId);
  const playbackSpeed = useSettingsStore((s) => s.narrationSpeed);
  const setStoreNarrationSpeed = useSettingsStore((s) => s.setNarrationSpeed);
  const volume = useSettingsStore((s) => s.volume);
  const isMuted = useSettingsStore((s) => s.isMuted);
  const setStoreVolume = useSettingsStore((s) => s.setVolume);
  const toggleStoreMute = useSettingsStore((s) => s.toggleMute);
  const narratorChattiness = useSettingsStore((s) => s.narratorChattiness);
  const savedPosition = useLibraryStore((s) => s.readingPositions[bookId]);
  const saveReadingPosition = useLibraryStore((s) => s.saveReadingPosition);

  const initialSegmentIndex = (() => {
    if (segments.length === 0) return 0;
    if (savedPosition?.textSegmentId) {
      const byId = segments.findIndex((s) => s.id === savedPosition.textSegmentId);
      if (byId >= 0) return byId;
    }
    const idx = savedPosition?.segmentIndex ?? 0;
    return Math.min(Math.max(0, idx), segments.length - 1);
  })();

  const initialSavedOffset =
    savedPosition?.audioOffsetSeconds && Number.isFinite(savedPosition.audioOffsetSeconds)
      ? Math.max(0, savedPosition.audioOffsetSeconds)
      : 0;

  const pendingRestoreOffsetRef = useRef<number | null>(
    initialSavedOffset > 0 ? initialSavedOffset : null
  );
  const pendingRestoreFractionRef = useRef<number | null>(null);
  const requestIdRef = useRef<number>(0);
  const prewarmedBookRef = useRef<string | null>(null);

  const [currentSegmentIndex, setCurrentSegmentIndex] = useState<number>(initialSegmentIndex);
  const [selectedSentenceState, setSelectedSentenceState] = useState<{
    segmentIndex: number;
    sentenceIndex: number;
  } | null>(null);
  const [narratorId, setNarratorId] = useState<string>(
    () => getNarratorProfileById(savedPosition?.narratorId || defaultNarratorId).id
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(initialSavedOffset);
  const [duration, setDuration] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeEmotion, setActiveEmotion] = useState<{
    emotion: string;
    intensity?: string;
    delivery?: string;
  } | null>({ emotion: "neutral" });
  const isDemoUser = useAuthStore((s) => Boolean(s.user?.isDemo));
  const demoIntroSegmentIndex = useMemo(
    () => (isDemoUser ? findSecondStoryPageSegmentIndex(segments) : null),
    [isDemoUser, segments]
  );
  const demoIntroPlayedRef = useRef<Set<string>>(new Set());
  const [activeReaction, setActiveReaction] = useState<ActiveNarratorReaction | null>(null);
  const [isPlayingReaction, setIsPlayingReaction] = useState<boolean>(false);

  const currentNarrator: NarratorProfile =
    availableNarrators.find((n) => n.id === narratorId) ?? getNarratorProfileById(narratorId);
  const activeSegment = segments[currentSegmentIndex] ?? null;
  const lastRemoteSyncAtRef = useRef<number>(0);
  const inFlightRequestsRef = useRef<Map<string, Promise<string | undefined>>>(new Map());
  const predictiveAbortRef = useRef<AbortController | null>(null);
  const progressIndex = useMemo(
    () => buildBookProgressIndex(segments, skippedSegmentIndices),
    [segments, skippedSegmentIndices]
  );
  const bookProgressPercentage = useMemo(
    () =>
      computeBookProgressPercentage(
        progressIndex,
        currentSegmentIndex,
        currentTime,
        duration
      ),
    [progressIndex, currentSegmentIndex, currentTime, duration]
  );

  const buildAudioCacheKey = useCallback(
    (segmentId: string, targetNarrator: NarratorProfile, speed: number) =>
      `${segmentId}:${targetNarrator.dbId}:${targetNarrator.languageCode}:${speed.toFixed(2)}`,
    []
  );

  const cancelPredictiveWork = useCallback(
    (reason: string, preserveCacheKey?: string) => {
      predictiveAbortRef.current?.abort();
      predictiveAbortRef.current = null;
      prefetchAbortRef.current?.abort();
      prefetchAbortRef.current = null;
      if (preserveCacheKey) {
        const preserved = inFlightRequestsRef.current.get(preserveCacheKey);
        inFlightRequestsRef.current.clear();
        if (preserved) {
          inFlightRequestsRef.current.set(preserveCacheKey, preserved);
        }
      } else {
        inFlightRequestsRef.current.clear();
      }
      if (UUID_REGEX.test(bookId) && typeof services.library.cancelPredictiveNarration === "function") {
        void services.library.cancelPredictiveNarration(bookId, reason).catch(() => undefined);
      }
    },
    [bookId]
  );

  useEffect(() => {
    return () => {
      cancelPredictiveWork("book_changed_or_unmount");
    };
  }, [cancelPredictiveWork]);

  const triggerPredictiveLookahead = useCallback(
    async (segmentId: string, targetNarrator: NarratorProfile, speed: number): Promise<boolean> => {
      if (!UUID_REGEX.test(bookId) || !UUID_REGEX.test(segmentId)) return false;
      if (typeof services.library.preparePredictiveNarration !== "function") return false;
      predictiveAbortRef.current?.abort();
      const controller = new AbortController();
      predictiveAbortRef.current = controller;

      try {
        const res = await services.library.preparePredictiveNarration(
          bookId,
          {
            currentSegmentId: segmentId,
            narratorId: targetNarrator.dbId,
            speed,
            language: bookLanguage || targetNarrator.languageCode,
            lookaheadWindow: 2,
            pregenerateAudio: true,
            pregenerateCount: 1,
          },
          controller.signal
        );
        return Boolean(res?.scheduled);
      } catch {
        return false;
      }
    },
    [bookId]
  );

  const prefetchSegmentAt = useCallback(
    (index: number, targetNarrator: NarratorProfile, signal?: AbortSignal) => {
      const seg = segments[index];
      if (
        !seg ||
        !UUID_REGEX.test(bookId) ||
        !UUID_REGEX.test(seg.id) ||
        !hasSpeakableNarrationText(seg.text)
      ) {
        return;
      }
      const cacheKey = buildAudioCacheKey(seg.id, targetNarrator, playbackSpeed);
      const sharedKey = buildSharedNarrationKey(
        bookId,
        seg.id,
        targetNarrator.dbId,
        playbackSpeed,
        bookLanguage || targetNarrator.languageCode
      );
      const sharedDefaultKey = buildSharedNarrationKey(
        bookId,
        seg.id,
        targetNarrator.dbId,
        playbackSpeed
      );
      const existingSharedUrl =
        sharedAudioUrlCache.get(sharedKey) ?? sharedAudioUrlCache.get(sharedDefaultKey);
      if (existingSharedUrl) {
        audioCacheRef.current.set(cacheKey, existingSharedUrl);
        const existingEmotion =
          sharedEmotionCache.get(sharedKey) ?? sharedEmotionCache.get(sharedDefaultKey);
        if (existingEmotion) {
          emotionCacheRef.current.set(cacheKey, existingEmotion);
        }
        prewarmAudioElement(sharedKey, existingSharedUrl);
        return;
      }
      if (audioCacheRef.current.has(cacheKey) || inFlightRequestsRef.current.has(cacheKey)) {
        return;
      }
      const existingSharedInFlight =
        sharedInFlightNarrationRequests.get(sharedKey) ??
        sharedInFlightNarrationRequests.get(sharedDefaultKey);
      if (existingSharedInFlight) {
        const joinedPromise = existingSharedInFlight
          .then((res) => {
            if (!res?.audioUrl) return undefined;
            audioCacheRef.current.set(cacheKey, res.audioUrl);
            if (res.emotion?.emotion) {
              emotionCacheRef.current.set(cacheKey, {
                emotion: res.emotion.emotion,
                intensity: res.emotion.intensity,
                delivery: res.emotion.delivery,
              });
            }
            return res.audioUrl;
          })
          .catch(() => undefined)
          .finally(() => {
            inFlightRequestsRef.current.delete(cacheKey);
          });
        inFlightRequestsRef.current.set(cacheKey, joinedPromise);
        return;
      }
      const effectiveSignal =
        signal ?? (prefetchAbortRef.current ??= new AbortController()).signal;
      const requestPromise = services.library
        .generateSegmentNarration(
          bookId,
          {
            textSegmentId: seg.id,
            narratorId: targetNarrator.dbId,
            speed: playbackSpeed,
            language: bookLanguage || targetNarrator.languageCode,
          },
          effectiveSignal
        )
        .then((res) => {
          if (effectiveSignal.aborted) return undefined;
          const resolvedUrl = res.audioUrl ?? undefined;
          if (resolvedUrl) {
            audioCacheRef.current.set(cacheKey, resolvedUrl);
            if (typeof Audio !== "undefined" && !preloadedAudioMapRef.current.has(cacheKey)) {
              const preloader = new Audio();
              preloader.preload = "auto";
              preloader.src = resolvedUrl;
              if (typeof preloader.load === "function") {
                preloader.load();
              }
              preloadedAudioMapRef.current.set(cacheKey, preloader);
              if (preloadedAudioMapRef.current.size > 6) {
                const oldestKey = preloadedAudioMapRef.current.keys().next().value;
                if (oldestKey) {
                  preloadedAudioMapRef.current.delete(oldestKey);
                }
              }
            }
          }
          const emotionMeta = res.emotion?.emotion
            ? {
                emotion: res.emotion.emotion,
                intensity: res.emotion.intensity,
                delivery: res.emotion.delivery,
              }
            : null;
          if (emotionMeta) {
            emotionCacheRef.current.set(cacheKey, emotionMeta);
          }
          return resolvedUrl;
        })
        .catch(() => undefined)
        .finally(() => {
          inFlightRequestsRef.current.delete(cacheKey);
        });
      inFlightRequestsRef.current.set(cacheKey, requestPromise);
    },
    [bookId, bookLanguage, segments, playbackSpeed, buildAudioCacheKey]
  );

  // Pre-warm only the initial eligible playable segment once per book open so clicking Play starts without delay
  useEffect(() => {
    if (segments.length === 0) return;
    const key = `${bookId}:${segments.length}`;
    if (prewarmedBookRef.current === key) return;
    prewarmedBookRef.current = key;
    const targetIdx =
      findNextEligibleSegmentIndex(initialSegmentIndex, segments.length, skippedSegmentIndices) ??
      initialSegmentIndex;
    const controller = new AbortController();
    prefetchSegmentAt(targetIdx, currentNarrator, controller.signal);
    return () => {
      controller.abort();
    };
  }, [
    bookId,
    segments.length,
    initialSegmentIndex,
    skippedSegmentIndices,
    currentNarrator,
    prefetchSegmentAt,
  ]);

  const persistPosition = useCallback(
    (segIdx: number, offsetSec: number, nId: string, speed: number, forceRemote = false) => {
      if (!bookId || segments.length === 0) return;
      const seg = segments[segIdx];
      const safeOffset = Number.isFinite(offsetSec) ? Math.max(0, offsetSec) : 0;
      const segDuration =
        audioRef.current && Number.isFinite(audioRef.current.duration)
          ? audioRef.current.duration
          : 0;
      const pct = Math.round(
        computeBookProgressPercentage(progressIndex, segIdx, safeOffset, segDuration)
      );

      saveReadingPosition({
        bookId,
        textSegmentId: seg?.id ?? null,
        pageNumber: seg?.pageNumber ?? 1,
        progressPercentage: pct,
        segmentIndex: segIdx,
        audioOffsetSeconds: safeOffset,
        narratorId: nId,
        playbackSpeed: speed,
        updatedAt: new Date().toISOString(),
      });

      const now = Date.now();
      if (forceRemote || now - lastRemoteSyncAtRef.current > 4000) {
        lastRemoteSyncAtRef.current = now;
        const syncPromise = services.progress
          .saveProgress({
            bookId,
            chapterId: "",
            textSegmentId: seg?.id && UUID_REGEX.test(seg.id) ? seg.id : "",
            pageNumber: seg?.pageNumber ?? 1,
            audioOffsetSeconds: safeOffset,
            progressPercentage: pct,
          })
          .catch(() => {
            // Keep local session reading position intact on transient network failure
          });
        latestProgressSyncRef.current = syncPromise;
      }
    },
    [bookId, segments, progressIndex, audioRef, saveReadingPosition]
  );

  // Sync audio element playbackRate & volume across book & reaction audio elements whenever changed
  useEffect(() => {
    const effectiveVolume = isMuted ? 0 : volume;
    applyAudioElementSettings(audioRef.current, playbackSpeed, effectiveVolume);
    applyAudioElementSettings(reactionAudioRef?.current, playbackSpeed, effectiveVolume);
  }, [playbackSpeed, volume, isMuted, audioRef, reactionAudioRef]);

  // Keep global mini-player synchronized with the active book, segment, and playback state
  useEffect(() => {
    if (!bookId || segments.length === 0) return;
    const playerState = usePlayerStore.getState();
    const seg = segments[currentSegmentIndex];
    if (playerState.activeBookId !== bookId) {
      playerState.setActiveBook(bookId, seg?.sectionTitle ?? null, seg?.id ?? null);
    } else if (seg && playerState.activeSegmentId !== seg.id) {
      playerState.setActiveSegment(seg.id, seg.sectionTitle ?? null);
    }
  }, [bookId, segments, currentSegmentIndex]);

  useEffect(() => {
    usePlayerStore.getState().setIsPlaying(isPlaying || isPlayingReaction);
  }, [isPlaying, isPlayingReaction]);

  const stopActiveReactionAudio = useCallback(
    (clearBanner = true) => {
      reactionEpochRef.current += 1;
      if (reactionAudioRef?.current && !reactionAudioRef.current.paused) {
        reactionAudioRef.current.pause();
      }
      pendingNextSegmentIndexRef.current = null;
      setIsPlayingReaction(false);
      if (clearBanner) {
        setActiveReaction(null);
      }
    },
    [reactionAudioRef]
  );

  const isReactionBlockedByClientCooldown = useCallback(
    (segIndex: number, segId: string, level: "NONE" | "MEDIUM" | "MORE") => {
      if (level === "NONE") return true;
      if (reactedSegmentIdsRef.current.has(segId)) return true;
      const lastIdx = lastReactionSegmentIndexRef.current;
      if (lastIdx === null || segIndex <= lastIdx) return false;
      const minGap = level === "MORE" ? 2 : 5;
      return segIndex - lastIdx < minGap;
    },
    []
  );

  const prewarmReactionForSegment = useCallback(
    (
      segIndex: number,
      segment: BookNarrationSegment,
      targetNarrator: NarratorProfile,
      speed: number
    ) => {
      const liveChattiness = useSettingsStore.getState().narratorChattiness;
      if (
        liveChattiness === "NONE" ||
        !UUID_REGEX.test(bookId) ||
        !UUID_REGEX.test(segment.id) ||
        isReactionBlockedByClientCooldown(segIndex, segment.id, liveChattiness) ||
        typeof services.library.evaluateNarratorReaction !== "function"
      ) {
        return;
      }

      const key = `${bookId}:${segment.id}:${targetNarrator.dbId}:${liveChattiness}`;
      if (prewarmedReactionsRef.current.has(key)) return;

      const isDemoIntro =
        isDemoUser &&
        demoIntroSegmentIndex !== null &&
        segIndex === demoIntroSegmentIndex &&
        !demoIntroPlayedRef.current.has(bookId);

      const epochAtStart = reactionEpochRef.current;
      const promise = latestProgressSyncRef.current
        .then(() => {
          if (
            !isMountedRef.current ||
            reactionEpochRef.current !== epochAtStart ||
            useSettingsStore.getState().narratorChattiness === "NONE"
          ) {
            return null;
          }
          return services.library.evaluateNarratorReaction(bookId, {
            textSegmentId: segment.id,
            narratorId: targetNarrator.dbId,
            chattiness: useSettingsStore.getState().narratorChattiness,
            speed,
            ...(isDemoIntro ? { isDemoIntro: true } : {}),
          });
        })
        .then((res) => {
          settledReactionsRef.current.set(key, res);
          return res;
        })
        .catch(() => {
          settledReactionsRef.current.set(key, null);
          return null;
        });

      prewarmedReactionsRef.current.set(key, promise);
    },
    [bookId, isReactionBlockedByClientCooldown, isDemoUser, demoIntroSegmentIndex]
  );

  // Immediately silence or cancel pending proactive reactions if user switches chattiness to NONE,
  // and pre-warm the currently playing segment if user enables MEDIUM/MORE mid-playback.
  useEffect(() => {
    if (narratorChattiness !== "NONE") {
      if (isPlaying && activeSegment) {
        prewarmReactionForSegment(
          currentSegmentIndex,
          activeSegment,
          currentNarrator,
          playbackSpeed
        );
      }
      return;
    }
    reactionEpochRef.current += 1;
    const pendingNext = pendingNextSegmentIndexRef.current;
    pendingNextSegmentIndexRef.current = null;
    if (reactionAudioRef?.current && !reactionAudioRef.current.paused) {
      reactionAudioRef.current.pause();
    }
    void Promise.resolve().then(() => {
      if (!isMountedRef.current) return;
      setIsPlayingReaction(false);
      setActiveReaction(null);
      if (pendingNext !== null && pendingNext < segments.length) {
        const aud = audioRef.current;
        if (aud && aud.paused) {
          setCurrentSegmentIndex(pendingNext);
        }
      }
    });
  }, [
    narratorChattiness,
    reactionAudioRef,
    segments.length,
    audioRef,
    isPlaying,
    activeSegment,
    currentSegmentIndex,
    currentNarrator,
    playbackSpeed,
    prewarmReactionForSegment,
  ]);

  const playSegmentAt = useCallback(
    async (
      index: number,
      targetNarrator: NarratorProfile,
      autoPlay = true,
      explicitRestoreOffset?: number
    ) => {
      let resolvedIndex = index;
      let segment = segments[resolvedIndex];
      while (segment && !hasSpeakableNarrationText(segment.text)) {
        resolvedIndex += 1;
        while (
          resolvedIndex < segments.length &&
          skippedSegmentIndices?.has(resolvedIndex)
        ) {
          resolvedIndex += 1;
        }
        segment = segments[resolvedIndex];
      }
      if (!segment) {
        setIsPlaying(false);
        setIsGenerating(false);
        return;
      }
      index = resolvedIndex;

      const requestId = ++requestIdRef.current;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const cacheKey = buildAudioCacheKey(segment.id, targetNarrator, playbackSpeed);
      let audioUrl = audioCacheRef.current.get(cacheKey);
      const cachedEmotion = emotionCacheRef.current.get(cacheKey) ?? null;
      const cachedDuration = durationCacheRef.current.get(cacheKey) ?? 0;

      // Stop currently playing book or reaction audio immediately so overlapping audio never bleeds through
      stopActiveReactionAudio(true);
      const sameLoadedSource = Boolean(
        audioRef.current &&
          audioUrl &&
          urlsMatch(audioRef.current.src, audioUrl) &&
          Number.isFinite(audioRef.current.duration) &&
          audioRef.current.duration > 0
      );
      if (!sameLoadedSource && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }

      const restoreOffset =
        explicitRestoreOffset !== undefined
          ? explicitRestoreOffset
          : pendingRestoreOffsetRef.current ?? 0;

      if (restoreOffset > 0) {
        pendingRestoreOffsetRef.current = restoreOffset;
      }

      setCurrentSegmentIndex(index);
      setErrorMessage(null);
      setCurrentTime(restoreOffset);
      setDuration(
        sameLoadedSource && audioRef.current
          ? audioRef.current.duration
          : cachedDuration
      );

      persistPosition(index, restoreOffset, targetNarrator.id, playbackSpeed, true);
      if (autoPlay) {
        // Begin evaluating current segment in parallel with TTS fetch/playback so
        // any eligible reaction is ready before the segment ends.
        prewarmReactionForSegment(index, segment, targetNarrator, playbackSpeed);
      }

      if (emotionCacheRef.current.has(cacheKey)) {
        setActiveEmotion(emotionCacheRef.current.get(cacheKey) ?? { emotion: "neutral" });
      } else {
        setActiveEmotion({ emotion: "neutral" });
      }

      const sharedKey = buildSharedNarrationKey(
        bookId,
        segment.id,
        targetNarrator.dbId,
        playbackSpeed,
        bookLanguage || targetNarrator.languageCode
      );
      const sharedDefaultKey = buildSharedNarrationKey(
        bookId,
        segment.id,
        targetNarrator.dbId,
        playbackSpeed
      );
      if (!audioUrl) {
        const sharedUrl =
          sharedAudioUrlCache.get(sharedKey) ?? sharedAudioUrlCache.get(sharedDefaultKey);
        if (sharedUrl) {
          audioUrl = sharedUrl;
          audioCacheRef.current.set(cacheKey, sharedUrl);
          const sharedEmo =
            sharedEmotionCache.get(sharedKey) ?? sharedEmotionCache.get(sharedDefaultKey);
          if (sharedEmo) {
            emotionCacheRef.current.set(cacheKey, sharedEmo);
            setActiveEmotion(sharedEmo);
          }
        }
      }

      if (!audioUrl) {
        setIsGenerating(true);
        try {
          const inFlight = inFlightRequestsRef.current.get(cacheKey);
          if (inFlight) {
            audioUrl = await inFlight;
            if (controller.signal.aborted || requestId !== requestIdRef.current) return;
            if (emotionCacheRef.current.has(cacheKey)) {
              setActiveEmotion(emotionCacheRef.current.get(cacheKey) ?? null);
            }
          }

          if (!audioUrl) {
            const sharedInFlight =
              sharedInFlightNarrationRequests.get(sharedKey) ??
              sharedInFlightNarrationRequests.get(sharedDefaultKey);
            if (sharedInFlight) {
              const sharedRes = await sharedInFlight;
              if (controller.signal.aborted || requestId !== requestIdRef.current) return;
              audioUrl = sharedRes?.audioUrl ?? undefined;
              if (sharedRes?.emotion?.emotion) {
                const emo = {
                  emotion: sharedRes.emotion.emotion,
                  intensity: sharedRes.emotion.intensity,
                  delivery: sharedRes.emotion.delivery,
                };
                emotionCacheRef.current.set(cacheKey, emo);
                setActiveEmotion(emo);
              }
            }
          }

          if (!audioUrl) {
            if (UUID_REGEX.test(segment.id) && UUID_REGEX.test(bookId)) {
              const generated = await services.library.generateSegmentNarration(
                bookId,
                {
                  textSegmentId: segment.id,
                  narratorId: targetNarrator.dbId,
                  speed: playbackSpeed,
                  language: bookLanguage || targetNarrator.languageCode,
                },
                controller.signal
              );
              if (controller.signal.aborted || requestId !== requestIdRef.current) return;
              if (generated.generationStatus === "SKIPPED") {
                setIsGenerating(false);
                for (let next = index + 1; next < segments.length; next += 1) {
                  if (
                    !skippedSegmentIndices?.has(next) &&
                    hasSpeakableNarrationText(segments[next].text)
                  ) {
                    setCurrentSegmentIndex(next);
                    return;
                  }
                }
                setIsPlaying(false);
                return;
              }
              audioUrl = generated.audioUrl ?? undefined;
              const emotionMeta = generated.emotion?.emotion
                ? {
                    emotion: generated.emotion.emotion,
                    intensity: generated.emotion.intensity,
                    delivery: generated.emotion.delivery,
                  }
                : null;
              if (emotionMeta) {
                emotionCacheRef.current.set(cacheKey, emotionMeta);
                setActiveEmotion(emotionMeta);
              }
            } else {
              const cleanedText = prepareTextForNarration(segment.text);
              const preview = await services.narrators.generatePreview(targetNarrator.dbId, {
                text: (cleanedText || segment.text).slice(0, 595),
                languageCode: targetNarrator.languageCode,
              });
              if (controller.signal.aborted || requestId !== requestIdRef.current) return;
              audioUrl = preview.audioUrl;
            }
          }

          if (!audioUrl) {
            throw new Error("Server narration did not return an audio playback URL.");
          }
          audioCacheRef.current.set(cacheKey, audioUrl);
        } catch (err) {
          if (
            (err instanceof DOMException && err.name === "AbortError") ||
            controller.signal.aborted ||
            requestId !== requestIdRef.current
          ) {
            return;
          }
          const msg = err instanceof Error ? err.message : "Failed to generate narration.";
          setErrorMessage(msg);
          setIsPlaying(false);
          setIsGenerating(false);
          if (isDevPreviewSession()) {
            toast.info(msg);
          } else {
            toast.error(msg);
          }
          return;
        } finally {
          if (!controller.signal.aborted && requestId === requestIdRef.current) {
            setIsGenerating(false);
          }
        }
      }

      if (
        controller.signal.aborted ||
        requestId !== requestIdRef.current ||
        !audioRef.current
      ) {
        return;
      }

      const audio = audioRef.current;
      markTargetAudioReady();
      const alreadyLoaded = Boolean(
        urlsMatch(audio.src, audioUrl) &&
          Number.isFinite(audio.duration) &&
          audio.duration > 0
      );
      if (alreadyLoaded) {
        const fractionRestore = pendingRestoreFractionRef.current;
        const effectiveOffset =
          fractionRestore !== null && fractionRestore > 0
            ? fractionRestore * audio.duration
            : restoreOffset;
        const safeOffset = Math.min(
          Math.max(0, effectiveOffset),
          Math.max(0, audio.duration - 0.15)
        );
        audio.currentTime = safeOffset;
        setCurrentTime(safeOffset);
        setDuration(audio.duration);
        pendingRestoreOffsetRef.current = null;
        if (fractionRestore !== null) {
          pendingRestoreFractionRef.current = null;
          setSelectedSentenceState(null);
        }
      } else {
        audio.pause();
        audio.src = audioUrl;
      }
      loadedSegmentIdentityRef.current = {
        segmentId: segment.id,
        narratorDbId: targetNarrator.dbId,
      };
      audio.playbackRate = playbackSpeed;
      audio.volume = isMuted ? 0 : volume;

      if (autoPlay) {
        const isBuffered = audio.readyState >= 3;
        if (!isBuffered) {
          setIsGenerating(true);
        } else {
          setIsPlaying(true);
        }
        try {
          markPlayInvoked();
          await audio.play();
          if (controller.signal.aborted || requestId !== requestIdRef.current) {
            if (!audio.paused && requestId !== requestIdRef.current) {
              audio.pause();
            }
            return;
          }
          setIsGenerating(false);
          setIsPlaying(true);
          void triggerPredictiveLookahead(segment.id, targetNarrator, playbackSpeed);
          prefetchSegmentAt(index + 1, targetNarrator);
          prefetchSegmentAt(index + 2, targetNarrator);
        } catch (err) {
          if (controller.signal.aborted || requestId !== requestIdRef.current) return;
          setIsGenerating(false);
          setIsPlaying(false);
          const msg =
            err instanceof Error
              ? `Playback could not start: ${err.message}`
              : "Browser blocked audio playback. Click Play to listen.";
          setErrorMessage(msg);
          toast.error(msg);
        }
      }
    },
    [bookId, segments, playbackSpeed, isMuted, volume, persistPosition, audioRef, prefetchSegmentAt, stopActiveReactionAudio, triggerPredictiveLookahead, prewarmReactionForSegment]
  );

  const togglePlay = useCallback(async () => {
    if (!activeSegment || isGenerating) return;

    if (isPlayingReaction && reactionAudioRef?.current && !reactionAudioRef.current.paused) {
      reactionAudioRef.current.pause();
      setIsPlayingReaction(false);
      return;
    }

    stopActiveReactionAudio(true);

    const audio = audioRef.current;
    if (isPlaying && audio) {
      audio.pause();
      persistPosition(currentSegmentIndex, audio.currentTime, currentNarrator.id, playbackSpeed, true);
      return;
    }

    const cacheKey = buildAudioCacheKey(activeSegment.id, currentNarrator, playbackSpeed);
    const cachedUrl = audioCacheRef.current.get(cacheKey);
    const sameSegmentLoaded = Boolean(
      audio &&
        loadedSegmentIdentityRef.current?.segmentId === activeSegment.id &&
        loadedSegmentIdentityRef.current?.narratorDbId === currentNarrator.dbId &&
        Boolean(audio.src)
    );

    if (audio && ((cachedUrl && urlsMatch(audio.src, cachedUrl)) || sameSegmentLoaded)) {
      try {
        markResumeRequested("toggle-play");
        markTargetAudioReady();
        audio.playbackRate = playbackSpeed;
        audio.volume = isMuted ? 0 : volume;
        setIsPlaying(true);
        markPlayInvoked();
        await audio.play();
      } catch (err) {
        setIsPlaying(false);
        const msg = err instanceof Error ? err.message : "Unable to resume audio playback.";
        setErrorMessage(msg);
        toast.error(msg);
      }
      return;
    }

    const resumeOffset = pendingRestoreOffsetRef.current ?? currentTime ?? 0;
    await playSegmentAt(currentSegmentIndex, currentNarrator, true, resumeOffset);
  }, [
    activeSegment,
    isGenerating,
    isPlaying,
    currentSegmentIndex,
    currentNarrator,
    playbackSpeed,
    isMuted,
    volume,
    currentTime,
    persistPosition,
    playSegmentAt,
    audioRef,
    isPlayingReaction,
    reactionAudioRef,
    stopActiveReactionAudio,
  ]);

  const pauseAtCurrentPosition = useCallback((): PlaybackSnapshot => {
    reactionEpochRef.current += 1;
    const audio = audioRef.current;
    const exactOffset =
      audio && Number.isFinite(audio.currentTime) && audio.currentTime > 0
        ? audio.currentTime
        : currentTime;
    const snapshot: PlaybackSnapshot = {
      wasPlaying: isPlaying || Boolean(audio && !audio.paused),
      segmentIndex: currentSegmentIndex,
      offsetSeconds: exactOffset,
      narratorId: currentNarrator.id,
    };

    if (audio && !audio.paused) {
      audio.pause();
    }
    const reactionAudio = reactionAudioRef?.current;
    if (reactionAudio && !reactionAudio.paused) {
      reactionAudio.pause();
      setIsPlayingReaction(false);
    }
    setIsPlaying(false);
    pendingRestoreOffsetRef.current = exactOffset;
    setCurrentTime(exactOffset);
    persistPosition(
      currentSegmentIndex,
      exactOffset,
      currentNarrator.id,
      playbackSpeed,
      true
    );
    return snapshot;
  }, [
    audioRef,
    reactionAudioRef,
    currentTime,
    isPlaying,
    currentSegmentIndex,
    currentNarrator.id,
    playbackSpeed,
    persistPosition,
  ]);

  const resumeFromSnapshot = useCallback(
    async (snapshot: PlaybackSnapshot) => {
      if (segments.length === 0) return;
      markResumeRequested("interaction-resume");
      const safeIndex = Math.min(Math.max(0, snapshot.segmentIndex), segments.length - 1);
      const targetSeg = segments[safeIndex];
      const targetNarrator = getNarratorProfileById(snapshot.narratorId || currentNarrator.id);
      const audio = audioRef.current;
      const cacheKey = buildAudioCacheKey(targetSeg.id, targetNarrator, playbackSpeed);
      const cachedUrl = audioCacheRef.current.get(cacheKey);
      const sameSegmentLoaded = Boolean(
        audio &&
          loadedSegmentIdentityRef.current?.segmentId === targetSeg.id &&
          loadedSegmentIdentityRef.current?.narratorDbId === targetNarrator.dbId &&
          Boolean(audio.src)
      );

      pendingRestoreOffsetRef.current = snapshot.offsetSeconds;
      if (
        audio &&
        safeIndex === currentSegmentIndex &&
        ((cachedUrl && urlsMatch(audio.src, cachedUrl)) || sameSegmentLoaded)
      ) {
        try {
          markTargetAudioReady();
          if (Number.isFinite(snapshot.offsetSeconds) && snapshot.offsetSeconds >= 0) {
            audio.currentTime = snapshot.offsetSeconds;
            setCurrentTime(snapshot.offsetSeconds);
          }
          audio.playbackRate = playbackSpeed;
          audio.volume = isMuted ? 0 : volume;
          setIsPlaying(true);
          markPlayInvoked();
          await audio.play();
          pendingRestoreOffsetRef.current = null;
          return;
        } catch (err) {
          setIsPlaying(false);
          const msg = err instanceof Error ? err.message : "Unable to resume audio playback.";
          setErrorMessage(msg);
          toast.error(msg);
          return;
        }
      }

      await playSegmentAt(safeIndex, targetNarrator, true, snapshot.offsetSeconds);
    },
    [
      segments,
      currentNarrator.id,
      audioRef,
      currentSegmentIndex,
      playbackSpeed,
      isMuted,
      volume,
      playSegmentAt,
    ]
  );

  const goToSegment = useCallback(
    (
      index: number,
      shouldPlay = isPlaying,
      sentenceFraction = 0,
      sentenceIndex?: number
    ) => {
      if (index < 0 || index >= segments.length) return;
      const targetSeg = segments[index];
      const prevActiveSeg = segments[currentSegmentIndex];
      const isChapterChange = Boolean(
        prevActiveSeg &&
          targetSeg &&
          (targetSeg.chapterId && prevActiveSeg.chapterId
            ? targetSeg.chapterId !== prevActiveSeg.chapterId
            : targetSeg.sectionIndex !== prevActiveSeg.sectionIndex)
      );
      const targetCacheKey = buildAudioCacheKey(
        targetSeg.id,
        currentNarrator,
        playbackSpeed
      );
      if (isChapterChange || Math.abs(index - currentSegmentIndex) >= 2) {
        cancelPredictiveWork("chapter_or_segment_jump", targetCacheKey);
      }
      reactionEpochRef.current += 1;
      pendingNextSegmentIndexRef.current = null;
      stopActiveReactionAudio(true);
      pendingRestoreOffsetRef.current = null;

      if (shouldPlay) {
        markInteractionCompleted("line-click");
        markResumeRequested("line-click");
      }

      const safeFraction =
        Number.isFinite(sentenceFraction) && sentenceFraction > 0 && sentenceFraction < 1
          ? sentenceFraction
          : 0;

      if (typeof sentenceIndex === "number") {
        setSelectedSentenceState({ segmentIndex: index, sentenceIndex });
      } else {
        setSelectedSentenceState(null);
      }

      // Fast seek inside the currently loaded segment without re-fetching TTS audio
      const audio = audioRef.current;
      const cacheKey = targetCacheKey;
      const cachedUrl = audioCacheRef.current.get(cacheKey);
      const cachedEmotion = emotionCacheRef.current.get(cacheKey) ?? null;
      if (
        index === currentSegmentIndex &&
        audio &&
        (urlsMatch(audio.src, cachedUrl) || (Boolean(audio.src) && Number.isFinite(audio.duration) && audio.duration > 0)) &&
        Number.isFinite(audio.duration) &&
        audio.duration > 0
      ) {
        requestIdRef.current += 1;
        abortRef.current?.abort();
        if (cachedEmotion) {
          setActiveEmotion(cachedEmotion);
        }
        setDuration(audio.duration);
        const targetOffset = Math.min(
          Math.max(0, safeFraction * audio.duration),
          Math.max(0, audio.duration - 0.15)
        );
        audio.currentTime = targetOffset;
        setCurrentTime(targetOffset);
        pendingRestoreFractionRef.current = null;
        setSelectedSentenceState(null);
        if (shouldPlay && audio.paused) {
          setIsPlaying(true);
          void audio.play().catch(() => setIsPlaying(false));
        }
        persistPosition(index, targetOffset, currentNarrator.id, playbackSpeed, true);
        return;
      }

      pendingRestoreFractionRef.current = safeFraction > 0 ? safeFraction : null;

      if (shouldPlay) {
        void playSegmentAt(index, currentNarrator, true, 0);
      } else {
        requestIdRef.current += 1;
        abortRef.current?.abort();
        if (audioRef.current && !audioRef.current.paused) {
          audioRef.current.pause();
        }
        setIsPlaying(false);
        setIsGenerating(false);
        setCurrentSegmentIndex(index);
        setCurrentTime(0);
        setDuration(0);
        setErrorMessage(null);
        persistPosition(index, 0, currentNarrator.id, playbackSpeed, true);
      }
    },
    [
      segments,
      currentSegmentIndex,
      isPlaying,
      playSegmentAt,
      currentNarrator,
      playbackSpeed,
      persistPosition,
      buildAudioCacheKey,
      cancelPredictiveWork,
      audioRef,
      stopActiveReactionAudio,
    ]
  );

  const nextSegment = useCallback(() => {
    const nextIdx = findNextEligibleSegmentIndex(
      currentSegmentIndex + 1,
      segments.length,
      skippedSegmentIndices
    );
    if (nextIdx !== null) {
      goToSegment(nextIdx, isPlaying);
    }
  }, [currentSegmentIndex, segments.length, skippedSegmentIndices, goToSegment, isPlaying]);

  const previousSegment = useCallback(() => {
    const prevIdx = findPreviousEligibleSegmentIndex(
      currentSegmentIndex - 1,
      skippedSegmentIndices
    );
    if (prevIdx !== null) {
      goToSegment(prevIdx, isPlaying);
    }
  }, [currentSegmentIndex, skippedSegmentIndices, goToSegment, isPlaying]);

  const changeNarrator = useCallback(
    (nextNarratorId: string) => {
      const nextNarrator =
        availableNarrators.find(
          (n) => n.id === nextNarratorId || n.dbId === nextNarratorId
        ) ?? getNarratorProfileById(nextNarratorId);

      if (nextNarrator.id === currentNarrator.id && nextNarrator.dbId === currentNarrator.dbId) {
        return;
      }

      const activeSeg = segments[currentSegmentIndex];
      const nextCacheKey = activeSeg
        ? buildAudioCacheKey(activeSeg.id, nextNarrator, playbackSpeed)
        : undefined;

      cancelPredictiveWork("narrator_changed", nextCacheKey);
      reactionEpochRef.current += 1;
      pendingNextSegmentIndexRef.current = null;
      stopActiveReactionAudio(true);

      const audio = audioRef.current;
      const rawOffset =
        audio && Number.isFinite(audio.currentTime) ? audio.currentTime : currentTime;
      const safeOffset = Math.max(0, rawOffset || 0);
      const effectiveDuration =
        audio && Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : duration;

      pendingRestoreOffsetRef.current = safeOffset > 0 ? safeOffset : null;
      pendingRestoreFractionRef.current =
        effectiveDuration > 0 && safeOffset > 0
          ? Math.min(0.99, Math.max(0, safeOffset / effectiveDuration))
          : null;

      const wasPlaying = isPlaying || isGenerating || pendingSwitchAutoPlayRef.current;
      pendingSwitchAutoPlayRef.current = wasPlaying;
      if (audio && !audio.paused) {
        audio.pause();
      }

      setNarratorId(nextNarrator.id);
      setErrorMessage(null);
      persistPosition(currentSegmentIndex, safeOffset, nextNarrator.id, playbackSpeed, true);
      toast.message(`Switching narrator to ${nextNarrator.name}...`);

      if (wasPlaying) {
        markInteractionCompleted("narrator-switch");
        markResumeRequested("narrator-switch");
        void playSegmentAt(currentSegmentIndex, nextNarrator, true, safeOffset).finally(() => {
          if (requestIdRef.current) {
            pendingSwitchAutoPlayRef.current = false;
          }
        });
      } else {
        pendingSwitchAutoPlayRef.current = false;
        requestIdRef.current += 1;
        abortRef.current?.abort();
        setIsGenerating(false);
        if (activeSeg) {
          const cachedUrl = nextCacheKey ? audioCacheRef.current.get(nextCacheKey) : undefined;
          if (cachedUrl && audio) {
            if (!urlsMatch(audio.src, cachedUrl)) {
              audio.src = cachedUrl;
            }
            audio.playbackRate = playbackSpeed;
            audio.volume = isMuted ? 0 : volume;
            loadedSegmentIdentityRef.current = {
              segmentId: activeSeg.id,
              narratorDbId: nextNarrator.dbId,
            };
          } else {
            prefetchSegmentAt(currentSegmentIndex, nextNarrator);
          }
        }
      }
    },
    [
      availableNarrators,
      currentNarrator.id,
      currentNarrator.dbId,
      segments,
      currentSegmentIndex,
      buildAudioCacheKey,
      playbackSpeed,
      cancelPredictiveWork,
      stopActiveReactionAudio,
      audioRef,
      currentTime,
      duration,
      isPlaying,
      isGenerating,
      persistPosition,
      playSegmentAt,
      isMuted,
      volume,
      prefetchSegmentAt,
    ]
  );

  const setPlaybackSpeed = useCallback(
    (speed: number) => {
      if (!Number.isFinite(speed)) return;
      const clamped = Math.min(2.5, Math.max(0.5, speed));
      cancelPredictiveWork("speed_changed");
      setStoreNarrationSpeed(clamped);
      usePlayerStore.getState().setPlaybackSpeed(clamped);
      const effectiveVolume = isMuted ? 0 : volume;
      applyAudioElementSettings(audioRef.current, clamped, effectiveVolume);
      applyAudioElementSettings(reactionAudioRef?.current, clamped, effectiveVolume);
      persistPosition(currentSegmentIndex, currentTime, currentNarrator.id, clamped, true);
      void services.settings
        .updatePreferences({ narrationSpeed: clamped })
        .catch(() => undefined);
    },
    [
      setStoreNarrationSpeed,
      isMuted,
      volume,
      audioRef,
      reactionAudioRef,
      persistPosition,
      currentSegmentIndex,
      currentTime,
      currentNarrator.id,
    ]
  );

  const seekTo = useCallback(
    (seconds: number) => {
      if (!Number.isFinite(seconds)) return;
      const audio = audioRef.current;
      const maxDuration =
        audio && Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : duration > 0
            ? duration
            : Number.POSITIVE_INFINITY;
      const clamped = Math.min(maxDuration, Math.max(0, seconds));
      if (audio) {
        audio.currentTime = clamped;
      } else {
        pendingRestoreOffsetRef.current = clamped;
      }
      setCurrentTime(clamped);
      persistPosition(currentSegmentIndex, clamped, currentNarrator.id, playbackSpeed, false);
    },
    [audioRef, duration, currentSegmentIndex, currentNarrator.id, playbackSpeed, persistPosition]
  );

  const seekToBookProgress = useCallback(
    (targetPercentage: number) => {
      if (segments.length === 0 || !Number.isFinite(targetPercentage)) return;
      const targetIdx = findSegmentIndexForPercentage(
        progressIndex,
        targetPercentage,
        skippedSegmentIndices
      );
      goToSegment(targetIdx, isPlaying);
    },
    [segments.length, progressIndex, skippedSegmentIndices, goToSegment, isPlaying]
  );

  const setVolume = useCallback(
    (nextVolume: number) => {
      if (!Number.isFinite(nextVolume)) return;
      const clamped = Math.min(1, Math.max(0, nextVolume));
      setStoreVolume(clamped);
      usePlayerStore.getState().setVolume(clamped);
      applyAudioElementSettings(audioRef.current, playbackSpeed, clamped);
      applyAudioElementSettings(reactionAudioRef?.current, playbackSpeed, clamped);
    },
    [setStoreVolume, audioRef, reactionAudioRef, playbackSpeed]
  );

  const toggleMute = useCallback(() => {
    const nextMuted = !(isMuted || volume === 0);
    toggleStoreMute();
    usePlayerStore.getState().toggleMute();
    const restoredVol = useSettingsStore.getState().volume;
    const effectiveVolume = nextMuted ? 0 : restoredVol;
    applyAudioElementSettings(audioRef.current, playbackSpeed, effectiveVolume);
    applyAudioElementSettings(reactionAudioRef?.current, playbackSpeed, effectiveVolume);
  }, [isMuted, volume, toggleStoreMute, audioRef, reactionAudioRef, playbackSpeed]);

  const resumeAfterReaction = useCallback(() => {
    const nextIdx = pendingNextSegmentIndexRef.current;
    pendingNextSegmentIndexRef.current = null;
    setIsPlayingReaction(false);
    setActiveReaction(null);
    if (nextIdx !== null && nextIdx < segments.length) {
      void playSegmentAt(nextIdx, currentNarrator, true, 0);
    } else {
      persistPosition(currentSegmentIndex, 0, currentNarrator.id, playbackSpeed, true);
      toast.success("Reached the end of this document.");
    }
  }, [
    segments.length,
    playSegmentAt,
    currentNarrator,
    persistPosition,
    currentSegmentIndex,
    playbackSpeed,
  ]);

  const skipReaction = useCallback(() => {
    if (reactionAudioRef?.current) {
      reactionAudioRef.current.pause();
    }
    resumeAfterReaction();
  }, [reactionAudioRef, resumeAfterReaction]);

  const toggleReactionPlay = useCallback(() => {
    const aud = reactionAudioRef?.current;
    if (!aud || !activeReaction?.audioUrl) return;
    if (isPlayingReaction) {
      aud.pause();
      setIsPlayingReaction(false);
    } else {
      void aud
        .play()
        .then(() => setIsPlayingReaction(true))
        .catch(() => setIsPlayingReaction(false));
    }
  }, [reactionAudioRef, activeReaction, isPlayingReaction]);

  const replayReaction = useCallback(() => {
    const aud = reactionAudioRef?.current;
    if (!aud || !activeReaction?.audioUrl) return;
    void playAudioFromStart(aud)
      ?.then(() => setIsPlayingReaction(true))
      .catch(() => setIsPlayingReaction(false));
  }, [reactionAudioRef, activeReaction]);

  const handleSegmentEnded = useCallback(async () => {
    pendingRestoreOffsetRef.current = null;
    const nextIdx = findNextEligibleSegmentIndex(
      currentSegmentIndex + 1,
      segments.length,
      skippedSegmentIndices
    );

    const liveChattiness = useSettingsStore.getState().narratorChattiness;
    const evalEpoch = reactionEpochRef.current;

    if (
      liveChattiness !== "NONE" &&
      activeSegment &&
      UUID_REGEX.test(bookId) &&
      UUID_REGEX.test(activeSegment.id) &&
      !isReactionBlockedByClientCooldown(currentSegmentIndex, activeSegment.id, liveChattiness)
    ) {
      try {
        const reactionKey = `${bookId}:${activeSegment.id}:${currentNarrator.dbId}:${liveChattiness}`;
        let evalRes: Awaited<ReturnType<typeof services.library.evaluateNarratorReaction>> | null =
          null;

        if (settledReactionsRef.current.has(reactionKey)) {
          evalRes = settledReactionsRef.current.get(reactionKey) ?? null;
        } else {
          const existingPromise = prewarmedReactionsRef.current.get(reactionKey);
          const isDemoIntro =
            isDemoUser &&
            demoIntroSegmentIndex !== null &&
            currentSegmentIndex === demoIntroSegmentIndex &&
            !demoIntroPlayedRef.current.has(bookId);
          const evalPromise =
            existingPromise ??
            latestProgressSyncRef.current
              .then(() =>
                services.library.evaluateNarratorReaction(bookId, {
                  textSegmentId: activeSegment.id,
                  narratorId: currentNarrator.dbId,
                  chattiness: liveChattiness,
                  speed: playbackSpeed,
                  ...(isDemoIntro ? { isDemoIntro: true } : {}),
                })
              )
              .catch(() => null);

          // Cap segment-boundary wait to 250ms so slow responses never cause noticeable silence
          // between audiobook segments; prewarmed segments resolve immediately in 0ms above.
          evalRes = await Promise.race([
            evalPromise,
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 250)),
          ]);
        }

        // Cancel reaction if user paused, sought, changed chapter, switched narrator, or set NONE mid-flight
        if (
          reactionEpochRef.current !== evalEpoch ||
          useSettingsStore.getState().narratorChattiness === "NONE"
        ) {
          return;
        }

        if (evalRes?.eligible && evalRes.reaction?.audioUrl) {
          // Ensure book audio is completely paused before companion commentary begins (zero overlap)
          if (audioRef.current && !audioRef.current.paused) {
            audioRef.current.pause();
          }
          reactedSegmentIdsRef.current.add(activeSegment.id);
          demoIntroPlayedRef.current.add(bookId);
          lastReactionSegmentIndexRef.current = currentSegmentIndex;
          pendingNextSegmentIndexRef.current = nextIdx;
          setActiveReaction({
            id: evalRes.reaction.id,
            textSegmentId: evalRes.reaction.textSegmentId,
            reactionType: evalRes.reaction.reactionType,
            reactionText: evalRes.reaction.reactionText,
            emotion: evalRes.reaction.emotion,
            audioUrl: evalRes.reaction.audioUrl,
          });

          const rAudio = reactionAudioRef?.current;
          if (rAudio) {
            setIsPlaying(false);
            await loadAndPlayAudio(
              rAudio,
              evalRes.reaction.audioUrl,
              isMuted ? 0 : volume,
              playbackSpeed
            );
            setIsPlayingReaction(true);
            return;
          }
        }
      } catch {
        // Never interrupt audiobook playback when proactive reaction evaluation or playback fails
        setActiveReaction(null);
        setIsPlayingReaction(false);
      }
    }

    if (reactionEpochRef.current !== evalEpoch) {
      return;
    }

    if (nextIdx !== null) {
      markInteractionCompleted("segment-transition");
      markResumeRequested("segment-transition");
      void playSegmentAt(nextIdx, currentNarrator, true, 0);
    } else {
      setIsPlaying(false);
      persistPosition(currentSegmentIndex, 0, currentNarrator.id, playbackSpeed, true);
      toast.success("Reached the end of this document.");
    }
  }, [
    currentSegmentIndex,
    segments.length,
    skippedSegmentIndices,
    activeSegment,
    bookId,
    currentNarrator,
    playbackSpeed,
    audioRef,
    reactionAudioRef,
    isMuted,
    volume,
    isReactionBlockedByClientCooldown,
    playSegmentAt,
    persistPosition,
  ]);

  const retryCurrentSegment = useCallback(() => {
    const cacheKey = activeSegment
      ? buildAudioCacheKey(activeSegment.id, currentNarrator, playbackSpeed)
      : null;
    if (cacheKey) {
      audioCacheRef.current.delete(cacheKey);
      inFlightRequestsRef.current.delete(cacheKey);
    }
    if (activeSegment) {
      const sharedKey = buildSharedNarrationKey(
        bookId,
        activeSegment.id,
        currentNarrator.dbId,
        playbackSpeed,
        bookLanguage || currentNarrator.languageCode
      );
      const sharedDefaultKey = buildSharedNarrationKey(
        bookId,
        activeSegment.id,
        currentNarrator.dbId,
        playbackSpeed
      );
      for (const k of [sharedKey, sharedDefaultKey]) {
        sharedAudioUrlCache.delete(k);
        sharedEmotionCache.delete(k);
        sharedInFlightNarrationRequests.delete(k);
        sharedPreloadedAudioMap.delete(k);
      }
    }
    void playSegmentAt(currentSegmentIndex, currentNarrator, true, currentTime);
  }, [
    activeSegment,
    bookId,
    bookLanguage,
    currentNarrator,
    playbackSpeed,
    currentSegmentIndex,
    currentTime,
    playSegmentAt,
    buildAudioCacheKey,
  ]);

  useEffect(() => {
    isMountedRef.current = true;
    const cache = audioCacheRef.current;
    const prewarmed = prewarmedReactionsRef.current;
    const settled = settledReactionsRef.current;
    const epochRef = reactionEpochRef;
    return () => {
      isMountedRef.current = false;
      epochRef.current += 1;
      abortRef.current?.abort();
      cache.clear();
      prewarmed.clear();
      settled.clear();
    };
  }, []);

  const activeSentenceOverride =
    selectedSentenceState &&
    selectedSentenceState.segmentIndex === currentSegmentIndex
      ? selectedSentenceState.sentenceIndex
      : null;

  return {
    currentSegmentIndex,
    activeSentenceOverride,
    activeSegment,
    currentNarrator,
    narratorId,
    playbackSpeed,
    volume,
    isMuted,
    isPlaying,
    isGenerating,
    currentTime,
    duration,
    bookProgressPercentage,
    errorMessage,
    activeEmotion,
    activeReaction,
    isPlayingReaction,
    narrators: availableNarrators,
    skipReaction,
    replayReaction,
    toggleReactionPlay,
    handleReactionEnded: resumeAfterReaction,
    setVolume,
    toggleMute,
    togglePlay,
    pauseAtCurrentPosition,
    resumeFromSnapshot,
    goToSegment,
    nextSegment,
    previousSegment,
    changeNarrator,
    setPlaybackSpeed,
    seekTo,
    seekToBookProgress,
    retryCurrentSegment,
    handlePlayStateChange: (playing: boolean) => {
      if (playing) {
        markAudioPlaying();
      }
      setIsPlaying(playing);
    },
    handleTimeUpdate: () => {
      if (audioRef.current) {
        const t = audioRef.current.currentTime;
        setCurrentTime(t);
        if (
          pendingRestoreFractionRef.current === null &&
          selectedSentenceState !== null &&
          selectedSentenceState.segmentIndex === currentSegmentIndex &&
          !audioRef.current.paused &&
          t > 0.05
        ) {
          setSelectedSentenceState(null);
        }
        if (Math.floor(t) > 0 && Math.floor(t) % 5 === 0) {
          persistPosition(currentSegmentIndex, t, currentNarrator.id, playbackSpeed, false);
        }
      }
    },
    handleLoadedMetadata: () => {
      const audio = audioRef.current;
      if (!audio) return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
        if (activeSegment) {
          const cacheKey = buildAudioCacheKey(
            activeSegment.id,
            currentNarrator,
            playbackSpeed
          );
          durationCacheRef.current.set(cacheKey, audio.duration);
        }
        const fractionRestore = pendingRestoreFractionRef.current;
        if (fractionRestore !== null && fractionRestore > 0 && audio.duration > 0.5) {
          const safeOffset = Math.min(
            fractionRestore * audio.duration,
            Math.max(0, audio.duration - 0.15)
          );
          audio.currentTime = safeOffset;
          setCurrentTime(safeOffset);
          pendingRestoreFractionRef.current = null;
          setSelectedSentenceState(null);
          return;
        }
        pendingRestoreFractionRef.current = null;

        const restoreOffset = pendingRestoreOffsetRef.current;
        if (restoreOffset !== null && restoreOffset > 0 && audio.duration > 1) {
          const safeOffset = Math.min(restoreOffset, Math.max(0, audio.duration - 0.5));
          audio.currentTime = safeOffset;
          setCurrentTime(safeOffset);
          pendingRestoreOffsetRef.current = null;
        }
      }
    },
    handleAudioError: () => {
      setIsPlaying(false);
      setErrorMessage("Audio playback failed for this segment.");
    },
    handleSegmentEnded,
  };
}
