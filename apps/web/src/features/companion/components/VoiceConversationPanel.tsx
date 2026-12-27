"use client";

import {
  ArrowDown,
  CheckCircle2,
  Loader2,
  Lock,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Shield,
  ShieldOff,
  Square,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { VoiceModeIcon, VoiceOrbVisualizer } from "@/components/shared/VoiceModeIcon";
import { Button } from "@/components/ui/button";
import { getNarratorProfileById } from "@/features/narrators";
import { cn } from "@/lib/utils";
import { services } from "@/services";
import type {
  CompanionContextScope,
  VoiceConversationAccessInfo,
  VoiceConversationSessionStart,
} from "@/services/rest/companion.rest";
import { useSettingsStore } from "@/stores";

interface VoiceConversationPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookId: string;
  bookTitle: string;
  currentSegmentId?: string;
  onBeforeSpeak?: () => void;
}

type VoiceLoopState = "idle" | "listening" | "processing" | "speaking";

interface LiveVoiceTurn {
  id: string;
  userText: string;
  assistantText: string;
  narratorName: string;
  languageCode: string | null;
  isComplete: boolean;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const VOICE_CONVERSATION_PLANS_FALLBACK: VoiceConversationAccessInfo["plans"] = [
  {
    code: "MONTHLY_200_INR",
    label: "1 Month",
    priceInr: 200,
    durationMonths: 1,
    billingLabel: "₹200 / 1 month",
  },
  {
    code: "QUARTERLY_500_INR",
    label: "3 Months",
    priceInr: 500,
    durationMonths: 3,
    billingLabel: "₹500 / 3 months",
  },
  {
    code: "ANNUAL_2000_INR",
    label: "1 Year",
    priceInr: 2000,
    durationMonths: 12,
    billingLabel: "₹2,000 / 1 year",
  },
];

function pickRecordingMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "audio/webm";
  for (const candidate of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"]) {
    if (typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return "audio/webm";
}

function SynchronizedSpokenText({
  text,
  progress,
  isComplete,
}: {
  text: string;
  progress: number;
  isComplete: boolean;
}) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;

  if (isComplete || progress >= 1) {
    return <span>{text}</span>;
  }

  const clamped = Math.min(1, Math.max(0, progress));
  const revealedCount = Math.max(1, Math.ceil(words.length * clamped));
  const activeWordIdx = revealedCount - 1;

  return (
    <span>
      {words.map((word, idx) => {
        const isSpoken = idx < revealedCount;
        const isCurrent = idx === activeWordIdx;
        return (
          <span
            key={`${idx}-${word}`}
            className={cn(
              "transition-colors duration-150",
              isCurrent
                ? "rounded bg-primary/15 px-0.5 font-medium text-primary"
                : isSpoken
                  ? "text-foreground"
                  : "text-muted-foreground/30"
            )}
          >
            {word}
            {idx < words.length - 1 ? " " : ""}
          </span>
        );
      })}
    </span>
  );
}

export function VoiceConversationPanel({
  open,
  onOpenChange,
  bookId,
  bookTitle,
  currentSegmentId,
  onBeforeSpeak,
}: VoiceConversationPanelProps) {
  const companionVoiceId = useSettingsStore((s) => s.companionVoiceId);
  const companionProfile = getNarratorProfileById(companionVoiceId);

  const [accessInfo, setAccessInfo] = useState<VoiceConversationAccessInfo | null>(null);
  const [isLoadingAccess, setIsLoadingAccess] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);

  const [session, setSession] = useState<VoiceConversationSessionStart | null>(null);
  const [isStartingSession, setIsStartingSession] = useState(false);
  const [loopState, setLoopState] = useState<VoiceLoopState>("idle");
  const [handsFreeLoop, setHandsFreeLoop] = useState(true);
  const [spoilerUnlocked, setSpoilerUnlocked] = useState(false);
  const [contextScope, setContextScope] = useState<CompanionContextScope>("AUTO");
  const [liveTurns, setLiveTurns] = useState<LiveVoiceTurn[]>([]);
  const [activeTurnId, setActiveTurnId] = useState<string | null>(null);
  const [speechProgress, setSpeechProgress] = useState(0);
  const [isAutoScrollPaused, setIsAutoScrollPaused] = useState(false);
  const [stoppedByCommand, setStoppedByCommand] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const replyAudioRef = useRef<HTMLAudioElement | null>(null);
  const speechSyncRafRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const silenceRafRef = useRef<number | null>(null);
  const transcriptViewportRef = useRef<HTMLDivElement | null>(null);
  const isProgrammaticScrollRef = useRef<boolean>(false);
  const activeSessionIdRef = useRef<string | null>(null);
  const handsFreeRef = useRef<boolean>(handsFreeLoop);
  const isMountedRef = useRef<boolean>(true);
  const startListeningRef = useRef<() => Promise<void>>(async () => undefined);

