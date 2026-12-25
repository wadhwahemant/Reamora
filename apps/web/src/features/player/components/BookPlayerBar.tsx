"use client";

import {
  ChevronDown,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { PLAYBACK_SPEED_OPTIONS } from "@/constants";
import { NARRATORS_MOCK } from "@/features/narrators";
import { formatDuration } from "@/lib/formatters";

interface BookPlayerBarProps {
  title: string;
  segmentIndex: number;
  totalSegments: number;
  narratorId: string;
  playbackSpeed: number;
  volume: number;
  isMuted: boolean;
  isPlaying: boolean;
  isGenerating: boolean;
  currentTime: number;
  duration: number;
  onTogglePlay: () => void;
  onPreviousSegment: () => void;
  onNextSegment: () => void;
  onSeek: (seconds: number) => void;
  onSpeedChange: (speed: number) => void;
  onNarratorChange: (narratorId: string) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
}

export function BookPlayerBar({
  title,
  segmentIndex,
  totalSegments,
  narratorId,
  playbackSpeed,
  volume,
  isMuted,
  isPlaying,
  isGenerating,
  currentTime,
  duration,
  onTogglePlay,
  onPreviousSegment,
  onNextSegment,
  onSeek,
  onSpeedChange,
  onNarratorChange,
  onVolumeChange,
  onToggleMute,
}: BookPlayerBarProps) {
  const safeDuration = duration > 0 ? duration : 1;

  return (
    <footer
      aria-label="Book Player Controls"
      className="sticky bottom-0 z-30 border-t border-border bg-card/95 px-4 py-3 backdrop-blur-sm sm:px-8"
    >
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 sm:flex-nowrap sm:gap-5">
        {/* Book & Segment */}
        <div className="min-w-0 sm:w-[210px] sm:shrink-0">
          <p className="truncate font-serif text-[15px] font-medium text-foreground">{title}</p>
          <p className="text-[11.5px] text-muted-foreground">
            Segment {segmentIndex + 1} of {totalSegments}
          </p>
        </div>

        {/* Transport & Seek */}
        <div className="order-3 flex w-full flex-1 items-center gap-3 sm:order-2 sm:w-auto sm:max-w-[440px]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPreviousSegment}
              disabled={segmentIndex <= 0 || isGenerating}
              aria-label="Previous segment"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-foreground/80 transition-colors hover:bg-muted disabled:opacity-40"
            >
              <SkipBack className="h-4 w-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              disabled={isGenerating}
              aria-label={
                isGenerating ? "Generating narration" : isPlaying ? "Pause narration" : "Play narration"
              }
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors hover:bg-[var(--reamora-accent-hover)] disabled:opacity-70"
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
              onClick={onNextSegment}
              disabled={segmentIndex + 1 >= totalSegments || isGenerating}
              aria-label="Next segment"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-foreground/80 transition-colors hover:bg-muted disabled:opacity-40"
            >
              <SkipForward className="h-4 w-4 fill-current" />
            </button>
          </div>

          <div className="flex flex-1 items-center gap-2.5">
            <Slider
              aria-label="Seek within segment"
              value={[Math.min(Number.isFinite(currentTime) ? currentTime : 0, safeDuration)]}
              min={0}
              max={safeDuration}
              step={0.5}
              disabled={duration <= 0}
              onValueChange={(val) => {
                const next = Array.isArray(val) ? val[0] : val;
                if (typeof next === "number" && Number.isFinite(next)) onSeek(next);
              }}
              className="flex-1"
            />
            <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>
          </div>
        </div>

        {/* Narrator, Speed & Volume */}
        <div className="order-2 flex items-center gap-2.5 sm:order-3 sm:shrink-0">
          <div className="relative">
            <select
              aria-label="Select narrator"
              value={narratorId}
              onChange={(e) => onNarratorChange(e.target.value)}
              className="h-8 appearance-none rounded-full border border-border bg-background pl-3 pr-7 text-[12px] font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {NARRATORS_MOCK.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
          </div>

          <div className="relative">
            <select
              aria-label="Playback speed"
              value={playbackSpeed}
              onChange={(e) => onSpeedChange(Number(e.target.value))}
              className="h-8 appearance-none rounded-full border border-border bg-background pl-2.5 pr-6 text-[12px] font-medium tabular-nums text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {PLAYBACK_SPEED_OPTIONS.map((spd) => (
                <option key={spd} value={spd}>
                  {spd}×
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
          </div>

          <div className="hidden items-center gap-1.5 md:flex">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? "Unmute" : "Mute"}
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
                  onVolumeChange(next / 100);
                }
              }}
              className="w-16"
            />
          </div>
        </div>
      </div>
    </footer>
  );
}
