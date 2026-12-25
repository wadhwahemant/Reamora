"use client";

import {
  CloudUpload,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect } from "react";
import { Slider } from "@/components/ui/slider";
import { PLAYBACK_SPEED_OPTIONS } from "@/constants";
import { formatDuration } from "@/lib/formatters";
import { useLibraryStore, usePlayerStore } from "@/stores";

interface AudioPlayerProps {
  onOpenUpload: () => void;
}

const SEGMENT_DURATION_SECONDS = 252; // 4:12 simulated chapter segment

export function AudioPlayer({ onOpenUpload }: AudioPlayerProps) {
  const { books } = useLibraryStore();
  const {
    activeBookId,
    activeChapterId,
    isPlaying,
    playbackSpeed,
    volume,
    isMuted,
    currentOffsetSeconds,
    setActiveBook,
    togglePlay,
    setPlaybackSpeed,
    setVolume,
    toggleMute,
    setCurrentOffsetSeconds,
  } = usePlayerStore();

  const currentBook =
    books.find((b) => b.id === activeBookId) ?? books[0];
  const chapterLabel = activeChapterId || currentBook?.chapterLabel || "Chapter 1";

  // Simulated playback timer
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      const next = currentOffsetSeconds + playbackSpeed;
      if (next >= SEGMENT_DURATION_SECONDS) {
        setCurrentOffsetSeconds(0);
      } else {
        setCurrentOffsetSeconds(Math.floor(next));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isPlaying, currentOffsetSeconds, playbackSpeed, setCurrentOffsetSeconds]);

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
    setActiveBook(target.id, target.chapterLabel);
  };

  if (!currentBook) return null;

  return (
    <footer
      aria-label="Audio player"
      className="sticky bottom-0 z-30 border-t border-border bg-card/95 px-4 py-2.5 backdrop-blur-sm sm:px-8 lg:px-10"
    >
      <div className="mx-auto flex max-w-[var(--reamora-layout-max-width)] flex-wrap items-center justify-between gap-3 sm:flex-nowrap sm:gap-5">
        {/* Book info */}
        <div className="flex min-w-0 items-center gap-3 sm:w-[230px] sm:shrink-0">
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
        </div>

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
              onClick={togglePlay}
              aria-label={isPlaying ? "Pause narration" : "Play narration"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors hover:bg-[var(--reamora-accent-hover)]"
            >
              {isPlaying ? (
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
              value={[currentOffsetSeconds]}
              min={0}
              max={SEGMENT_DURATION_SECONDS}
              step={1}
              onValueChange={(val) => {
                const next = Array.isArray(val) ? val[0] : val;
                setCurrentOffsetSeconds(next ?? 0);
              }}
              className="flex-1"
            />
            <span className="shrink-0 text-[11.5px] tabular-nums text-muted-foreground">
              {formatDuration(currentOffsetSeconds)} / {formatDuration(SEGMENT_DURATION_SECONDS)}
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
              value={[isMuted ? 0 : Math.round(volume * 100)]}
              min={0}
              max={100}
              step={5}
              onValueChange={(val) => {
                const next = Array.isArray(val) ? val[0] : val;
                setVolume((next ?? 70) / 100);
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
