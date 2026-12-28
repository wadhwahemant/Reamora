"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { toast } from "sonner";
import { isDevPreviewSession } from "@/lib/dev-preview-session";
import {
  getNarratorProfileById,
  NARRATORS_MOCK,
  type NarratorProfile,
} from "@/features/narrators";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { services } from "@/services";
import { useLibraryStore, usePlayerStore, useSettingsStore } from "@/stores";
import {
  buildBookProgressIndex,
  computeBookProgressPercentage,
  findSegmentIndexForPercentage,
} from "../utils/book-progress";
import {
  findNextEligibleSegmentIndex,
  findPreviousEligibleSegmentIndex,
} from "../utils/content-filtering";
import { prepareTextForNarration } from "../utils/narration-cleanup";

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
  const abortRef = useRef<AbortController | null>(null);
  const pendingNextSegmentIndexRef = useRef<number | null>(null);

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

  const [currentSegmentIndex, setCurrentSegmentIndex] = useState<number>(initialSegmentIndex);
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
  } | null>(null);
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
    (reason: string) => {
      predictiveAbortRef.current?.abort();
      predictiveAbortRef.current = null;
      inFlightRequestsRef.current.clear();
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
    (segmentId: string, targetNarrator: NarratorProfile, speed: number) => {
      if (!UUID_REGEX.test(bookId) || !UUID_REGEX.test(segmentId)) return;
      if (typeof services.library.preparePredictiveNarration !== "function") return;
      predictiveAbortRef.current?.abort();
      const controller = new AbortController();
      predictiveAbortRef.current = controller;

      void services.library
        .preparePredictiveNarration(
          bookId,
          {
            currentSegmentId: segmentId,
            narratorId: targetNarrator.dbId,
            speed,
            language: targetNarrator.languageCode,
            lookaheadWindow: 2,
            pregenerateAudio: true,
            pregenerateCount: 1,
          },
          controller.signal
        )
        .catch(() => undefined);
    },
    [bookId]
  );

  const prefetchSegmentAt = useCallback(
    (index: number, targetNarrator: NarratorProfile, signal?: AbortSignal) => {
      const seg = segments[index];
      if (!seg || !UUID_REGEX.test(bookId) || !UUID_REGEX.test(seg.id)) return;
      const cacheKey = buildAudioCacheKey(seg.id, targetNarrator, playbackSpeed);
      if (audioCacheRef.current.has(cacheKey) || inFlightRequestsRef.current.has(cacheKey)) {
        return;
      }
      const requestPromise = (
        signal
          ? services.library.generateSegmentNarration(
              bookId,
              {
                textSegmentId: seg.id,
                narratorId: targetNarrator.dbId,
                speed: playbackSpeed,
                language: targetNarrator.languageCode,
              },
              signal
            )
          : services.library.generateSegmentNarration(bookId, {
              textSegmentId: seg.id,
              narratorId: targetNarrator.dbId,
              speed: playbackSpeed,
              language: targetNarrator.languageCode,
            })
      )
        .then((res) => {
          if (signal?.aborted) return undefined;
          const resolvedUrl = res.audioUrl ?? undefined;
          if (resolvedUrl) {
            audioCacheRef.current.set(cacheKey, resolvedUrl);
            if (typeof Audio !== "undefined") {
              const preloader = new Audio();
              preloader.preload = "auto";
              preloader.src = res.audioUrl ?? "";
            }
          }
          const emotionMeta = res.emotion?.emotion
            ? {
                emotion: res.emotion.emotion,
                intensity: res.emotion.intensity,
                delivery: res.emotion.delivery,
              }
            : null;
          emotionCacheRef.current.set(cacheKey, emotionMeta);
          return resolvedUrl;
        })
        .catch(() => undefined)
        .finally(() => {
          inFlightRequestsRef.current.delete(cacheKey);
        });
      inFlightRequestsRef.current.set(cacheKey, requestPromise);
    },
    [bookId, segments, playbackSpeed, buildAudioCacheKey]
  );

  // Pre-warm the first playable segment immediately on book open so clicking Play starts without delay
  useEffect(() => {
    if (segments.length === 0) return;
    const controller = new AbortController();
    prefetchSegmentAt(initialSegmentIndex, currentNarrator, controller.signal);
    return () => {
      controller.abort();
    };
  }, [bookId, segments.length, initialSegmentIndex, currentNarrator, prefetchSegmentAt]);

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
        void services.progress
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

  const playSegmentAt = useCallback(
    async (
      index: number,
      targetNarrator: NarratorProfile,
      autoPlay = true,
      explicitRestoreOffset?: number
    ) => {
      const segment = segments[index];
      if (!segment) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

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
      setDuration(0);

      persistPosition(index, restoreOffset, targetNarrator.id, playbackSpeed, true);

      const cacheKey = buildAudioCacheKey(segment.id, targetNarrator, playbackSpeed);
      let audioUrl = audioCacheRef.current.get(cacheKey);
      if (emotionCacheRef.current.has(cacheKey)) {
        setActiveEmotion(emotionCacheRef.current.get(cacheKey) ?? null);
      } else {
        setActiveEmotion(null);
      }

      if (!audioUrl) {
        setIsGenerating(true);
        try {
          const inFlight = inFlightRequestsRef.current.get(cacheKey);
          if (inFlight) {
            audioUrl = await inFlight;
            if (emotionCacheRef.current.has(cacheKey)) {
              setActiveEmotion(emotionCacheRef.current.get(cacheKey) ?? null);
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
              audioUrl = generated.audioUrl ?? undefined;
              const emotionMeta = generated.emotion?.emotion
                ? {
                    emotion: generated.emotion.emotion,
                    intensity: generated.emotion.intensity,
                    delivery: generated.emotion.delivery,
                  }
                : null;
              emotionCacheRef.current.set(cacheKey, emotionMeta);
              setActiveEmotion(emotionMeta);
            } else {
              const cleanedText = prepareTextForNarration(segment.text);
              const preview = await services.narrators.generatePreview(targetNarrator.dbId, {
                text: (cleanedText || segment.text).slice(0, 595),
                languageCode: targetNarrator.languageCode,
              });
              audioUrl = preview.audioUrl;
            }
          }

          if (!audioUrl) {
            throw new Error("Server narration did not return an audio playback URL.");
          }
          audioCacheRef.current.set(cacheKey, audioUrl);
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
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
          if (!controller.signal.aborted) {
            setIsGenerating(false);
          }
        }
      }

      if (controller.signal.aborted || !audioRef.current) return;

      const audio = audioRef.current;
      audio.pause();
      audio.src = audioUrl;
      audio.load();
      audio.playbackRate = playbackSpeed;
      audio.volume = isMuted ? 0 : volume;

      if (autoPlay) {
        try {
          await audio.play();
          triggerPredictiveLookahead(segment.id, targetNarrator, playbackSpeed);
          prefetchSegmentAt(index + 1, targetNarrator);
          prefetchSegmentAt(index + 2, targetNarrator);
        } catch (err) {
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
    [bookId, segments, playbackSpeed, isMuted, volume, persistPosition, audioRef, prefetchSegmentAt]
  );

  const togglePlay = useCallback(async () => {
    if (!activeSegment || isGenerating) return;

    const audio = audioRef.current;
    if (isPlaying && audio) {
      audio.pause();
      persistPosition(currentSegmentIndex, audio.currentTime, currentNarrator.id, playbackSpeed, true);
      return;
    }

    const cacheKey = buildAudioCacheKey(activeSegment.id, currentNarrator, playbackSpeed);
    const cachedUrl = audioCacheRef.current.get(cacheKey);

    if (audio && cachedUrl && audio.src === cachedUrl) {
      try {
        audio.playbackRate = playbackSpeed;
        audio.volume = isMuted ? 0 : volume;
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
  ]);

  const pauseAtCurrentPosition = useCallback((): PlaybackSnapshot => {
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
      const safeIndex = Math.min(Math.max(0, snapshot.segmentIndex), segments.length - 1);
      const targetSeg = segments[safeIndex];
      const targetNarrator = getNarratorProfileById(snapshot.narratorId || currentNarrator.id);
      const audio = audioRef.current;
      const cacheKey = buildAudioCacheKey(targetSeg.id, targetNarrator, playbackSpeed);
      const cachedUrl = audioCacheRef.current.get(cacheKey);

      pendingRestoreOffsetRef.current = snapshot.offsetSeconds;
      if (audio && cachedUrl && audio.src === cachedUrl && safeIndex === currentSegmentIndex) {
        try {
          if (Number.isFinite(snapshot.offsetSeconds) && snapshot.offsetSeconds >= 0) {
            audio.currentTime = snapshot.offsetSeconds;
            setCurrentTime(snapshot.offsetSeconds);
          }
          audio.playbackRate = playbackSpeed;
          audio.volume = isMuted ? 0 : volume;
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
    (index: number, shouldPlay = isPlaying) => {
      if (index < 0 || index >= segments.length) return;
      if (Math.abs(index - currentSegmentIndex) > 2) {
        cancelPredictiveWork("chapter_or_segment_jump");
      }
      if (reactionAudioRef?.current && !reactionAudioRef.current.paused) {
        reactionAudioRef.current.pause();
      }
      pendingNextSegmentIndexRef.current = null;
      setActiveReaction(null);
      setIsPlayingReaction(false);
      pendingRestoreOffsetRef.current = null;
      if (shouldPlay) {
        void playSegmentAt(index, currentNarrator, true, 0);
      } else {
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.removeAttribute("src");
          audioRef.current.load();
        }
        setIsPlaying(false);
        setCurrentSegmentIndex(index);
        setCurrentTime(0);
        setDuration(0);
        setErrorMessage(null);
        persistPosition(index, 0, currentNarrator.id, playbackSpeed, true);
      }
    },
    [
      segments.length,
      isPlaying,
      playSegmentAt,
      currentNarrator,
      playbackSpeed,
      persistPosition,
      audioRef,
      reactionAudioRef,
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
      const nextNarrator = getNarratorProfileById(nextNarratorId);
      cancelPredictiveWork("narrator_changed");
      setNarratorId(nextNarrator.id);
      setErrorMessage(null);
      pendingRestoreOffsetRef.current = null;
      persistPosition(currentSegmentIndex, 0, nextNarrator.id, playbackSpeed, true);
      toast.message(`Switching narrator to ${nextNarrator.name}...`);
      void playSegmentAt(currentSegmentIndex, nextNarrator, true, 0);
    },
    [currentSegmentIndex, playbackSpeed, persistPosition, playSegmentAt, cancelPredictiveWork]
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

    if (
      narratorChattiness !== "NONE" &&
      activeSegment &&
      UUID_REGEX.test(bookId) &&
      UUID_REGEX.test(activeSegment.id)
    ) {
      try {
        const evalRes = await Promise.race([
          services.library.evaluateNarratorReaction(bookId, {
            textSegmentId: activeSegment.id,
            narratorId: currentNarrator.dbId,
            chattiness: narratorChattiness,
            speed: playbackSpeed,
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
        ]);

        if (evalRes?.eligible && evalRes.reaction?.audioUrl) {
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

    if (nextIdx !== null) {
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
    narratorChattiness,
    activeSegment,
    bookId,
    currentNarrator,
    playbackSpeed,
    reactionAudioRef,
    isMuted,
    volume,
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
    void playSegmentAt(currentSegmentIndex, currentNarrator, true, currentTime);
  }, [activeSegment, currentNarrator, playbackSpeed, currentSegmentIndex, currentTime, playSegmentAt]);

  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      abortRef.current?.abort();
      cache.clear();
    };
  }, []);

  return {
    currentSegmentIndex,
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
    handlePlayStateChange: (playing: boolean) => setIsPlaying(playing),
    handleTimeUpdate: () => {
      if (audioRef.current) {
        const t = audioRef.current.currentTime;
        setCurrentTime(t);
        if (Math.floor(t) > 0 && Math.floor(t) % 5 === 0) {
          persistPosition(currentSegmentIndex, t, currentNarrator.id, playbackSpeed, false);
        }
      }
    },
    handleLoadedMetadata: () => {
      const audio = audioRef.current;
      if (!audio) return;
      if (Number.isFinite(audio.duration)) {
        setDuration(audio.duration);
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
