"use client";

import Link from "next/link";
import {
  CloudUpload,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Slider } from "@/components/ui/slider";
import { PLAYBACK_SPEED_OPTIONS, ROUTES } from "@/constants";
import { getNarratorProfileById } from "@/features/narrators";
import { isDevPreviewSession } from "@/lib/dev-preview-session";
import { formatDuration } from "@/lib/formatters";
import { services } from "@/services";
import {
  getReadableSegmentsForBook,
  useLibraryStore,
  usePlayerStore,
  useSettingsStore,
} from "@/stores";

interface AudioPlayerProps {
  onOpenUpload: () => void;
}

export function AudioPlayer({ onOpenUpload }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cacheRef = useRef<Map<string, string>>(new Map());
  const abortRef = useRef<AbortController | null>(null);

  const books = useLibraryStore((s) => s.books);
  const parsedBooks = useLibraryStore((s) => s.parsedBooks);
  const defaultNarratorId = useSettingsStore((s) => s.defaultNarratorId);

  const {
    activeBookId,
    activeChapterId,
    isPlaying,
    playbackSpeed,
    volume,
    isMuted,
    setActiveBook,
    setIsPlaying,
    setPlaybackSpeed,
    setVolume,
    toggleMute,
  } = usePlayerStore();

  const [isGenerating, setIsGenerating] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const currentBook = books.find((b) => b.id === activeBookId) ?? books[0];
  const chapterLabel = activeChapterId || currentBook?.chapterLabel || "Chapter 1";
  const currentNarrator = getNarratorProfileById(defaultNarratorId);

  // Sync audio playbackRate and volume
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = Number.isFinite(playbackSpeed) ? playbackSpeed : 1.0;
    }
  }, [playbackSpeed]);

  useEffect(() => {
    if (audioRef.current) {
      const safeVol = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1;
      audioRef.current.volume = isMuted ? 0 : safeVol;
    }
  }, [volume, isMuted]);

  const playBookFirstSegment = useCallback(
    async (bookId: string) => {
      let segments = getReadableSegmentsForBook(bookId, parsedBooks, books);
      if (segments.length === 0) {
        try {
          const remoteSegs = await services.library.getBookSegments(bookId);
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

      const firstSeg = segments[0];
      if (!firstSeg) {
        toast.error("Open the Book Player or upload a PDF, EPUB, or TXT book to start listening.");
        setIsPlaying(false);
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const cacheKey = `${bookId}:${firstSeg.id}:${currentNarrator.dbId}`;
      let audioUrl = cacheRef.current.get(cacheKey);

      if (!audioUrl) {
        setIsGenerating(true);
        try {
          const isUuid = (val: string) =>
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

          if (isUuid(bookId) && isUuid(firstSeg.id)) {
            const generated = await services.library.generateSegmentNarration(
              bookId,
              {
                textSegmentId: firstSeg.id,
                narratorId: currentNarrator.dbId,
                speed: playbackSpeed,
              },
              controller.signal
            );
            audioUrl = generated.audioUrl ?? undefined;
          } else {
            const preview = await services.narrators.generatePreview(currentNarrator.dbId, {
              text: firstSeg.text.slice(0, 595),
              languageCode: currentNarrator.languageCode,
            });
            audioUrl = preview.audioUrl;
          }

          if (!audioUrl) {
            throw new Error("Server narration did not return an audio playback URL.");
          }
          cacheRef.current.set(cacheKey, audioUrl);
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setIsPlaying(false);
          setIsGenerating(false);
          const msg = err instanceof Error ? err.message : "Failed to generate narration.";
          if (isDevPreviewSession()) {
            toast.info("Audio narration unavailable in Dev Preview", {
              description: "Open the Book Player to read demo chapters, or sign in for live Sarvam audio.",
            });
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
      audio.currentTime = 0;

      try {
        await audio.play();
      } catch (err) {
        setIsPlaying(false);
        toast.error(err instanceof Error ? err.message : "Audio playback failed.");
      }
    },
    [parsedBooks, books, currentBook?.chapterLabel, currentNarrator, playbackSpeed, isMuted, volume, setIsPlaying]
  );

  // Trigger real Sarvam playback when store's isPlaying is set externally (e.g. clicking Play on a book card)
  useEffect(() => {
    if (!currentBook) return;
    if (isPlaying && !isGenerating && audioRef.current?.paused) {
      if (audioRef.current.src) {
        void audioRef.current.play().catch(() => setIsPlaying(false));
      } else {
        void playBookFirstSegment(currentBook.id);
      }
    } else if (!isPlaying && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
  }, [isPlaying, currentBook, isGenerating, playBookFirstSegment, setIsPlaying]);

  const handleTogglePlay = () => {
    if (!currentBook || isGenerating) return;
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      return;
    }
    if (audioRef.current?.src) {
      void audioRef.current.play().catch(() => {
        void playBookFirstSegment(currentBook.id);
      });
    } else {
      void playBookFirstSegment(currentBook.id);
    }
  };

  const handleCycleSpeed = () => {
    const idx = PLAYBACK_SPEED_OPTIONS.indexOf(
      playbackSpeed as (typeof PLAYBACK_SPEED_OPTIONS)[number]
    );
    const next = PLAYBACK_SPEED_OPTIONS[(idx + 1) % PLAYBACK_SPEED_OPTIONS.length];
    setPlaybackSpeed(next);
  };

  const handleSwitchBook = (direction: -1 | 1) => {
    if (books.length === 0) return;
    const currentIndex = books.findIndex((b) => b.id === currentBook?.id);
    const nextIndex = (Math.max(0, currentIndex) + direction + books.length) % books.length;
    const target = books[nextIndex];
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute("src");
      audioRef.current.load();
    }
    setCurrentTime(0);
    setDuration(0);
    setActiveBook(target.id, target.chapterLabel);
    if (isPlaying) {
      void playBookFirstSegment(target.id);
    }
  };

  useEffect(() => {
    const cache = cacheRef.current;
    return () => {
      abortRef.current?.abort();
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
    };
  }, []);

  if (!currentBook) return null;

  const safeDuration = duration > 0 ? duration : 1;

  return (
    <footer
      aria-label="Audio player"
      className="sticky bottom-0 z-30 border-t border-border/70 bg-card/88 px-4 py-2.5 backdrop-blur-md shadow-[0_-10px_30px_rgba(24,13,34,0.08)] sm:px-8 lg:px-10"
    >
      <audio
        ref={audioRef}
        onPlaying={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onError={() => {
          setIsPlaying(false);
          toast.error("Audio playback failed.");
        }}
        onTimeUpdate={() => {
          if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
        }}
        onLoadedMetadata={() => {
          if (
            audioRef.current &&
            Number.isFinite(audioRef.current.duration) &&
            audioRef.current.duration > 0
          ) {
            setDuration(audioRef.current.duration);
          }
        }}
        onDurationChange={() => {
          if (
            audioRef.current &&
            Number.isFinite(audioRef.current.duration) &&
            audioRef.current.duration > 0
          ) {
            setDuration(audioRef.current.duration);
          }
        }}
        className="hidden"
      />

      <div className="mx-auto flex max-w-[var(--reamora-layout-max-width)] flex-wrap items-center justify-between gap-3 sm:flex-nowrap sm:gap-5">
        {/* Book info links directly to Book Player */}
        <Link
          href={ROUTES.PLAYER(currentBook.id)}
          className="flex min-w-0 items-center gap-3 hover:opacity-85 sm:w-[230px] sm:shrink-0"
        >
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-md border border-border/60 bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentBook.coverUrl}
              alt={`${currentBook.title} cover`}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-muted-foreground">Currently listening</p>
            <p className="truncate text-[13px] font-medium text-foreground">
              {currentBook.title} · {chapterLabel}
            </p>
          </div>
        </Link>

        {/* Transport & Progress */}
        <div className="order-3 flex w-full flex-1 items-center gap-3 sm:order-2 sm:w-auto sm:max-w-[460px]">
          <div className="flex items-center gap-1.5">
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
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors hover:bg-[var(--reamora-accent-hover)] disabled:opacity-70"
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

          <div className="flex flex-1 items-center gap-2.5">
            <Slider
              aria-label="Playback position"
              value={[Math.min(Number.isFinite(currentTime) ? currentTime : 0, safeDuration)]}
              min={0}
              max={safeDuration}
              step={0.5}
              disabled={duration <= 0}
              onValueChange={(val) => {
                const next = Array.isArray(val) ? val[0] : val;
                if (audioRef.current && typeof next === "number" && Number.isFinite(next)) {
                  audioRef.current.currentTime = next;
                  setCurrentTime(next);
                }
              }}
              className="flex-1"
            />
            <span className="shrink-0 text-[11.5px] tabular-nums text-muted-foreground">
              {isGenerating
                ? "Loading..."
                : duration > 0
                  ? `${formatDuration(currentTime)} / ${formatDuration(duration)}`
                  : "--:-- / --:--"}
            </span>
          </div>
        </div>

        {/* Speed, Volume & Upload CTA */}
        <div className="order-2 flex items-center gap-2.5 sm:order-3 sm:shrink-0">
          <button
            type="button"
            onClick={handleCycleSpeed}
            aria-label="Change narration speed"
            className="rounded-full border border-border bg-background px-2.5 py-1 text-[11.5px] font-medium tabular-nums text-foreground transition-colors hover:bg-muted"
          >
            {playbackSpeed.toFixed(playbackSpeed % 1 === 0 ? 1 : 2)}x
          </button>

          <div className="hidden items-center gap-1.5 md:flex">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? "Unmute audio" : "Mute audio"}
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-foreground/80 hover:bg-muted"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <Slider
              aria-label="Volume"
              value={[isMuted || !Number.isFinite(volume) ? 0 : Math.round(volume * 100)]}
              min={0}
              max={100}
              step={5}
              onValueChange={(val) => {
                const next = Array.isArray(val) ? val[0] : val;
                if (typeof next === "number" && Number.isFinite(next)) {
                  setVolume(next / 100);
                }
              }}
              className="w-16"
            />
          </div>

          <button
            type="button"
            onClick={onOpenUpload}
            className="hidden items-center gap-2 rounded-full bg-primary px-4 py-2 text-[12.5px] font-medium text-primary-foreground transition-colors hover:bg-[var(--reamora-accent-hover)] sm:inline-flex"
          >
            <CloudUpload className="h-3.5 w-3.5" strokeWidth={1.8} />
            <span>Upload a Book</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
