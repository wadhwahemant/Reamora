"use client";

import { cn } from "@/lib/utils";

interface VoiceModeIconProps {
  className?: string;
  size?: number;
}

/**
 * Custom bespoke Reamora Interactive Voice Mode emblem:
 * concentric acoustic halo with symmetric cadence bars and resonance spark.
 */
export function VoiceModeIcon({ className, size = 20 }: VoiceModeIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <circle
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="1.25"
      />
      <circle
        cx="12"
        cy="12"
        r="7.4"
        fill="currentColor"
        fillOpacity="0.12"
        stroke="currentColor"
        strokeOpacity="0.55"
        strokeWidth="1.15"
      />
      <path
        d="M7.6 10.7V13.3M10.1 8.4V15.6M12.6 6.8V17.2M15.1 9.2V14.8M17.3 11V13"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M19.4 3.2L19.9 4.5L21.2 5L19.9 5.5L19.4 6.8L18.9 5.5L17.6 5L18.9 4.5L19.4 3.2Z"
        fill="currentColor"
      />
    </svg>
  );
}

interface VoiceOrbVisualizerProps {
  state: "idle" | "listening" | "processing" | "speaking";
  className?: string;
}

/**
 * Animated ChatGPT-inspired acoustic orb reflecting live voice loop phase.
 */
export function VoiceOrbVisualizer({ state, className }: VoiceOrbVisualizerProps) {
  const isListening = state === "listening";
  const isProcessing = state === "processing";
  const isSpeaking = state === "speaking";

  return (
    <div
      className={cn(
        "relative flex h-16 w-16 items-center justify-center rounded-full transition-all duration-300",
        className
      )}
    >
      <span
        className={cn(
          "absolute inset-0 rounded-full border transition-all duration-500",
          isListening && "animate-ping border-primary/45 bg-primary/10",
          isSpeaking && "animate-pulse border-primary/60 bg-primary/15 scale-105",
          isProcessing && "animate-spin border-dashed border-primary/55",
          !isListening && !isSpeaking && !isProcessing && "border-border bg-secondary/40"
        )}
      />
      <span
        className={cn(
          "relative flex h-12 w-12 items-center justify-center rounded-full border shadow-sm transition-colors",
          isListening
            ? "border-primary bg-primary text-primary-foreground"
            : isSpeaking
              ? "border-primary bg-primary/15 text-primary"
              : isProcessing
                ? "border-primary/50 bg-secondary text-primary"
                : "border-border bg-card text-foreground"
        )}
      >
        <VoiceModeIcon size={24} />
      </span>
    </div>
  );
}
