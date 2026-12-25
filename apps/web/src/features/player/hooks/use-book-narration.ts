"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { toast } from "sonner";
import {
  getNarratorProfileById,
  NARRATORS_MOCK,
  type NarratorProfile,
} from "@/features/narrators";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { services } from "@/services";
import { useLibraryStore, useSettingsStore } from "@/stores";

interface UseBookNarrationOptions {
  bookId: string;
  segments: BookNarrationSegment[];
  audioRef: RefObject<HTMLAudioElement | null>;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function useBookNarration({ bookId, segments, audioRef }: UseBookNarrationOptions) {
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const abortRef = useRef<AbortController | null>(null);

  const defaultNarratorId = useSettingsStore((s) => s.defaultNarratorId);
  const defaultSpeed = useSettingsStore((s) => s.narrationSpeed);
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
  const [playbackSpeed, setPlaybackSpeedState] = useState<number>(
    () => savedPosition?.playbackSpeed || defaultSpeed || 1.0
  );
  const [volume, setVolumeState] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(initialSavedOffset);
  const [duration, setDuration] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const currentNarrator: NarratorProfile = getNarratorProfileById(narratorId);
  const activeSegment = segments[currentSegmentIndex] ?? null;
  const lastRemoteSyncAtRef = useRef<number>(0);
  const prefetchingRef = useRef<Set<string>>(new Set());

  const prefetchSegmentAt = useCallback(
    (index: number, targetNarrator: NarratorProfile) => {
      const seg = segments[index];
      if (!seg || !UUID_REGEX.test(bookId) || !UUID_REGEX.test(seg.id)) return;
      const cacheKey = `${seg.id}:${targetNarrator.dbId}`;
      if (audioCacheRef.current.has(cacheKey) || prefetchingRef.current.has(cacheKey)) {
        return;
      }
      prefetchingRef.current.add(cacheKey);
      void services.library
        .generateSegmentNarration(bookId, {
          textSegmentId: seg.id,
          narratorId: targetNarrator.dbId,
          speed: playbackSpeed,
        })
        .then((res) => {
          if (res.audioUrl) {
            audioCacheRef.current.set(cacheKey, res.audioUrl);
          }
        })
        .catch(() => undefined)
        .finally(() => {
          prefetchingRef.current.delete(cacheKey);
        });
    },
    [bookId, segments, playbackSpeed]
  );

  const persistPosition = useCallback(
    (segIdx: number, offsetSec: number, nId: string, speed: number, forceRemote = false) => {
      if (!bookId || segments.length === 0) return;
      const seg = segments[segIdx];
      const safeOffset = Number.isFinite(offsetSec) ? Math.max(0, offsetSec) : 0;
      const pct = Math.min(100, Math.max(0, Math.round(((segIdx + 1) / segments.length) * 100)));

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
    [bookId, segments, saveReadingPosition]
  );

  // Sync audio element playbackRate & volume whenever changed
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = Number.isFinite(playbackSpeed) ? playbackSpeed : 1.0;
    }
  }, [playbackSpeed, audioRef]);

  useEffect(() => {
    if (audioRef.current) {
      const safeVolume = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0.85;
      audioRef.current.volume = isMuted ? 0 : safeVolume;
    }
  }, [volume, isMuted, audioRef]);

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

      const cacheKey = `${segment.id}:${targetNarrator.dbId}`;
      let audioUrl = audioCacheRef.current.get(cacheKey);

      if (!audioUrl) {
        setIsGenerating(true);
        try {
          if (UUID_REGEX.test(segment.id) && UUID_REGEX.test(bookId)) {
            const generated = await services.library.generateSegmentNarration(
              bookId,
              {
                textSegmentId: segment.id,
                narratorId: targetNarrator.dbId,
                speed: playbackSpeed,
              },
              controller.signal
            );
            audioUrl = generated.audioUrl ?? undefined;
          } else {
            const preview = await services.narrators.generatePreview(targetNarrator.dbId, {
              text: segment.text.slice(0, 595),
              languageCode: targetNarrator.languageCode,
            });
            audioUrl = preview.audioUrl;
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
          toast.error(msg);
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

    const cacheKey = `${activeSegment.id}:${currentNarrator.dbId}`;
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

  const goToSegment = useCallback(
    (index: number, shouldPlay = isPlaying) => {
      if (index < 0 || index >= segments.length) return;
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
    ]
  );

  const nextSegment = useCallback(() => {
    if (currentSegmentIndex + 1 < segments.length) {
      goToSegment(currentSegmentIndex + 1, isPlaying);
    }
  }, [currentSegmentIndex, segments.length, goToSegment, isPlaying]);

  const previousSegment = useCallback(() => {
    if (currentSegmentIndex > 0) {
      goToSegment(currentSegmentIndex - 1, isPlaying);
    }
  }, [currentSegmentIndex, goToSegment, isPlaying]);

  const changeNarrator = useCallback(
    (nextNarratorId: string) => {
      const nextNarrator = getNarratorProfileById(nextNarratorId);
      setNarratorId(nextNarrator.id);
      setErrorMessage(null);
      pendingRestoreOffsetRef.current = null;
      persistPosition(currentSegmentIndex, 0, nextNarrator.id, playbackSpeed, true);
      toast.message(`Switching narrator to ${nextNarrator.name}...`);
      void playSegmentAt(currentSegmentIndex, nextNarrator, true, 0);
    },
    [currentSegmentIndex, playbackSpeed, persistPosition, playSegmentAt]
  );

  const setPlaybackSpeed = useCallback(
    (speed: number) => {
      if (!Number.isFinite(speed)) return;
      setPlaybackSpeedState(speed);
      if (audioRef.current) {
        audioRef.current.playbackRate = speed;
      }
      persistPosition(currentSegmentIndex, currentTime, currentNarrator.id, speed, true);
    },
    [currentSegmentIndex, currentTime, currentNarrator.id, persistPosition, audioRef]
  );

  const seekTo = useCallback(
    (seconds: number) => {
      if (audioRef.current && Number.isFinite(seconds)) {
        const clamped = Math.max(0, seconds);
        audioRef.current.currentTime = clamped;
        setCurrentTime(clamped);
        persistPosition(currentSegmentIndex, clamped, currentNarrator.id, playbackSpeed, false);
      }
    },
    [audioRef, currentSegmentIndex, currentNarrator.id, playbackSpeed, persistPosition]
  );

  const setVolume = useCallback((nextVolume: number) => {
    if (!Number.isFinite(nextVolume)) return;
    const clamped = Math.min(1, Math.max(0, nextVolume));
    setVolumeState(clamped);
    setIsMuted(clamped === 0);
  }, []);

  const handleSegmentEnded = useCallback(() => {
    setIsPlaying(false);
    pendingRestoreOffsetRef.current = null;
    if (currentSegmentIndex + 1 < segments.length) {
      void playSegmentAt(currentSegmentIndex + 1, currentNarrator, true, 0);
    } else {
      persistPosition(currentSegmentIndex, 0, currentNarrator.id, playbackSpeed, true);
      toast.success("Reached the end of this document.");
    }
  }, [
    currentSegmentIndex,
    segments.length,
    playSegmentAt,
    currentNarrator,
    persistPosition,
    playbackSpeed,
  ]);

  const retryCurrentSegment = useCallback(() => {
    const cacheKey = activeSegment ? `${activeSegment.id}:${currentNarrator.dbId}` : null;
    if (cacheKey) {
      audioCacheRef.current.delete(cacheKey);
    }
    void playSegmentAt(currentSegmentIndex, currentNarrator, true, currentTime);
  }, [activeSegment, currentNarrator, currentSegmentIndex, currentTime, playSegmentAt]);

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
    errorMessage,
    narrators: NARRATORS_MOCK,
    setVolume,
    toggleMute: () => setIsMuted((m) => !m),
    togglePlay,
    goToSegment,
    nextSegment,
    previousSegment,
    changeNarrator,
    setPlaybackSpeed,
    seekTo,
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
