"use client";

import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import type {
  MicPermissionState,
  MobileBrowserPlatform,
  VoiceControlPhase,
} from "../hooks/use-global-voice-control";

interface GlobalVoiceControlOverlayProps {
  phase: VoiceControlPhase;
  statusMessage: string;
  transcript: string;
  showOnboardingHint: boolean;
  canUndo?: boolean;
  permissionState?: MicPermissionState;
  platform?: MobileBrowserPlatform;
  onStartListening: () => void;
  onStopAndSend: () => void;
  onRetry: () => void;
  onCancel: () => void;
  onUndo?: () => void;
}

const WAVE_HEIGHTS = [35, 70, 100, 55, 85];

function getPermissionHeading(permissionState: MicPermissionState): string {
  if (permissionState === "insecure") return "HTTPS required for microphone";
  if (permissionState === "unavailable") return "Microphone not supported";
  if (permissionState === "dismissed") return "Microphone permission needed";
  if (permissionState === "unknown" || permissionState === "prompt") {
    return "Enable microphone access";
  }
  return "Microphone access is blocked";
}

function getPermissionGuidance(
  platform: MobileBrowserPlatform,
  permissionState: MicPermissionState
): string {
  if (permissionState === "insecure") {
    return "Microphone access requires a secure HTTPS connection (localhost is an exception). Open Reamora over HTTPS and try again.";
  }
  if (permissionState === "unavailable") {
    return "This browser or device does not support microphone recording. Try Chrome on Android or Safari on iOS.";
  }
  if (permissionState === "dismissed" || permissionState === "unknown" || permissionState === "prompt") {
    return "Tap Enable microphone below and allow access when your browser prompts you.";
  }
  if (platform === "android-chrome") {
    return "Open site settings in Chrome: tap the tune/lock icon in the address bar -> Permissions -> Microphone -> Allow, then tap Try again.";
  }
  if (platform === "ios-safari") {
    return "In Safari, tap aA (or the page menu) in the address bar -> Website Settings -> Microphone -> Allow, then tap Try again.";
  }
  return "Open your browser's site settings for this page, set Microphone to Allow, then tap Try again.";
}

