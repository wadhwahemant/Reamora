"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { services } from "@/services";
import { useSettingHistoryStore } from "@/stores/setting-history.store";
import type { PlayerActionContext } from "../lib/player-action-registry";
import {
  executeRegisteredPlayerAction,
  undoSettingChange,
} from "../lib/player-action-registry";
import { READER_BACKGROUNDS } from "../config/reader-appearance";
import { READER_FONT_OPTIONS } from "../config/reader-typography";

export type VoiceControlPhase =
  | "IDLE"
  | "REQUESTING"
  | "LISTENING"
  | "PROCESSING"
  | "EXECUTING"
  | "COMPANION"
  | "SUCCESS"
  | "CLARIFICATION"
  | "PERMISSION_DENIED"
  | "ERROR";

export type MicPermissionState =
  | "unknown"
  | "prompt"
  | "granted"
  | "denied"
  | "dismissed"
  | "unavailable"
  | "insecure";

export type MobileBrowserPlatform = "android-chrome" | "ios-safari" | "other";

export function detectMobileBrowserPlatform(): MobileBrowserPlatform {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios-safari";
  if (/Android/i.test(ua)) return "android-chrome";
  return "other";
}

interface UseGlobalVoiceControlOptions {
  bookId: string;
  bookTitle: string;
  actionContext: PlayerActionContext;
  beginInteraction: (key: string) => void;
  endInteraction: (key: string, options?: { keepPaused?: boolean }) => void;
}

