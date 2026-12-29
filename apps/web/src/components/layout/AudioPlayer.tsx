"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { BookCoverImage } from "@/components/shared/BookCoverImage";
import { ROUTES } from "@/constants";
import { getNarratorProfileById } from "@/features/narrators";
import { isDevPreviewSession } from "@/lib/dev-preview-session";
import {
  buildSharedNarrationKey,
  fetchOrReuseSegmentNarration,
  sharedAudioUrlCache,
} from "@/lib/narration-prewarm";
import { services } from "@/services";
import {
  getReadableSegmentsForBook,
  useAuthStore,
  useLibraryStore,
  usePlayerStore,
  useSettingsStore,
  useStreakStore,
} from "@/stores";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatRemainingTime(seconds: number): string {
  const totalMins = Math.round(seconds / 60);
  if (totalMins <= 0) return "<1m";
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return `${mins}m`;
}
let sharedAudioElement: HTMLAudioElement | null = null;
let sharedAudioBookId: string | null = null;

function getSharedAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") {
    return null;
  }
  if (!sharedAudioElement) {
    sharedAudioElement = new Audio();
    sharedAudioElement.preload = "auto";
  }
  return sharedAudioElement;
}

export function AudioPlayer() {
  const router = useRouter();
  const abortRef = useRef<AbortController | null>(null);
  const prewarmedBookKeyRef = useRef<string | null>(null);
  const lastHandledPlayNonceRef = useRef<number>(0);
  const pendingRestoreOffsetRef = useRef<number | null>(null);
  const lastTrackedAudioTimeRef = useRef<number>(-1);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const books = useLibraryStore((s) => s.books);
  const parsedBooks = useLibraryStore((s) => s.parsedBooks);
  const readingPositions = useLibraryStore((s) => s.readingPositions);
  const defaultNarratorId = useSettingsStore((s) => s.defaultNarratorId);

  const {
    activeBookId,
    activeChapterId,
    isPlaying,
    isGenerating,
    playRequestNonce,
    playbackSpeed,
    volume,
    isMuted,
    setActiveBook,
    setIsPlaying,
    setIsGenerating: setStoreIsGenerating,
  } = usePlayerStore();

  const setIsGenerating = useCallback(
    (next: boolean) => {
      setStoreIsGenerating(next);
    },
    [setStoreIsGenerating]
  );
  const [segmentCurrentTime, setSegmentCurrentTime] = useState(0);
  const [segmentDuration, setSegmentDuration] = useState(0);

  const currentBook = books.find((b) => b.id === activeBookId) ?? books[0];
  const savedPos = currentBook ? readingPositions[currentBook.id] : undefined;
  const locationLabel = savedPos?.pageNumber
    ? `Page ${savedPos.pageNumber}`
    : activeChapterId || currentBook?.chapterLabel || "Chapter 1";
  const currentNarrator = getNarratorProfileById(defaultNarratorId);

  // Compute book-wide completion % and remaining listening time across speakable segments
  const bookMetrics = useMemo(() => {
    if (!currentBook) {
      return {
        totalSeconds: 0,
        elapsedSeconds: 0,
        remainingSeconds: 0,
        progressPct: 0,
        hasReliableDuration: false,
      };
    }
    const readableSegments = getReadableSegmentsForBook(
      currentBook.id,
      parsedBooks,
      books
    );
    const totalFromBook =
      Number.isFinite(currentBook.durationSeconds) && currentBook.durationSeconds > 0
        ? currentBook.durationSeconds
        : 0;
    const totalFromSegments = readableSegments.length > 0 ? readableSegments.length * 18 : 0;
    const rawTotal = totalFromBook || totalFromSegments;
    const hasReliableDuration = rawTotal > 0;
    const totalSeconds = Math.max(rawTotal, segmentDuration, 1);

    let basePct =
      typeof savedPos?.progressPercentage === "number" &&
      Number.isFinite(savedPos.progressPercentage)
        ? savedPos.progressPercentage
        : Number.isFinite(currentBook.progressPercentage)
          ? currentBook.progressPercentage
          : 0;

    if (readableSegments.length > 0 && savedPos) {
      const idxInReadable = readableSegments.findIndex(
        (s) => s.index >= savedPos.segmentIndex
      );
      if (idxInReadable >= 0) {
        basePct = (idxInReadable / readableSegments.length) * 100;
      }
    }

    const clampedBasePct = Math.min(100, Math.max(0, basePct));
    const baseElapsed = (clampedBasePct / 100) * totalSeconds;

    // Add live delta from the current playing segment without exceeding totalSeconds
    const liveDelta =
      segmentCurrentTime > 0 && Number.isFinite(segmentCurrentTime)
        ? Math.max(0, segmentCurrentTime - (savedPos?.audioOffsetSeconds ?? 0))
        : 0;

    const elapsedSeconds = Math.min(totalSeconds, Math.max(0, baseElapsed + liveDelta));
    const progressPct = hasReliableDuration
      ? Math.min(100, Math.max(0, Math.round((elapsedSeconds / totalSeconds) * 100)))
      : Math.min(100, Math.max(0, Math.round(clampedBasePct)));
    const safeSpeed =
      Number.isFinite(playbackSpeed) && playbackSpeed > 0 ? playbackSpeed : 1;
    const remainingSeconds = hasReliableDuration
      ? Math.max(0, Math.round((totalSeconds - elapsedSeconds) / safeSpeed))
      : 0;

    return {
      totalSeconds,
      elapsedSeconds,
      remainingSeconds,
      progressPct,
      hasReliableDuration,
    };
  }, [
    currentBook,
    parsedBooks,
    books,
    savedPos,
    segmentCurrentTime,
    segmentDuration,
    playbackSpeed,
  ]);

  // Attach listeners to the single persistent Audio element across route transitions
  useEffect(() => {
    const audio = getSharedAudio();
    if (!audio) return;

    const onPlaying = () => {
      setIsGenerating(false);
      setIsPlaying(true);
    };
    const onPause = () => setIsPlaying(false);
    const onEnded = () => setIsPlaying(false);
    const onError = () => {
      setIsGenerating(false);
      setIsPlaying(false);
      toast.error("Audio playback failed.");
    };
    const onTimeUpdate = () => {
      setSegmentCurrentTime(audio.currentTime);
    };
    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setSegmentDuration(audio.duration);
        const restoreOffset = pendingRestoreOffsetRef.current;
        if (restoreOffset !== null && restoreOffset > 0 && audio.duration > 1) {
          const safeOffset = Math.min(restoreOffset, Math.max(0, audio.duration - 0.5));
          audio.currentTime = safeOffset;
          setSegmentCurrentTime(safeOffset);
          pendingRestoreOffsetRef.current = null;
        }
      }
    };
    const onDurationChange = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setSegmentDuration(audio.duration);
      }
    };

    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("durationchange", onDurationChange);

    // Sync UI state from persistent element on mount after route navigation
    setSegmentCurrentTime(Number.isFinite(audio.currentTime) ? audio.currentTime : 0);
    setSegmentDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    if (!audio.paused) {
      setIsPlaying(true);
    }

    return () => {
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("durationchange", onDurationChange);
    };
  }, [setIsPlaying]);

  // Sync audio playbackRate and volume onto persistent element
  useEffect(() => {
    const audio = getSharedAudio();
    if (audio) {
      audio.playbackRate = Number.isFinite(playbackSpeed) ? playbackSpeed : 1.0;
    }
  }, [playbackSpeed]);

  useEffect(() => {
    const audio = getSharedAudio();
    if (audio) {
      const safeVol = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1;
      audio.volume = isMuted ? 0 : safeVol;
    }
  }, [volume, isMuted]);

  const resolveTargetSegmentForBook = useCallback(
    async (bookId: string, signal?: AbortSignal) => {
      let segments = getReadableSegmentsForBook(bookId, parsedBooks, books);
      if (segments.length === 0) {
        try {
          const remoteSegs = await services.library.getBookSegments(bookId);
          if (signal?.aborted) {
            return { targetSeg: undefined, bookSavedPos: readingPositions[bookId] };
          }
          segments = remoteSegs.map((seg, idx) => ({
            id: seg.id,
            index: seg.segmentIndex ?? idx,
            sectionIndex: 1,
            sectionTitle: currentBook?.chapterLabel || "Chapter 1",
            pageNumber: seg.pageNumber ?? 1,
            type: "paragraph" as const,
            text: seg.text,
          }));
        } catch {
          // Handled cleanly below
        }
      }

      const bookSavedPos = readingPositions[bookId];
      let targetSeg = segments[0];
      if (bookSavedPos && segments.length > 0) {
        const byId = bookSavedPos.textSegmentId
          ? segments.find((s) => s.id === bookSavedPos.textSegmentId)
          : undefined;
        if (byId) {
          targetSeg = byId;
        } else if (
          typeof bookSavedPos.segmentIndex === "number" &&
          bookSavedPos.segmentIndex >= 0
        ) {
          const clamped = Math.min(bookSavedPos.segmentIndex, segments.length - 1);
          targetSeg = segments[clamped] ?? segments[0];
        }
      }

      return { targetSeg, bookSavedPos };
    },
    [parsedBooks, books, readingPositions, currentBook?.chapterLabel]
  );

  // Quietly prewarm only the single target segment of the active/continue book on dashboard
  useEffect(() => {
    if (
      !isAuthenticated ||
      isDevPreviewSession() ||
      !currentBook ||
      !UUID_REGEX.test(currentBook.id)
    ) {
      return;
    }

    const prewarmKey = `${currentBook.id}:${currentNarrator.dbId}:${playbackSpeed.toFixed(2)}`;
    if (prewarmedBookKeyRef.current === prewarmKey) return;
    prewarmedBookKeyRef.current = prewarmKey;

    const controller = new AbortController();
    void (async () => {
      const { targetSeg } = await resolveTargetSegmentForBook(currentBook.id, controller.signal);
      if (!targetSeg || controller.signal.aborted) return;
      await fetchOrReuseSegmentNarration({
        bookId: currentBook.id,
        segmentId: targetSeg.id,
        narratorDbId: currentNarrator.dbId,
        speed: playbackSpeed,
        signal: controller.signal,
      }).catch(() => undefined);
    })();

    return () => {
      controller.abort();
    };
  }, [
    isAuthenticated,
    currentBook,
    currentNarrator.dbId,
    playbackSpeed,
    resolveTargetSegmentForBook,
  ]);

  const playBookAtSavedPosition = useCallback(
    async (bookId: string) => {
      const audio = getSharedAudio();
      if (!audio) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsGenerating(true);

      const { targetSeg, bookSavedPos } = await resolveTargetSegmentForBook(
        bookId,
        controller.signal
      );
      if (controller.signal.aborted) return;

      if (!targetSeg) {
        setIsGenerating(false);
        setIsPlaying(false);
        toast.error("Open the Book Player to start listening to this book.");
        return;
      }

      const restoreOffset =
        bookSavedPos?.audioOffsetSeconds && Number.isFinite(bookSavedPos.audioOffsetSeconds)
          ? Math.max(0, bookSavedPos.audioOffsetSeconds)
          : 0;
      pendingRestoreOffsetRef.current = restoreOffset > 0 ? restoreOffset : null;

      const cacheKey = buildSharedNarrationKey(
        bookId,
        targetSeg.id,
        currentNarrator.dbId,
        playbackSpeed
      );
      let audioUrl = sharedAudioUrlCache.get(cacheKey);

      if (!audioUrl) {
        try {
          if (UUID_REGEX.test(bookId) && UUID_REGEX.test(targetSeg.id)) {
            const generated = await fetchOrReuseSegmentNarration({
              bookId,
              segmentId: targetSeg.id,
              narratorDbId: currentNarrator.dbId,
              speed: playbackSpeed,
              signal: controller.signal,
            });
            audioUrl = generated?.audioUrl;
          } else {
            const preview = await services.narrators.generatePreview(currentNarrator.dbId, {
              text: targetSeg.text.slice(0, 595),
              languageCode: currentNarrator.languageCode,
            });
            audioUrl = preview.audioUrl;
          }

          if (!audioUrl) {
            throw new Error("Server narration did not return an audio playback URL.");
          }
          sharedAudioUrlCache.set(cacheKey, audioUrl);
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setIsPlaying(false);
          setIsGenerating(false);
          const msg = err instanceof Error ? err.message : "Failed to generate narration.";
          if (isDevPreviewSession()) {
            toast.info("Audio narration unavailable in Dev Preview", {
              description: "Open the Book Player to read demo chapters, or sign in for live audio.",
            });
          } else {
            toast.error(msg);
          }
          return;
        }
      }

      if (controller.signal.aborted) return;
      sharedAudioBookId = bookId;
      if (audio.src !== audioUrl) {
        audio.src = audioUrl;
      }
      audio.playbackRate = playbackSpeed;
      audio.volume = isMuted ? 0 : volume;
      if (restoreOffset > 0 && Number.isFinite(audio.duration) && audio.duration > 1) {
        audio.currentTime = Math.min(restoreOffset, Math.max(0, audio.duration - 0.5));
      }

      try {
        await audio.play();
        if (!controller.signal.aborted) {
          setIsGenerating(false);
          setIsPlaying(true);
        }
      } catch (err) {
        setIsGenerating(false);
        setIsPlaying(false);
        toast.error(err instanceof Error ? err.message : "Audio playback failed.");
      }
    },
    [
      resolveTargetSegmentForBook,
      currentNarrator,
      playbackSpeed,
      isMuted,
      volume,
      setIsPlaying,
      setIsGenerating,
    ]
  );

  // Trigger playback when requested from dashboard cards (ContinueListening / YourLibrary)
  useEffect(() => {
    if (
      playRequestNonce === 0 ||
      playRequestNonce === lastHandledPlayNonceRef.current ||
      !activeBookId
    ) {
      return;
    }
    lastHandledPlayNonceRef.current = playRequestNonce;
    void playBookAtSavedPosition(activeBookId);
  }, [playRequestNonce, activeBookId, playBookAtSavedPosition]);

  // When active book changes while playing, preserve playback for the same book or switch smoothly
  useEffect(() => {
    if (!currentBook) return;
    const audio = getSharedAudio();
    if (!audio) return;
    if (isPlaying && !isGenerating && audio.paused) {
      if (audio.src && sharedAudioBookId === currentBook.id) {
        void audio.play().catch(() => setIsPlaying(false));
      } else {
        void Promise.resolve().then(() => playBookAtSavedPosition(currentBook.id));
      }
    } else if (!isPlaying && !audio.paused) {
      audio.pause();
    }
  }, [isPlaying, currentBook, isGenerating, playBookAtSavedPosition, setIsPlaying]);

  const handleTogglePlay = () => {
    if (!currentBook || isGenerating) return;
    const audio = getSharedAudio();

    // If audio is actively playing, pause without restarting or navigating away
    if (isPlaying && audio && !audio.paused) {
      audio.pause();
      return;
    }

    // If the same book already has a loaded paused audio element, resume cleanly in place
    if (audio?.src && sharedAudioBookId === currentBook.id) {
      void audio.play().catch(() => {
        router.push(ROUTES.PLAYER(currentBook.id));
      });
      return;
    }

    // Otherwise navigate to the full Book Player so the saved position & context restore cleanly
    router.push(ROUTES.PLAYER(currentBook.id));
  };

  const handleSwitchBook = (direction: -1 | 1) => {
    if (books.length === 0) return;
    const currentIndex = books.findIndex((b) => b.id === currentBook?.id);
    const nextIndex = (Math.max(0, currentIndex) + direction + books.length) % books.length;
    const target = books[nextIndex];
    const audio = getSharedAudio();
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    sharedAudioBookId = target.id;
    setSegmentCurrentTime(0);
    setSegmentDuration(0);
    setActiveBook(target.id, target.chapterLabel);
    if (isPlaying) {
      void playBookAtSavedPosition(target.id);
    }
  };

  useEffect(() => {
    const audio = getSharedAudio();
    if (!audio || !isAuthenticated || !currentBook || !isPlaying) {
      if (!isPlaying) {
        void useStreakStore.getState().flushPendingActivity();
      }
      return;
    }

    const timer = window.setInterval(() => {
      const advancing =
        !audio.paused &&
        !audio.ended &&
        Number.isFinite(audio.currentTime) &&
        Math.abs(audio.currentTime - lastTrackedAudioTimeRef.current) > 0.05;
      if (Number.isFinite(audio.currentTime)) {
        lastTrackedAudioTimeRef.current = audio.currentTime;
      }
      if (advancing) {
        useStreakStore.getState().recordActiveSecond("listening", currentBook.id);
      }
    }, 1000);

    return () => {
      window.clearInterval(timer);
      void useStreakStore.getState().flushPendingActivity();
    };
  }, [isAuthenticated, isPlaying, currentBook]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (!currentBook) return null;

  const isCompleted = bookMetrics.progressPct >= 100 && !isPlaying;

  return (
    <footer
      aria-label="Audio player"
      className="sticky bottom-0 z-30 border-t border-border/70 bg-card/88 px-3 py-2.5 backdrop-blur-md shadow-[0_-10px_30px_rgba(24,13,34,0.08)] sm:px-8 lg:px-10"
    >
      <div className="mx-auto grid max-w-[var(--reamora-layout-max-width)] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,1fr)_minmax(240px,360px)_minmax(0,1fr)] sm:gap-4">
        {/* LEFT: Book info links directly to Book Player */}
        <Link
          href={ROUTES.PLAYER(currentBook.id)}
          className="flex min-w-0 items-center gap-2.5 justify-self-start hover:opacity-85 sm:gap-3"
        >
          <div className="h-11 w-8 shrink-0 overflow-hidden rounded-md border border-border/60 bg-muted">
            <BookCoverImage
              src={currentBook.coverUrl}
              title={currentBook.title}
              author={currentBook.author}
              alt={`${currentBook.title} cover`}
              compact
            />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-muted-foreground">
              {isCompleted ? "Completed" : "Currently listening"}
            </p>
            <p className="truncate text-[13px] font-medium text-foreground">
              {currentBook.title} · {locationLabel}
            </p>
          </div>
        </Link>

        {/* CENTER: Non-Interactive Book Reading Progress stacked above Transport */}
        <div className="col-span-2 order-3 flex w-full flex-col items-center gap-1.5 sm:col-span-1 sm:order-2">
          <div
            role="progressbar"
            aria-label="Book reading progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={bookMetrics.progressPct}
            className="pointer-events-none h-1.5 w-full overflow-hidden rounded-full bg-muted/80"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-300"
              style={{ width: `${bookMetrics.progressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => handleSwitchBook(-1)}
              aria-label="Previous book or chapter"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-foreground/80 transition-colors hover:bg-muted hover:text-foreground"
            >
              <SkipBack className="h-4 w-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={isGenerating}
              aria-label={isPlaying ? "Pause narration" : "Play narration"}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-colors hover:bg-[var(--reamora-accent-hover)] disabled:opacity-70"
            >
              {isGenerating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="ml-0.5 h-4 w-4 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSwitchBook(1)}
              aria-label="Next book or chapter"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-foreground/80 transition-colors hover:bg-muted hover:text-foreground"
            >
              <SkipForward className="h-4 w-4 fill-current" />
            </button>
          </div>
        </div>

        {/* RIGHT: Remaining Listening Time */}
        <div className="order-2 justify-self-end text-right sm:order-3">
          <p className="truncate text-[11.5px] tabular-nums text-muted-foreground">
            {isGenerating
              ? "Loading narration..."
              : bookMetrics.progressPct >= 100
                ? "100% completed"
                : bookMetrics.hasReliableDuration
                  ? `~${formatRemainingTime(bookMetrics.remainingSeconds)} remaining`
                  : `${bookMetrics.progressPct}% completed`}
          </p>
        </div>
      </div>
    </footer>
  );
}
