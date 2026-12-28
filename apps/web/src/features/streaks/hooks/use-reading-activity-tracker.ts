"use client";

import { useCallback, useEffect, useRef } from "react";
import { useAuthStore, useStreakStore } from "@/stores";

const READER_INACTIVITY_TIMEOUT_MS = 45_000;

/**
 * Tracks real qualifying active reading & listening seconds inside BookPlayerView:
 * - Listening counts only when `audioRef.current` is actively playing and advancing (`!paused && !ended`).
 * - Visual reading counts only when the document tab is visible, user interacted within 45s
 *   (pointer, scroll, keyboard, page turn, segment click), and audio is NOT already counting that second.
 * - Flushes automatically on pause, tab hide, or unmount.
 */
export function useReadingActivityTracker(params: {
  bookId: string;
  isPlaying: boolean;
  audioRef: React.RefObject<HTMLAudioElement | null>;
}) {
  const { bookId, isPlaying, audioRef } = params;
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const recordActiveSecond = useStreakStore((s) => s.recordActiveSecond);
  const flushPendingActivity = useStreakStore((s) => s.flushPendingActivity);

  const lastInteractionAtRef = useRef<number>(0);
  const lastAudioTimeRef = useRef<number>(-1);
  const isPlayingRef = useRef(isPlaying);

  useEffect(() => {
    lastInteractionAtRef.current = Date.now();
  }, [bookId]);

  useEffect(() => {
    const wasPlaying = isPlayingRef.current;
    isPlayingRef.current = isPlaying;
    if (wasPlaying && !isPlaying) {
      void flushPendingActivity();
    }
  }, [isPlaying, flushPendingActivity]);

  const notifyReaderInteraction = useCallback(() => {
    lastInteractionAtRef.current = Date.now();
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !bookId) return;

    const markActive = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      lastInteractionAtRef.current = Date.now();
    };

    const handleVisibility = () => {
      if (document.visibilityState !== "visible") {
        void flushPendingActivity();
      } else {
        lastInteractionAtRef.current = Date.now();
      }
    };

    const events = ["pointerdown", "keydown", "wheel", "scroll", "touchstart"] as const;
    for (const evt of events) {
      window.addEventListener(evt, markActive, { passive: true });
    }
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", handleVisibility);

    const interval = window.setInterval(() => {
      const audio = audioRef.current;
      const audioActivelyAdvancing = Boolean(
        audio &&
          !audio.paused &&
          !audio.ended &&
          Number.isFinite(audio.currentTime) &&
          Math.abs(audio.currentTime - lastAudioTimeRef.current) > 0.05
      );

      if (audio && Number.isFinite(audio.currentTime)) {
        lastAudioTimeRef.current = audio.currentTime;
      }

      if (audioActivelyAdvancing) {
        recordActiveSecond("listening", bookId);
        return;
      }

      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }

      const idleMs = Date.now() - lastInteractionAtRef.current;
      if (idleMs <= READER_INACTIVITY_TIMEOUT_MS) {
        recordActiveSecond("reading", bookId);
      }
    }, 1000);

    return () => {
      window.clearInterval(interval);
      for (const evt of events) {
        window.removeEventListener(evt, markActive);
      }
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", handleVisibility);
      void flushPendingActivity();
    };
  }, [isAuthenticated, bookId, audioRef, recordActiveSecond, flushPendingActivity]);

  return { notifyReaderInteraction };
}
