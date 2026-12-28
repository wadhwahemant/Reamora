"use client";

import {
  Check,
  ChevronDown,
  Gauge,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  User,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Slider } from "@/components/ui/slider";
import { PLAYBACK_SPEED_OPTIONS } from "@/constants";
import { NARRATORS_MOCK } from "@/features/narrators";
import { formatDuration } from "@/lib/formatters";

interface BookPlayerBarProps {
  title: string;
  segmentIndex: number;
  totalSegments: number;
  currentPage?: number;
  totalPages?: number;
  bookProgressPercentage: number;
  narratorId: string;
  bookLanguage?: string;
  narrators?: Array<{ id: string; name: string; languageCode?: string }>;
  activeEmotion?: { emotion: string; intensity?: string; delivery?: string } | null;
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
  onSeekAudio?: (seconds: number) => void;
  onSeekBookProgress: (percentage: number) => void;
  onSpeedChange: (speed: number) => void;
  onNarratorChange: (narratorId: string) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onCollapse?: () => void;
}

export function BookPlayerBar({
  title,
  segmentIndex,
  totalSegments,
  currentPage,
  totalPages,
  bookProgressPercentage,
  narratorId,
  bookLanguage,
  narrators,
  activeEmotion,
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
  onSeekAudio,
  onSeekBookProgress,
  onSpeedChange,
  onNarratorChange,
  onVolumeChange,
  onToggleMute,
  onCollapse,
}: BookPlayerBarProps) {
  const safeProgress = Number.isFinite(bookProgressPercentage)
    ? Math.min(100, Math.max(0, bookProgressPercentage))
    : 0;
  const roundedPct = Math.round(safeProgress);
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const safeCurrentTime =
    Number.isFinite(currentTime) && currentTime >= 0
      ? safeDuration > 0
        ? Math.min(currentTime, safeDuration)
        : currentTime
      : 0;
  const effectiveVolumePct =
    isMuted || !Number.isFinite(volume) ? 0 : Math.round(Math.min(1, Math.max(0, volume)) * 100);
  const pageLabel =
    currentPage && totalPages && totalPages > 0
      ? `Page ${currentPage} of ${totalPages}`
      : `Segment ${segmentIndex + 1} of ${totalSegments}`;

  const renderVolumeIcon = () => {
    if (effectiveVolumePct === 0) {
      return <VolumeX className="h-4 w-4" />;
    }
    if (effectiveVolumePct < 50) {
      return <Volume1 className="h-4 w-4" />;
    }
    return <Volume2 className="h-4 w-4" />;
  };

  return (
    <footer
      aria-label="Book Player Controls"
      className="fixed bottom-2 left-1/2 z-40 w-[calc(100%-1rem)] -translate-x-1/2 rounded-2xl border border-[#d8c7bc] bg-[#efe4db]/96 px-3 py-2.5 text-[#2b1f27] shadow-[0_18px_46px_rgba(14,7,20,0.48)] backdrop-blur-md transition-all duration-200 dark:border-[#4b3856] dark:bg-[#24182d]/95 dark:text-[#f7efe6] sm:bottom-3 sm:w-[min(96%,1120px)] sm:px-6 sm:py-3"
    >
      <div className="flex flex-col gap-2 sm:gap-2.5">
        {/* ROW 1 — Entire-Book Reading Progress (independent from audio segment seek) */}
        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-3">
          <span className="shrink-0 text-[11.5px] font-medium tabular-nums text-[#3b2b36] dark:text-[#e2cde8]">
            {pageLabel}
          </span>

          <Slider
            aria-label="Book reading progress"
            value={[safeProgress]}
            min={0}
            max={100}
            step={0.5}
            disabled={totalSegments <= 0}
            onValueChange={(val) => {
              const next = Array.isArray(val) ? val[0] : val;
              if (typeof next === "number" && Number.isFinite(next)) {
                onSeekBookProgress(next);
              }
            }}
            className="flex-1"
          />

          <div className="flex shrink-0 items-center gap-2 text-[11.5px] tabular-nums text-[#594654] dark:text-[#cbb9d4]">
            <span className="font-medium text-[#3b2b36] dark:text-[#f7efe6]">
              {roundedPct}% completed
            </span>
            {onCollapse && (
              <button
                type="button"
                onClick={onCollapse}
                aria-label="Collapse audio player"
                title="Collapse audio player"
                className="ml-1 inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#d6c5ba] bg-[#f7efe8] text-[#594654] transition-colors hover:bg-[#eadcd2] hover:text-[#231921] dark:border-[#533e61] dark:bg-[#32223d] dark:text-[#e2cde8] dark:hover:bg-[#412d4f]"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* ROW 2 — Speed, Volume, Audio Segment Seek, Playback Navigation & Narrator */}
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          {/* LEFT SECTION — Speed Dropdown & Volume Control */}
          <div className="order-2 flex w-full flex-wrap items-center justify-between gap-2 sm:order-1 sm:w-auto sm:justify-start sm:gap-2.5">
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Playback speed"
                title={`Playback speed: ${playbackSpeed}x`}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#d6c5ba] bg-[#f7efe8] px-2.5 text-[11.5px] font-medium tabular-nums text-[#2b1f27] transition-colors hover:bg-[#eadcd2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5b3f63] dark:border-[#533e61] dark:bg-[#32223d] dark:text-[#f7efe6] dark:hover:bg-[#412d4f] sm:px-3 sm:text-[12px]"
              >
                <Gauge className="h-3.5 w-3.5 text-[#594654] dark:text-[#cbb9d4]" />
                <span>{playbackSpeed}x</span>
                <ChevronDown className="h-3 w-3 text-[#594654] dark:text-[#cbb9d4]" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="min-w-[116px] border-[#d6c5ba] bg-[#f7efe8] text-[#2b1f27] dark:border-[#533e61] dark:bg-[#2a1d35] dark:text-[#f7efe6]"
              >
                {PLAYBACK_SPEED_OPTIONS.map((spd) => {
                  const isActive = Math.abs(playbackSpeed - spd) < 0.01;
                  return (
                    <DropdownMenuItem
                      key={spd}
                      onClick={() => onSpeedChange(spd)}
                      className="flex cursor-pointer items-center justify-between text-xs font-medium tabular-nums"
                    >
                      <span>{spd}x</span>
                      {isActive && <Check className="h-3.5 w-3.5 text-[#5b3f63] dark:text-[#d8b4fe]" />}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>

            <div className="hidden h-4 w-px bg-[#d6c5ba] dark:bg-[#533e61] sm:block" aria-hidden="true" />

            <div className="flex items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={effectiveVolumePct === 0 ? "Unmute" : "Mute"}
                title={
                  effectiveVolumePct === 0
                    ? "Unmute audio"
                    : `Mute audio (${effectiveVolumePct}%)`
                }
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#3b2b36] transition-colors hover:bg-[#e5d6cb] dark:text-[#e2cde8] dark:hover:bg-[#3c2a49]"
              >
                {renderVolumeIcon()}
              </button>
              <input
                type="range"
                aria-label="Volume"
                title={`Volume: ${effectiveVolumePct}%`}
                min={0}
                max={100}
                step={1}
                value={effectiveVolumePct}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (Number.isFinite(next)) {
                    onVolumeChange(next / 100);
                  }
                }}
                className="h-1.5 w-16 cursor-pointer appearance-auto rounded-full bg-[#d6c5ba] accent-[#5b3f63] dark:bg-[#533e61] dark:accent-[#d8b4fe] sm:w-24"
              />
              <span className="w-7 text-[11px] font-medium tabular-nums text-[#594654] dark:text-[#cbb9d4]">
                {effectiveVolumePct}%
              </span>
            </div>

            <div className="hidden h-4 w-px bg-[#d6c5ba] dark:bg-[#533e61] sm:block" aria-hidden="true" />

            {/* Separate Audio Segment Progress & Seeking */}
            <div className="flex items-center gap-2">
              <span
                aria-label="Audio segment time"
                className="shrink-0 text-[11px] font-medium tabular-nums text-[#594654] dark:text-[#cbb9d4]"
              >
                {formatDuration(safeCurrentTime)} / {formatDuration(safeDuration)}
              </span>
              <Slider
                aria-label="Audio segment progress"
                value={[safeCurrentTime]}
                min={0}
                max={safeDuration > 0 ? safeDuration : 1}
                step={0.25}
                disabled={safeDuration <= 0}
                onValueChange={(val) => {
                  const next = Array.isArray(val) ? val[0] : val;
                  if (typeof next === "number" && Number.isFinite(next)) {
                    onSeekAudio?.(next);
                  }
                }}
                className="w-20 sm:w-28"
              />
            </div>
          </div>

          {/* CENTRE SECTION — Playback Navigation */}
          <div className="order-1 flex flex-1 items-center justify-center gap-2 sm:order-2 sm:flex-initial sm:gap-3">
            <button
              type="button"
              onClick={onPreviousSegment}
              disabled={segmentIndex <= 0 || isGenerating}
              aria-label="Previous segment"
              title="Previous segment"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#2b1f27] transition-colors hover:bg-[#e5d6cb] disabled:opacity-35 dark:text-[#f7efe6] dark:hover:bg-[#3c2a49]"
            >
              <SkipBack className="h-4 w-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              disabled={isGenerating}
              aria-label={
                isGenerating
                  ? "Generating narration"
                  : isPlaying
                    ? "Pause narration"
                    : "Play narration"
              }
              title={title}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#5b3f63] text-[#faf6f2] shadow-md transition-transform hover:scale-[1.03] hover:bg-[#4b3352] disabled:opacity-70"
            >
              {isGenerating ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-5 w-5 fill-current" />
              ) : (
                <Play className="ml-0.5 h-5 w-5 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={onNextSegment}
              disabled={segmentIndex + 1 >= totalSegments || isGenerating}
              aria-label="Next segment"
              title="Next segment"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#2b1f27] transition-colors hover:bg-[#e5d6cb] disabled:opacity-35 dark:text-[#f7efe6] dark:hover:bg-[#3c2a49]"
            >
              <SkipForward className="h-4 w-4 fill-current" />
            </button>
          </div>

          {/* RIGHT SECTION — Emotion Badge + Narrator */}
          <div className="order-3 flex items-center justify-center gap-2 sm:justify-end">
            {activeEmotion?.emotion && (
              <span
                title={
                  activeEmotion.delivery
                    ? `Sarvam 105B delivery: ${activeEmotion.delivery}`
                    : "Detected scene tone"
                }
                className="hidden rounded-full border border-[#d6c5ba] bg-[#f7efe8] px-2.5 py-1 text-[11px] font-medium capitalize text-[#5b3f63] sm:inline-flex dark:border-[#533e61] dark:bg-[#32223d] dark:text-[#e2cde8]"
              >
                {activeEmotion.emotion}
              </span>
            )}
            <div className="relative inline-flex items-center">
              <User className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#594654] dark:text-[#cbb9d4]" />
              <select
                aria-label="Select narrator"
                value={narratorId}
                onChange={(e) => onNarratorChange(e.target.value)}
                className="h-8 appearance-none rounded-full border border-[#d6c5ba] bg-[#f7efe8] pl-8 pr-7 text-[12px] font-medium text-[#2b1f27] transition-colors hover:bg-[#eadcd2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5b3f63] dark:border-[#533e61] dark:bg-[#32223d] dark:text-[#f7efe6] dark:hover:bg-[#412d4f]"
              >
                {(() => {
                  const list = narrators && narrators.length > 0 ? narrators : NARRATORS_MOCK;
                  const targetPrefix = (bookLanguage || "").toLowerCase().split("-")[0];
                  if (!targetPrefix) {
                    return list.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ));
                  }
                  const recommended = list.filter(
                    (n) => (n.languageCode || "").toLowerCase().split("-")[0] === targetPrefix
                  );
                  const others = list.filter(
                    (n) => (n.languageCode || "").toLowerCase().split("-")[0] !== targetPrefix
                  );
                  return (
                    <>
                      {recommended.length > 0 && (
                        <optgroup label={`Recommended (${bookLanguage})`}>
                          {recommended.map((n) => (
                            <option key={n.id} value={n.id}>
                              {n.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {others.length > 0 && (
                        <optgroup label="Other languages">
                          {others.map((n) => (
                            <option key={n.id} value={n.id}>
                              {n.name} ({n.languageCode})
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </>
                  );
                })()}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 h-3 w-3 text-[#594654] dark:text-[#cbb9d4]" />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