  useEffect(() => {
    handsFreeRef.current = handsFreeLoop;
  }, [handsFreeLoop]);

  const stopSpeechSyncRaf = useCallback(() => {
    if (speechSyncRafRef.current !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(speechSyncRafRef.current);
      speechSyncRafRef.current = null;
    }
  }, []);

  const cleanupMediaAndAudio = useCallback(() => {
    stopSpeechSyncRaf();
    if (silenceRafRef.current !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(silenceRafRef.current);
      silenceRafRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.ondataavailable = null;
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore recorder teardown errors
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    if (replyAudioRef.current) {
      replyAudioRef.current.pause();
      replyAudioRef.current = null;
    }
  }, [stopSpeechSyncRaf]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      activeSessionIdRef.current = null;
      cleanupMediaAndAudio();
    };
  }, [cleanupMediaAndAudio]);

  useEffect(() => {
    if (!open) {
      return;
    }
    let active = true;
    void (async () => {
      setIsLoadingAccess(true);
      setAccessError(null);
      try {
        const res = await services.companion.getVoiceConversationAccess();
        if (active) {
          setAccessInfo(res);
        }
      } catch (err) {
        if (active) {
          setAccessError(
            err instanceof Error ? err.message : "Could not check interactive voice access."
          );
        }
      } finally {
        if (active) setIsLoadingAccess(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [open]);

  // Auto-scroll live voice conversation stream smoothly unless user interrupted with mouse/touch
  useEffect(() => {
    if (isAutoScrollPaused) return;
    const el = transcriptViewportRef.current;
    if (!el) return;

    isProgrammaticScrollRef.current = true;
    el.scrollTop = el.scrollHeight;
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        isProgrammaticScrollRef.current = false;
      });
    } else {
      isProgrammaticScrollRef.current = false;
    }
  }, [liveTurns, speechProgress, loopState, isAutoScrollPaused]);

  const markTurnComplete = useCallback((turnId: string) => {
    setLiveTurns((prev) =>
      prev.map((t) => (t.id === turnId ? { ...t, isComplete: true } : t))
    );
    setSpeechProgress(1);
    setActiveTurnId(null);
  }, []);

  const submitRecordedTurn = useCallback(
    async (blob: Blob, targetSessionId: string, mimeType: string) => {
      if (!isMountedRef.current || activeSessionIdRef.current !== targetSessionId) {
        return;
      }

      if (blob.size < 256) {
        setLoopState("idle");
        toast.message("Recording was too short. Tap to speak clearly.");
        return;
      }

      setLoopState("processing");
      try {
        const ext = mimeType.includes("mp4") ? "m4a" : mimeType.includes("ogg") ? "ogg" : "webm";
        const recentTurns = liveTurns.slice(-2).flatMap((t) => [
          { role: "user" as const, text: t.userText },
          { role: "assistant" as const, text: t.assistantText },
        ]);

        const output = await services.companion.sendVoiceConversationTurn({
          audioBlob: blob,
          fileName: `live-turn.${ext}`,
          sessionId: targetSessionId,
          bookId,
          currentSegmentId:
            currentSegmentId && UUID_REGEX.test(currentSegmentId) ? currentSegmentId : undefined,
          narratorId: companionProfile.dbId,
          spoilerPermission: spoilerUnlocked,
          contextScope,
          recentTurns,
        });

        if (!isMountedRef.current || activeSessionIdRef.current !== targetSessionId) {
          return;
        }

        const turnId = `voice-turn-${Date.now()}`;
        const stopRequested = Boolean(output.shouldStopSpeaking);
        const hasAudio = Boolean(output.audioBase64) && !stopRequested;

        setLiveTurns((prev) => [
          ...prev,
          {
            id: turnId,
            userText: output.transcript,
            assistantText: output.replyText,
            narratorName: output.narratorName,
            languageCode: output.language_code,
            isComplete: !hasAudio,
          },
        ]);

        if (stopRequested) {
          stopSpeechSyncRaf();
          if (replyAudioRef.current) {
            replyAudioRef.current.pause();
            replyAudioRef.current = null;
          }
          setHandsFreeLoop(false);
          setStoppedByCommand(true);
          setLoopState("idle");
          toast.message("Voice paused as requested. Press Speak manually when ready.");
          return;
        }

        setStoppedByCommand(false);

        if (hasAudio) {
          setActiveTurnId(turnId);
          setSpeechProgress(0.05);
          setLoopState("speaking");
          const audioUrl = `data:${output.contentType || "audio/mpeg"};base64,${output.audioBase64}`;
          const audio = new Audio(audioUrl);
          replyAudioRef.current = audio;

          const syncAudioWordProgress = () => {
            if (replyAudioRef.current !== audio) return;
            const dur = audio.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setSpeechProgress(Math.min(1, Math.max(0.04, audio.currentTime / dur)));
            }
            if (!audio.paused && !audio.ended) {
              speechSyncRafRef.current = requestAnimationFrame(syncAudioWordProgress);
            }
          };

          audio.ontimeupdate = () => {
            const dur = audio.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setSpeechProgress(Math.min(1, Math.max(0.04, audio.currentTime / dur)));
            }
          };

          audio.onplaying = () => {
            stopSpeechSyncRaf();
            if (typeof requestAnimationFrame === "function") {
              speechSyncRafRef.current = requestAnimationFrame(syncAudioWordProgress);
            }
          };

          audio.onended = () => {
            stopSpeechSyncRaf();
            if (replyAudioRef.current === audio) {
              replyAudioRef.current = null;
            }
            if (!isMountedRef.current || activeSessionIdRef.current !== targetSessionId) {
              return;
            }
            markTurnComplete(turnId);
            setLoopState("idle");
            if (handsFreeRef.current) {
              window.setTimeout(() => {
                if (isMountedRef.current && activeSessionIdRef.current === targetSessionId) {
                  void startListeningRef.current();
                }
              }, 350);
            }
          };

          audio.onerror = () => {
            stopSpeechSyncRaf();
            if (replyAudioRef.current === audio) {
              replyAudioRef.current = null;
            }
            markTurnComplete(turnId);
            setLoopState("idle");
          };

          await audio.play().catch(() => {
            stopSpeechSyncRaf();
            markTurnComplete(turnId);
            setLoopState("idle");
          });
        } else {
          setLoopState("idle");
        }
      } catch (err) {
        setLoopState("idle");
        toast.error(
          err instanceof Error ? err.message : "Could not process live voice turn."
        );
      }
    },
    [
      bookId,
      companionProfile.dbId,
      contextScope,
      currentSegmentId,
      liveTurns,
      markTurnComplete,
      spoilerUnlocked,
      stopSpeechSyncRaf,
    ]
  );

  const stopListeningAndSend = useCallback(() => {
    if (silenceRafRef.current !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(silenceRafRef.current);
      silenceRafRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
  }, []);

  const startListening = useCallback(async () => {
    const activeSessionId = activeSessionIdRef.current;
    if (!activeSessionId) return;

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      toast.error("Live microphone recording is not supported in this browser.");
      return;
    }

    onBeforeSpeak?.();
    setStoppedByCommand(false);
    stopSpeechSyncRaf();
    if (replyAudioRef.current) {
      replyAudioRef.current.pause();
      replyAudioRef.current = null;
    }
    if (activeTurnId) {
      markTurnComplete(activeTurnId);
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = pickRecordingMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        const blob = new Blob(chunks, { type: mimeType || "audio/webm" });
        if (mediaStreamRef.current) {
          for (const track of mediaStreamRef.current.getTracks()) {
            track.stop();
          }
          mediaStreamRef.current = null;
        }
        void submitRecordedTurn(blob, activeSessionId, mimeType);
      };

      recorder.start();
      setLoopState("listening");

      if (typeof AudioContext !== "undefined" && typeof requestAnimationFrame === "function") {
        try {
          const ctx = new AudioContext();
          audioContextRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 1024;
          source.connect(analyser);

          const dataArray = new Uint8Array(analyser.fftSize);
          let hasHeardSpeech = false;
          let silentSince: number | null = null;
          const startedAt = performance.now();

          const tick = () => {
            if (recorder.state !== "recording") return;
            analyser.getByteTimeDomainData(dataArray);
            let sumSq = 0;
            for (let i = 0; i < dataArray.length; i += 1) {
              const norm = (dataArray[i] - 128) / 128;
              sumSq += norm * norm;
            }
            const rms = Math.sqrt(sumSq / dataArray.length);
            const now = performance.now();

            if (rms > 0.025) {
              hasHeardSpeech = true;
              silentSince = null;
            } else if (hasHeardSpeech && now - startedAt > 900) {
              if (silentSince === null) {
                silentSince = now;
              } else if (now - silentSince > 1600) {
                stopListeningAndSend();
                return;
              }
            }

            if (now - startedAt > 25_000) {
              stopListeningAndSend();
              return;
            }

            silenceRafRef.current = requestAnimationFrame(tick);
          };
          silenceRafRef.current = requestAnimationFrame(tick);
        } catch {
          // Fallback seamlessly to manual "Send Now"
        }
      }
    } catch (err) {
      setLoopState("idle");
      toast.error(
        err instanceof Error ? err.message : "Microphone permission was denied."
      );
    }
  }, [
    activeTurnId,
    markTurnComplete,
    onBeforeSpeak,
    stopListeningAndSend,
    stopSpeechSyncRaf,
    submitRecordedTurn,
  ]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  const handleStartConversation = async () => {
    setIsStartingSession(true);
    setIsAutoScrollPaused(false);
    try {
      const started = await services.companion.startVoiceConversationSession({
        bookId,
        currentSegmentId:
          currentSegmentId && UUID_REGEX.test(currentSegmentId) ? currentSegmentId : undefined,
        spoilerPermission: spoilerUnlocked,
      });
      setSession(started);
      activeSessionIdRef.current = started.sessionId;
      setLiveTurns([]);
      setActiveTurnId(null);
      setSpeechProgress(0);
      await startListening();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not start live voice conversation."
      );
    } finally {
      setIsStartingSession(false);
    }
  };

  const handleEndConversation = () => {
    activeSessionIdRef.current = null;
    cleanupMediaAndAudio();
    setLoopState("idle");
    setSession(null);
    setLiveTurns([]);
    setActiveTurnId(null);
    setSpeechProgress(0);
    setIsAutoScrollPaused(false);
  };

  const resumeLiveAutoScroll = () => {
    setIsAutoScrollPaused(false);
    const el = transcriptViewportRef.current;
    if (el) {
      isProgrammaticScrollRef.current = true;
      el.scrollTop = el.scrollHeight;
      isProgrammaticScrollRef.current = false;
    }
  };

  if (!open) {
    return null;
  }

  const plans = accessInfo?.plans?.length ? accessInfo.plans : VOICE_CONVERSATION_PLANS_FALLBACK;
  const hasAccess = Boolean(accessInfo?.hasAccess);

  return (
    <section
      aria-label="Live Voice Conversation Mode"
      className="fixed right-4 top-[68px] z-30 flex max-h-[calc(100vh-146px)] w-[min(410px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl"
    >
      {/* Menu Header */}
      <div className="flex items-start justify-between gap-2 border-b border-border bg-background/85 px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-primary">
              <VoiceModeIcon size={17} />
            </span>
            <h2 className="font-serif text-lg font-medium text-foreground">
              Interactive Voice Mode
            </h2>
          </div>
          <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">
            {bookTitle} · Live Saaras + 105B + Bulbul
          </p>
        </div>

        <button
          type="button"
          aria-label="Close voice conversation menu"
          onClick={() => {
            handleEndConversation();
            onOpenChange(false);
          }}
          className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Menu Body */}
      <div className="flex min-h-0 flex-1 flex-col space-y-3.5 overflow-hidden px-4 py-3.5">
        {/* Paid Plans Card (compact once active session starts, prominent otherwise) */}
        {!session && (
          <div className="shrink-0 space-y-2.5 rounded-xl border border-border bg-background/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground">
                Conversation &amp; Interactive Reading Plans
              </span>
              {hasAccess ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-0.5 text-[10.5px] font-medium text-primary">
                  <CheckCircle2 className="h-3 w-3" /> Developer Access
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10.5px] font-medium text-amber-800 dark:text-amber-300">
                  <Lock className="h-3 w-3" /> Paid Mode
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-3">
              {plans.map((plan) => (
                <div
                  key={plan.code}
                  className="rounded-lg border border-border bg-card px-2.5 py-2 text-center"
                >
                  <p className="text-[11px] font-medium text-muted-foreground">{plan.label}</p>
                  <p className="mt-0.5 font-serif text-base font-semibold text-foreground">
                    ₹{plan.priceInr}
                  </p>
                </div>
              ))}
            </div>

            <p className="text-[11px] leading-relaxed text-muted-foreground">
              This live interactive voice &amp; reading conversation mode requires an active pass
              (₹200/month, ₹500/3 months, ₹2,000/year).
              {!hasAccess &&
                " Payment checkout (PayPal / UPI) is not active yet — currently open only to the authorised developer team."}
            </p>
          </div>
        )}

        {isLoadingAccess && (
          <div className="flex items-center justify-center gap-2 py-4 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            <span>Checking developer / subscription access...</span>
          </div>
        )}

        {accessError && (
          <p className="shrink-0 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {accessError}
          </p>
        )}

        {!isLoadingAccess && hasAccess && (
          <div className="flex min-h-0 flex-1 flex-col space-y-3">
            {/* Quick Mode Settings */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSpoilerUnlocked((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium transition-colors",
                    spoilerUnlocked
                      ? "border-border bg-background text-foreground"
                      : "border-primary/40 bg-primary/10 text-primary"
                  )}
                >
                  {spoilerUnlocked ? (
                    <>
                      <ShieldOff className="h-3 w-3" /> Spoilers Unlocked
                    </>
                  ) : (
                    <>
                      <Shield className="h-3 w-3" /> Spoiler-Safe
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setHandsFreeLoop((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium transition-colors",
                    handsFreeLoop
                      ? "border-primary/40 bg-secondary text-foreground"
                      : "border-border bg-background text-muted-foreground"
                  )}
                >
                  <Radio className="h-3 w-3" />
                  <span>{handsFreeLoop ? "Auto-Listen ON" : "Tap-to-Talk"}</span>
                </button>
              </div>

              <select
                aria-label="Voice context scope"
                value={contextScope}
                onChange={(e) => setContextScope(e.target.value as CompanionContextScope)}
                className="h-7 rounded-full border border-border bg-background px-2 text-[11px] font-medium text-foreground"
              >
                <option value="AUTO">Smart Context</option>
                <option value="CURRENT_PASSAGE">This Passage</option>
                <option value="READ_SUMMARY">Summary So Far</option>
                <option value="FULL_BOOK">Full Book</option>
              </select>
            </div>

            {!session ? (
              <Button
                type="button"
                disabled={isStartingSession}
                onClick={() => void handleStartConversation()}
                className="w-full rounded-full bg-primary text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
              >
                {isStartingSession ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    <span>Starting Live Voice Mode...</span>
                  </>
                ) : (
                  <>
                    <VoiceModeIcon size={17} className="mr-2" />
                    <span>Start Live Voice Conversation</span>
                  </>
                )}
              </Button>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col gap-3">
                {/* Real-time Scrollable ChatGPT-style Transcript Stream */}
                <div className="relative min-h-[150px] flex-1 overflow-hidden rounded-xl border border-border/80 bg-background/60">
                  <div
                    ref={transcriptViewportRef}
                    data-testid="voice-transcript-scroll"
                    onWheel={(e) => {
                      if (e.deltaY < 0) {
                        setIsAutoScrollPaused(true);
                      }
                    }}
                    onTouchStart={() => setIsAutoScrollPaused(true)}
                    onScroll={(e) => {
                      if (isProgrammaticScrollRef.current) return;
                      const el = e.currentTarget;
                      const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                      if (distFromBottom > 24) {
                        setIsAutoScrollPaused(true);
                      } else if (distFromBottom <= 8) {
                        setIsAutoScrollPaused(false);
                      }
                    }}
                    className="h-full max-h-[240px] space-y-3 overflow-y-auto px-3.5 py-3 text-xs"
                  >
                    {liveTurns.length === 0 && (
                      <p className="py-6 text-center text-muted-foreground">
                        Speak naturally about what you are reading. Spoken replies appear word by
                        word as {companionProfile.name} speaks.
                      </p>
                    )}

                    {liveTurns.map((turn) => {
                      const isActive = activeTurnId === turn.id;
                      const wordProgress = isActive ? speechProgress : turn.isComplete ? 1 : 0;
                      return (
                        <div key={turn.id} className="space-y-1.5">
                          <div className="flex justify-end">
                            <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-secondary px-3 py-1.5 text-foreground">
                              {turn.userText}
                            </div>
                          </div>
                          <div className="flex justify-start">
                            <div className="max-w-[92%] rounded-2xl rounded-bl-sm border border-border bg-card px-3 py-2 leading-relaxed">
                              <p className="mb-0.5 text-[10px] font-medium uppercase tracking-wide text-primary">
                                {turn.narratorName}
                              </p>
                              <p className="text-[12.5px]">
                                <SynchronizedSpokenText
                                  text={turn.assistantText}
                                  progress={wordProgress}
                                  isComplete={turn.isComplete}
                                />
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {loopState === "listening" && (
                      <div className="flex justify-end">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-[11px] font-medium text-primary">
                          <Mic className="h-3 w-3 animate-pulse" />
                          <span>Listening live...</span>
                        </span>
                      </div>
                    )}

                    {loopState === "processing" && (
                      <div className="flex justify-start">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-[11px] text-muted-foreground">
                          <Loader2 className="h-3 w-3 animate-spin text-primary" />
                          <span>Understanding speech &amp; thinking...</span>
                        </span>
                      </div>
                    )}
                  </div>

                  {isAutoScrollPaused && (
                    <button
                      type="button"
                      onClick={resumeLiveAutoScroll}
                      className="absolute bottom-2 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full border border-primary/40 bg-card/95 px-3 py-1 text-[11px] font-medium text-primary shadow-md backdrop-blur-sm hover:bg-secondary"
                    >
                      <ArrowDown className="h-3 w-3" />
                      <span>Follow live voice</span>
                    </button>
                  )}
                </div>

                {/* Live ChatGPT-Style Acoustic Orb & Controls */}
                <div className="flex shrink-0 flex-col items-center gap-2 rounded-xl border border-border bg-background/60 px-4 py-3 text-center">
                  <VoiceOrbVisualizer state={loopState} />

                  <p className="text-xs font-medium text-foreground">
                    {loopState === "listening"
                      ? "Listening... speak naturally"
                      : loopState === "processing"
                        ? "Saaras -> 105B -> Bulbul preparing voice..."
                        : loopState === "speaking"
                          ? `Speaking aloud as ${companionProfile.name}`
                          : stoppedByCommand
                            ? "Voice paused by your command · Press Speak to resume"
                            : "Ready for your voice question"}
                  </p>

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {loopState === "listening" ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={stopListeningAndSend}
                        className="rounded-full bg-primary text-xs text-primary-foreground"
                      >
                        <Square className="mr-1.5 h-3 w-3 fill-current" />
                        <span>Send Now</span>
                      </Button>
                    ) : loopState === "idle" ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void startListening()}
                        className="rounded-full bg-primary text-xs text-primary-foreground"
                      >
                        <VoiceModeIcon size={15} className="mr-1.5" />
                        <span>Speak Next Question</span>
                      </Button>
                    ) : loopState === "speaking" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          stopSpeechSyncRaf();
                          if (replyAudioRef.current) {
                            replyAudioRef.current.pause();
                            replyAudioRef.current = null;
                          }
                          if (activeTurnId) {
                            markTurnComplete(activeTurnId);
                          }
                          setLoopState("idle");
                        }}
                        className="rounded-full text-xs"
                      >
                        <MicOff className="mr-1.5 h-3.5 w-3.5" />
                        <span>Interrupt Speech</span>
                      </Button>
                    ) : null}

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleEndConversation}
                      className="rounded-full text-xs text-destructive hover:bg-destructive/10"
                    >
                      <PhoneOff className="mr-1.5 h-3.5 w-3.5" />
                      <span>End</span>
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