export function GlobalVoiceControlOverlay({
  phase,
  statusMessage,
  transcript,
  showOnboardingHint,
  canUndo = false,
  permissionState = "unknown",
  platform = "other",
  onStartListening,
  onStopAndSend,
  onRetry,
  onCancel,
  onUndo,
}: GlobalVoiceControlOverlayProps) {
  if (phase === "IDLE") {
    return (
      <div className="fixed bottom-4 right-4 z-30 hidden flex-col items-end gap-2 md:flex">
        {showOnboardingHint && (
          <div
            role="status"
            className="animate-reamora-fade rounded-full border border-white/15 bg-[#24192e]/90 px-3.5 py-1.5 text-[11.5px] font-medium text-[#f5ebf7] shadow-lg backdrop-blur-md"
          >
            Press and hold <span className="font-semibold text-[#d8b4f0]">CAPS LOCK</span> (or
            tap mic) to control your book.
          </div>
        )}

        <button
          type="button"
          aria-label="Tap to speak voice command"
          title="Hold CAPS LOCK, Alt+Space, or click to speak"
          onClick={onStartListening}
          className="inline-flex h-10 touch-manipulation items-center gap-2 rounded-full border border-white/15 bg-[#24192e]/85 px-3.5 text-xs font-medium text-[#f5ebf7] shadow-lg backdrop-blur-md transition-colors hover:bg-[#332442]"
        >
          <Mic className="h-3.5 w-3.5 text-[#c79ce0]" />
          <span className="hidden sm:inline">Tap to Speak</span>
        </button>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Global Voice Control"
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-3 z-40 w-[min(350px,calc(100vw-1.5rem))] rounded-2xl border border-[#cfaee0]/30 bg-[#23172f]/95 p-3.5 text-[#f7eff8] shadow-2xl backdrop-blur-xl md:bottom-4 md:right-4 md:w-[min(350px,calc(100vw-2rem))]"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {phase === "LISTENING" && (
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#b895cb]/25 text-[#e7cff3] ring-2 ring-[#c79ce0]/50">
              <Mic className="h-4 w-4 animate-pulse" />
            </span>
          )}
          {(phase === "REQUESTING" ||
            phase === "PROCESSING" ||
            phase === "EXECUTING") && (
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#b895cb]/20 text-[#d8b4f0]">
              <Loader2 className="h-4 w-4 animate-spin" />
            </span>
          )}
          {phase === "COMPANION" && (
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#b895cb]/20 text-[#d8b4f0]">
              <Sparkles className="h-4 w-4" />
            </span>
          )}
          {phase === "SUCCESS" && (
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          )}
          {(phase === "ERROR" ||
            phase === "CLARIFICATION" ||
            phase === "PERMISSION_DENIED") && (
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-500/20 text-rose-300">
              <AlertCircle className="h-4 w-4" />
            </span>
          )}

          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#faf4fc]">
              {phase === "REQUESTING"
                ? "Requesting microphone..."
                : phase === "LISTENING"
                  ? "Listening..."
                  : phase === "PROCESSING"
                    ? statusMessage
                    : phase === "EXECUTING"
                      ? "Executing..."
                      : phase === "COMPANION"
                        ? "Story Companion"
                        : phase === "SUCCESS"
                          ? "Done"
                          : phase === "PERMISSION_DENIED"
                            ? getPermissionHeading(permissionState)
                            : phase === "CLARIFICATION"
                              ? "Clarification Needed"
                              : "Voice Control Error"}
            </p>
            {phase !== "PROCESSING" && (
              <p className="mt-0.5 break-words text-[11.5px] text-[#d0bddb]">
                {phase === "REQUESTING"
                  ? "Allow microphone access when your browser prompts you."
                  : phase === "LISTENING"
                    ? "Speak your command, then release or click Stop & Send."
                    : phase === "PERMISSION_DENIED"
                      ? getPermissionGuidance(platform, permissionState)
                      : statusMessage}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          aria-label="Cancel voice control"
          title="Cancel"
          onClick={onCancel}
          className="rounded-full p-1 text-[#b9a3c7] transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {phase === "LISTENING" && (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
          <div className="flex items-center gap-2">
            <div className="flex h-4 items-center gap-1" aria-hidden="true">
              {WAVE_HEIGHTS.map((h, i) => (
                <span
                  key={i}
                  className="animate-reamora-wave w-1 rounded-full bg-[#d8b4f0]"
                  style={{ height: `${h}%`, animationDelay: `${i * 0.1}s` }}
                />
              ))}
            </div>
            <span className="text-[10.5px] text-[#c79ce0]">Narration paused</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-[#d0bddb] transition-colors hover:bg-white/15 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onStopAndSend}
              className="inline-flex items-center gap-1 rounded-full bg-[#b895cb] px-3 py-1 text-[11px] font-semibold text-[#1b1124] shadow-sm transition-colors hover:bg-[#caa8dc]"
            >
              <Send className="h-3 w-3" />
              <span>Stop &amp; Send</span>
            </button>
          </div>
        </div>
      )}

      {transcript && phase !== "LISTENING" && (
        <p className="mt-2 truncate rounded-lg bg-white/[0.05] px-2.5 py-1 text-[11px] italic text-[#cbb6d6]">
          &ldquo;{transcript}&rdquo;
        </p>
      )}

      {phase === "SUCCESS" && canUndo && onUndo && (
        <div className="mt-2.5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onUndo}
            className="inline-flex items-center gap-1 rounded-full border border-[#cfaee0]/35 bg-[#b895cb]/20 px-2.5 py-1 text-[11px] font-medium text-[#f5ebf7] transition-colors hover:bg-[#b895cb]/35"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {(phase === "ERROR" || phase === "CLARIFICATION") && (
        <div className="mt-2.5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {phase === "PERMISSION_DENIED" && (
        <div className="mt-2.5 flex items-center justify-end gap-2">
          {permissionState !== "unavailable" && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex touch-manipulation items-center gap-1 rounded-full bg-[#8d52ab] px-3 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#9d60bc]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{permissionState === "denied" ? "Try again" : "Enable microphone"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex touch-manipulation items-center gap-1 rounded-full border border-white/10 bg-transparent px-2.5 py-1 text-[11px] font-medium text-[#d0bddb] hover:bg-white/10"
          >
            <span>Close</span>
          </button>
        </div>
      )}
    </div>
  );
}
