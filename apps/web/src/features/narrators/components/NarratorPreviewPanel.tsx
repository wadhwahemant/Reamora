"use client";

import { AlertCircle, AudioLines, Loader2, Pause, Play, RotateCcw } from "lucide-react";
import type { RefObject } from "react";
import { Button } from "@/components/ui/button";
import type { NarratorProfile } from "../mocks/narrators.mock";

interface NarratorPreviewPanelProps {
  narrator: NarratorProfile;
  audioRef: RefObject<HTMLAudioElement | null>;
  audioSrc: string | null;
  isLoading: boolean;
  isPlaying: boolean;
  errorMessage: string | null;
  onGeneratePreview: () => void;
  onTogglePlay: () => void;
  onReplay: () => void;
  onAudioStateChange: (playing: boolean) => void;
}

export function NarratorPreviewPanel({
  narrator,
  audioRef,
  audioSrc,
  isLoading,
  isPlaying,
  errorMessage,
  onGeneratePreview,
  onTogglePlay,
  onReplay,
  onAudioStateChange,
}: NarratorPreviewPanelProps) {
  return (
    <section
      aria-label="Narrator Voice Preview"
      className="relative overflow-hidden rounded-2xl border border-primary/25 bg-gradient-to-r from-card/90 via-card/85 to-primary/10 p-5 backdrop-blur-md shadow-[0_14px_34px_rgba(24,13,34,0.08)]"
    >
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <AudioLines className="h-4 w-4 text-primary" strokeWidth={1.75} />
            <span className="text-xs font-medium text-foreground">
              Previewing <span className="font-serif text-sm">{narrator.name}</span>
            </span>
            <span className="rounded-md bg-secondary/75 px-2 py-0.5 font-mono text-[10.5px] text-foreground/80">
              bulbul:v4-flash · {narrator.sarvamSpeaker} · {narrator.languageCode}
            </span>
          </div>

          <p className="font-serif text-[16px] italic leading-snug text-foreground/90">
            &ldquo;{narrator.sampleLine}&rdquo;
          </p>

          {errorMessage && (
            <p
              role="alert"
              className="flex items-center gap-1.5 pt-1 text-xs font-medium text-destructive"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{errorMessage}</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 md:shrink-0">
          <Button
            type="button"
            onClick={onGeneratePreview}
            disabled={isLoading}
            className="rounded-full bg-primary text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                <span>Generating...</span>
              </>
            ) : (
              <span>Generate Preview</span>
            )}
          </Button>

          {audioSrc && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onTogglePlay}
                className="rounded-full"
              >
                {isPlaying ? (
                  <>
                    <Pause className="mr-1.5 h-3.5 w-3.5 fill-current" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="mr-1.5 h-3.5 w-3.5 fill-current" />
                    <span>Play</span>
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onReplay}
                aria-label="Replay preview"
                className="rounded-full"
              >
                <RotateCcw className="mr-1 h-3.5 w-3.5" />
                <span>Replay</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {audioSrc && (
        <audio
          ref={audioRef}
          src={audioSrc}
          onEnded={() => onAudioStateChange(false)}
          onPause={() => onAudioStateChange(false)}
          onPlay={() => onAudioStateChange(true)}
          className="hidden"
        />
      )}
    </section>
  );
}