export function useGlobalVoiceControl({
  bookId,
  bookTitle,
  actionContext,
  beginInteraction,
  endInteraction,
}: UseGlobalVoiceControlOptions) {
  const [phase, setPhase] = useState<VoiceControlPhase>("IDLE");
  const [statusMessage, setStatusMessage] = useState("Hold CAPS LOCK to control your book.");
  const [transcript, setTranscript] = useState("");
  const [showOnboardingHint, setShowOnboardingHint] = useState(true);
  const [permissionState, setPermissionState] = useState<MicPermissionState>("unknown");
  const [platform] = useState<MobileBrowserPlatform>(() => detectMobileBrowserPlatform());
  const [canUndoLastChange, setCanUndoLastChange] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const cancelledRef = useRef(false);
  const isStartingRef = useRef(false);
  const releasedDuringStartRef = useRef(false);
  const phaseRef = useRef<VoiceControlPhase>("IDLE");
  const mountedRef = useRef(true);
  const resetTimerRef = useRef<number | null>(null);
  const ctxRef = useRef(actionContext);
  useEffect(() => {
    ctxRef.current = actionContext;
  }, [actionContext]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    mountedRef.current = true;
    const hintTimer = window.setTimeout(() => {
      if (mountedRef.current) setShowOnboardingHint(false);
    }, 3000);
    return () => {
      mountedRef.current = false;
      window.clearTimeout(hintTimer);
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
      if (mediaStreamRef.current) {
        for (const t of mediaStreamRef.current.getTracks()) t.stop();
      }
    };
  }, []);

  const scheduleIdleReset = useCallback((ms = 2800) => {
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    resetTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setPhase("IDLE");
        setStatusMessage("Hold CAPS LOCK to control your book.");
      }
    }, ms);
  }, []);

  const stopTracks = useCallback(() => {
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
  }, []);

  const processTranscript = useCallback(
    async (spokenText: string) => {
      const ctx = ctxRef.current;
      const activeSeg = ctx.segments[ctx.currentSegmentIndex];
      const currentNarrator = ctx.narrators.find((n) => n.id === ctx.narratorId);

      setTranscript(spokenText);
      setStatusMessage("Understanding...");

      try {
        const interpreted = await services.companion.interpretVoiceCommand({
          transcript: spokenText,
          bookId,
          bookTitle,
          currentChapter: activeSeg?.sectionTitle,
          currentSegmentIndex: ctx.currentSegmentIndex,
          totalSegments: ctx.segments.length,
          isPlaying: ctx.isPlaying,
          volume: ctx.volume,
          playbackSpeed: ctx.playbackSpeed,
          currentNarratorName: currentNarrator?.name,
          availableNarrators: ctx.narrators.map((n) => ({
            id: n.id,
            name: n.name,
            languageCode: n.languageCode,
          })),
          availableFonts: READER_FONT_OPTIONS.map((f) => ({ id: f.id, label: f.label })),
          availableThemes: READER_BACKGROUNDS.map((b) => ({ id: b.id, name: b.name })),
          currentFont: ctx.readerAppearance.fontFamily,
          currentFontSize: ctx.readerAppearance.bodySizePx,
          currentPageWarmth: ctx.readerAppearance.pageWarmth,
          recentSettingChanges: useSettingHistoryStore.getState().getRecentSummary(),
        });

        if (!mountedRef.current) return;

        setPhase("EXECUTING");
        setStatusMessage(interpreted.feedbackText);

        const executed = await executeRegisteredPlayerAction(
          interpreted.actionName,
          interpreted.args,
          ctxRef.current,
          interpreted.question,
          interpreted.clarificationPrompt
        );

        if (!mountedRef.current) return;

        if (executed.status === "COMPANION") {
          setPhase("COMPANION");
          setStatusMessage(executed.feedback);
          endInteraction("voice-control", { keepPaused: true });
          scheduleIdleReset(3500);
          return;
        }

        if (executed.status === "CLARIFICATION") {
          setPhase("CLARIFICATION");
          setStatusMessage(executed.feedback);
          endInteraction("voice-control", { keepPaused: false });
          return;
        }

        if (executed.status === "ERROR") {
          setPhase("ERROR");
          setStatusMessage(executed.feedback);
          endInteraction("voice-control", { keepPaused: false });
          return;
        }

        setPhase("SUCCESS");
        setStatusMessage(executed.feedback);
        const undoable = Boolean(executed.undoEntryId);
        setCanUndoLastChange(undoable);
        if (undoable) {
          toast.success(executed.feedback, {
            action: {
              label: "Undo",
              onClick: () => {
                const res = undoSettingChange(ctxRef.current, "latest");
                if (res.ok && mountedRef.current) {
                  setCanUndoLastChange(useSettingHistoryStore.getState().entries.length > 0);
                  setStatusMessage(res.feedback);
                  toast.success(res.feedback);
                }
              },
            },
          });
        }
        endInteraction("voice-control", { keepPaused: Boolean(executed.keepPaused) });
        scheduleIdleReset(undoable ? 4000 : 2500);
      } catch (err) {
        if (!mountedRef.current) return;
        setPhase("ERROR");
        setStatusMessage(
          err instanceof Error ? err.message : "Could not process voice command."
        );
        endInteraction("voice-control", { keepPaused: false });
      }
    },
    [bookId, bookTitle, endInteraction, scheduleIdleReset]
  );

  const startHoldToTalk = useCallback(async () => {
    if (
      isStartingRef.current ||
      phaseRef.current === "REQUESTING" ||
      phaseRef.current === "LISTENING" ||
      phaseRef.current === "PROCESSING"
    ) {
      return;
    }
    if (resetTimerRef.current) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }

    isStartingRef.current = true;
    releasedDuringStartRef.current = false;
    cancelledRef.current = false;
    setShowOnboardingHint(false);

    if (typeof window !== "undefined" && window.isSecureContext === false) {
      isStartingRef.current = false;
      setPermissionState("insecure");
      setPhase("PERMISSION_DENIED");
      setStatusMessage(
        "Microphone access requires a secure HTTPS connection (localhost is an exception)."
      );
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      isStartingRef.current = false;
      setPermissionState("unavailable");
      setPhase("PERMISSION_DENIED");
      setStatusMessage("Microphone recording is not supported in this browser.");
      return;
    }

    beginInteraction("voice-control");
    setPhase("REQUESTING");
    setStatusMessage("Requesting microphone access...");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      isStartingRef.current = false;

      const tracks =
        typeof stream.getAudioTracks === "function"
          ? stream.getAudioTracks()
          : stream.getTracks();
      const hasLiveAudio = tracks.some(
        (t) => (t as MediaStreamTrack).readyState !== "ended"
      );
      if (!hasLiveAudio) {
        for (const t of stream.getTracks()) t.stop();
        throw new Error("No active microphone audio stream was acquired.");
      }

      setPermissionState("granted");

      if (!mountedRef.current || cancelledRef.current || releasedDuringStartRef.current) {
        for (const t of stream.getTracks()) t.stop();
        if (mountedRef.current) {
          setPhase("IDLE");
          setStatusMessage("Hold CAPS LOCK or tap mic to control your book.");
          endInteraction("voice-control", { keepPaused: false });
        }
        return;
      }

      mediaStreamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      for (const track of tracks) {
        if (typeof (track as MediaStreamTrack).addEventListener === "function") {
          (track as MediaStreamTrack).addEventListener(
            "ended",
            () => {
              if (recorder.state !== "inactive") {
                recorder.stop();
              } else {
                stopTracks();
                if (mountedRef.current && phaseRef.current === "LISTENING") {
                  setPhase("IDLE");
                  setStatusMessage("Microphone disconnected. Tap to speak again.");
                  endInteraction("voice-control", { keepPaused: false });
                }
              }
            },
            { once: true }
          );
        }
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        stopTracks();
        if (!mountedRef.current) return;

        if (cancelledRef.current) {
          chunksRef.current = [];
          setPhase("IDLE");
          setStatusMessage("Hold CAPS LOCK or tap mic to control your book.");
          endInteraction("voice-control", { keepPaused: false });
          return;
        }

        const mime = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mime });
        chunksRef.current = [];

        if (blob.size === 0) {
          setPhase("ERROR");
          setStatusMessage("Recording was empty. Speak clearly and try again.");
          endInteraction("voice-control", { keepPaused: false });
          return;
        }

        const fileName = mime.includes("mp4")
          ? "voice-command.m4a"
          : mime.includes("ogg")
            ? "voice-command.ogg"
            : mime.includes("wav")
              ? "voice-command.wav"
              : "voice-command.webm";

        setPhase("PROCESSING");
        setStatusMessage("Transcribing...");

        void services.companion
          .transcribeSpeech(blob, {
            languageCode: "en-IN",
            fileName,
          })
          .then(async (res) => {
            if (!mountedRef.current) return;
            const spoken = res.transcript?.trim() ?? "";
            if (!spoken) {
              setPhase("ERROR");
              setStatusMessage("No speech detected. Please try again.");
              endInteraction("voice-control", { keepPaused: false });
              return;
            }
            await processTranscript(spoken);
          })
          .catch((err) => {
            if (!mountedRef.current) return;
            setPhase("ERROR");
            setStatusMessage(
              err instanceof Error ? err.message : "Speech transcription failed."
            );
            endInteraction("voice-control", { keepPaused: false });
          });
      };

      recorder.start();
      setPhase("LISTENING");
      setStatusMessage("Listening...");
    } catch (err) {
      isStartingRef.current = false;
      stopTracks();
      const errName = (err as { name?: string } | null)?.name;
      const denied =
        errName === "NotAllowedError" || errName === "PermissionDeniedError";
      if (denied) {
        let nextPerm: MicPermissionState = "unknown";
        try {
          const permStatus = await navigator.permissions?.query?.({
            name: "microphone" as PermissionName,
          });
          if (permStatus?.state === "prompt") {
            nextPerm = "dismissed";
          } else if (permStatus?.state === "denied") {
            nextPerm = "denied";
          } else if (permStatus?.state === "granted") {
            nextPerm = "granted";
          }
        } catch {
          // Safari and some browsers do not support permissions.query({ name: "microphone" })
          nextPerm = "unknown";
        }
        if (mountedRef.current) {
          setPermissionState(nextPerm);
          setPhase("PERMISSION_DENIED");
          setStatusMessage(
            nextPerm === "denied"
              ? "Microphone access is blocked in browser settings."
              : "Reamora needs microphone access to listen to your voice commands."
          );
        }
      } else {
        if (mountedRef.current) {
          setPermissionState("unavailable");
          setPhase("ERROR");
          setStatusMessage(
            err instanceof Error ? err.message : "Could not access microphone."
          );
        }
      }
      endInteraction("voice-control", { keepPaused: false });
    }
  }, [beginInteraction, endInteraction, stopTracks, processTranscript]);

  useEffect(() => {
    if (phase !== "PERMISSION_DENIED") return;
    if (typeof navigator === "undefined" || !navigator.permissions?.query) return;

    const checkPermissionOnReturn = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const permStatus = await navigator.permissions.query({
          name: "microphone" as PermissionName,
        });
        if (mountedRef.current && permStatus.state === "granted") {
          setPermissionState("granted");
          setPhase("IDLE");
          setStatusMessage("Microphone enabled. Tap to speak.");
        }
      } catch {
        // Ignore unsupported permissions query
      }
    };

    window.addEventListener("focus", checkPermissionOnReturn);
    document.addEventListener("visibilitychange", checkPermissionOnReturn);
    return () => {
      window.removeEventListener("focus", checkPermissionOnReturn);
      document.removeEventListener("visibilitychange", checkPermissionOnReturn);
    };
  }, [phase]);

  const stopHoldToTalk = useCallback(() => {
    if (isStartingRef.current) {
      releasedDuringStartRef.current = true;
      return;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else if (phaseRef.current === "LISTENING") {
      stopTracks();
      setPhase("IDLE");
      endInteraction("voice-control", { keepPaused: false });
    }
  }, [stopTracks, endInteraction]);

  const cancelVoiceControl = useCallback(() => {
    cancelledRef.current = true;
    if (isStartingRef.current) {
      return;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      stopTracks();
      setPhase("IDLE");
      setStatusMessage("Hold CAPS LOCK or tap mic to control your book.");
      endInteraction("voice-control", { keepPaused: false });
    }
  }, [stopTracks, endInteraction]);

  const retryLastTranscript = useCallback(() => {
    if (phaseRef.current === "PERMISSION_DENIED") {
      void startHoldToTalk();
      return;
    }
    if (transcript.trim()) {
      beginInteraction("voice-control");
      setPhase("PROCESSING");
      void processTranscript(transcript);
    } else {
      setPhase("IDLE");
      setStatusMessage("Hold CAPS LOCK to control your book.");
    }
  }, [transcript, beginInteraction, processTranscript, startHoldToTalk]);

  const undoLastSettingChange = useCallback(() => {
    const res = undoSettingChange(ctxRef.current, "latest");
    if (!mountedRef.current) return;
    if (res.ok) {
      setPhase("SUCCESS");
      setStatusMessage(res.feedback);
      setCanUndoLastChange(useSettingHistoryStore.getState().entries.length > 0);
      toast.success(res.feedback);
      scheduleIdleReset(2500);
    } else {
      setPhase("CLARIFICATION");
      setStatusMessage(res.feedback);
    }
  }, [scheduleIdleReset]);

  return {
    phase,
    statusMessage,
    transcript,
    showOnboardingHint,
    permissionState,
    platform,
    canUndo: canUndoLastChange,
    startHoldToTalk,
    stopHoldToTalk,
    cancelVoiceControl,
    retryLastTranscript,
    undoLastSettingChange,
  };
}
