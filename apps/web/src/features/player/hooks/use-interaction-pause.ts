"use client";

import { useCallback, useEffect, useRef } from "react";
import { markInteractionCompleted } from "../lib/narration-latency";
import type { PlaybackSnapshot } from "./use-book-narration";

interface UseInteractionPauseOptions {
  isPlaying: boolean;
  pauseAtCurrentPosition: () => PlaybackSnapshot | null;
  resumeFromSnapshot: (snapshot: PlaybackSnapshot) => Promise<void>;
}

/**
 * Shared interaction-pause manager for BookPlayerView.
 * Ensures narration pauses for nested interactions (Caps Lock voice control,
 * Story Companion, Appearance Studio, Ask Your Narrator) and resumes ONLY if
 * narration was actively playing before the first interaction began.
 */
export function useInteractionPauseManager({
  isPlaying,
  pauseAtCurrentPosition,
  resumeFromSnapshot,
}: UseInteractionPauseOptions) {
  const activeKeysRef = useRef<Set<string>>(new Set());
  const snapshotRef = useRef<PlaybackSnapshot | null>(null);
  const isPlayingRef = useRef(isPlaying);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  const beginInteraction = useCallback(
    (key: string) => {
      const active = activeKeysRef.current;
      if (active.has(key)) return;
      if (active.size === 0) {
        snapshotRef.current = isPlayingRef.current ? pauseAtCurrentPosition() : null;
      }
      active.add(key);
    },
    [pauseAtCurrentPosition]
  );

  const updateSnapshotTarget = useCallback(
    (segmentIndex: number, offsetSeconds = 0) => {
      if (snapshotRef.current) {
        snapshotRef.current = {
          ...snapshotRef.current,
          segmentIndex,
          offsetSeconds,
        };
      }
    },
    []
  );

  const endInteraction = useCallback(
    (key: string, options?: { keepPaused?: boolean }) => {
      const active = activeKeysRef.current;
      if (!active.has(key)) {
        if (options?.keepPaused) {
          snapshotRef.current = null;
        }
        return;
      }
      active.delete(key);

      if (options?.keepPaused) {
        snapshotRef.current = null;
        return;
      }

      if (active.size === 0 && snapshotRef.current) {
        const snap = snapshotRef.current;
        snapshotRef.current = null;
        markInteractionCompleted(key);
        void resumeFromSnapshot(snap);
      }
    },
    [resumeFromSnapshot]
  );

  const cancelAutoResume = useCallback(() => {
    snapshotRef.current = null;
  }, []);

  return {
    beginInteraction,
    endInteraction,
    cancelAutoResume,
    updateSnapshotTarget,
  };
}
