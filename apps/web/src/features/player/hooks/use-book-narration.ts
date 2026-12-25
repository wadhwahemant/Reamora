"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { toast } from "sonner";
import { NARRATORS_MOCK, type NarratorProfile } from "@/features/narrators";
import { base64ToAudioObjectUrl } from "@/lib/audio";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { useLibraryStore, useSettingsStore } from "@/stores";

interface TtsSuccessResponse {
  audioBase64: string;
  mimeType: string;
}

interface TtsErrorResponse {
  error?: {
    message?: string;
  };
}

interface UseBookNarrationOptions {
  bookId: string;
  segments: BookNarrationSegment[];
  audioRef: RefObject<HTMLAudioElement | null>;
}

export function useBookNarration({ bookId, segments, audioRef }: UseBookNarrationOptions) {
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const abortRef = useRef<AbortController | null>(null);

  const defaultNarratorId = useSettingsStore((s) => s.defaultNarratorId);
  const defaultSpeed = useSettingsStore((s) => s.narrationSpeed);
  const savedPosition = useLibraryStore((s) => s.readingPositions[bookId]);
  const saveReadingPosition = useLibraryStore((s) => s.saveReadingPosition);

  const [currentSegmentIndex, setCurrentSegmentIndex] = useState<number>(() => {
    const idx = savedPosition?.segmentIndex ?? 0;
    return segments.length > 0 ? Math.min(Math.max(0, idx), segments.length - 1) : 0;
  });
  const [narratorId, setNarratorId] = useState<string>(
    () => savedPosition?.narratorId || defaultNarratorId || NARRATORS_MOCK[0].id
  );
  const [playbackSpeed, setPlaybackSpeedState] = useState<number>(
    () => savedPosition?.playbackSpeed || defaultSpeed || 1.0
  );
  const [volume, setVolumeState] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const currentNarrator: NarratorProfile =
    NARRATORS_MOCK.find((n) => n.id === narratorId) ?? NARRATORS_MOCK[0];

  const activeSegment = segments[currentSegmentIndex] ?? null;

  const persistPosition = useCallback(
    (segIdx: number, offsetSec: number, nId: string, speed: number) => {
      if (!bookId || segments.length === 0) return;
      saveReadingPosition({
        bookId,
        segmentIndex: segIdx,
        audioOffsetSeconds: offsetSec,
        narratorId: nId,
        playbackSpeed: speed,
        updatedAt: new Date().toISOString(),
      });
    },
    [bookId, segments.length, saveReadingPosition]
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
    async (index: number, targetNarrator: NarratorProfile, autoPlay = true) => {
      const segment = segments[index];
      if (!segment) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setCurrentSegmentIndex(index);
      setErrorMessage(null);
      setCurrentTime(0);
      setDuration(0);

      persistPosition(index, 0, targetNarrator.id, playbackSpeed);

      const cacheKey = `${segment.id}:${targetNarrator.id}`;
      let objectUrl = audioCacheRef.current.get(cacheKey);

      if (!objectUrl) {
        setIsGenerating(true);
        try {
          const response = await fetch("/api/sarvam/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: segment.text,
              language_code: targetNarrator.languageCode,
              speaker: targetNarrator.sarvamSpeaker,
            }),
            signal: controller.signal,
          });

          if (!response.ok) {
            const err = (await response.json().catch(() => ({}))) as TtsErrorResponse;
            throw new Error(
              err.error?.message || `Sarvam narration failed (${response.status}).`
            );
          }

          const data = (await response.json()) as TtsSuccessResponse;
          if (!data.audioBase64) {
            throw new Error("Sarvam API returned an empty audio payload.");
          }
          objectUrl = base64ToAudioObjectUrl(data.audioBase64, data.mimeType || "audio/mpeg");
          audioCacheRef.current.set(cacheKey, objectUrl);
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
      audio.src = objectUrl;
      audio.load();
      audio.playbackRate = playbackSpeed;
      audio.volume = isMuted ? 0 : volume;
      audio.currentTime = 0;

      if (autoPlay) {
        try {
          await audio.play();
          // isPlaying is confirmed by onPlaying/onPlay event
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
    [segments, playbackSpeed, isMuted, volume, persistPosition, audioRef]
  );

  const togglePlay = useCallback(async () => {
    if (!activeSegment || isGenerating) return;

    const audio = audioRef.current;
    if (isPlaying && audio) {
      audio.pause();
      persistPosition(currentSegmentIndex, audio.currentTime, currentNarrator.id, playbackSpeed);
      return;
    }

    const cacheKey = `${activeSegment.id}:${currentNarrator.id}`;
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

    await playSegmentAt(currentSegmentIndex, currentNarrator, true);
  }, [
    activeSegment,
    isGenerating,
    isPlaying,
    currentSegmentIndex,
    currentNarrator,
    playbackSpeed,
    isMuted,
    volume,
    persistPosition,
    playSegmentAt,
    audioRef,
  ]);

  const goToSegment = useCallback(
    (index: number, shouldPlay = isPlaying) => {
      if (index < 0 || index >= segments.length) return;
      if (shouldPlay) {
        void playSegmentAt(index, currentNarrator, true);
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
        persistPosition(index, 0, currentNarrator.id, playbackSpeed);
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
      const nextNarrator = NARRATORS_MOCK.find((n) => n.id === nextNarratorId);
      if (!nextNarrator) {
        setErrorMessage("Selected narrator is invalid.");
        return;
      }
      setNarratorId(nextNarratorId);
      setErrorMessage(null);
      persistPosition(currentSegmentIndex, 0, nextNarratorId, playbackSpeed);
      toast.message(`Switching narrator to ${nextNarrator.name}...`);

      // Immediately generate & play from current reading position with new narrator
      void playSegmentAt(currentSegmentIndex, nextNarrator, true);
    },
    [currentSegmentIndex, playbackSpeed, persistPosition, playSegmentAt]
  );

  const setPlaybackSpeed = useCallback(
    (speed: number) => {
      setPlaybackSpeedState(speed);
      if (audioRef.current) {
        audioRef.current.playbackRate = speed;
      }
      persistPosition(currentSegmentIndex, currentTime, currentNarrator.id, speed);
    },
    [currentSegmentIndex, currentTime, currentNarrator.id, persistPosition, audioRef]
  );

  const seekTo = useCallback(
    (seconds: number) => {
      if (audioRef.current && Number.isFinite(seconds)) {
        const clamped = Math.max(0, seconds);
        audioRef.current.currentTime = clamped;
        setCurrentTime(clamped);
      }
    },
    [audioRef]
  );

  const setVolume = useCallback((nextVolume: number) => {
    if (!Number.isFinite(nextVolume)) return;
    const clamped = Math.min(1, Math.max(0, nextVolume));
    setVolumeState(clamped);
    setIsMuted(clamped === 0);
  }, []);

  const handleSegmentEnded = useCallback(() => {
    setIsPlaying(false);
    if (currentSegmentIndex + 1 < segments.length) {
      void playSegmentAt(currentSegmentIndex + 1, currentNarrator, true);
    } else {
      persistPosition(currentSegmentIndex, 0, currentNarrator.id, playbackSpeed);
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
    const cacheKey = activeSegment ? `${activeSegment.id}:${currentNarrator.id}` : null;
    if (cacheKey) {
      const oldUrl = audioCacheRef.current.get(cacheKey);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      audioCacheRef.current.delete(cacheKey);
    }
    void playSegmentAt(currentSegmentIndex, currentNarrator, true);
  }, [activeSegment, currentNarrator, currentSegmentIndex, playSegmentAt]);

  // Cleanup object URLs & abort controllers on unmount
  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      abortRef.current?.abort();
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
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
        setCurrentTime(audioRef.current.currentTime);
      }
    },
    handleLoadedMetadata: () => {
      if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
        setDuration(audioRef.current.duration);
      }
    },
    handleAudioError: () => {
      setIsPlaying(false);
      setErrorMessage("Audio playback failed for this segment.");
    },
    handleSegmentEnded,
  };
}
