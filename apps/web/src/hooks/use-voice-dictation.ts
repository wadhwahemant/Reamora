"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { services } from "@/services";

interface UseVoiceDictationOptions {
  /** Preferred BCP-47 language code or "unknown" for automatic speech detection. */
  languageCode?: string | null;
  /** Audio filename hint submitted with the multipart transcription request. */
  fileName?: string;
  /** Optional hook called before starting recording (e.g. pause active voice playback). */
  onBeforeRecord?: () => void;
  /** Called with non-empty trimmed transcript text after transcription completes. */
  onTranscript: (transcript: string) => void;
}

/**
 * Shared microphone recording + Sarvam Saaras speech-to-text dictation hook.
 */
export function useVoiceDictation({
  languageCode = "unknown",
  fileName = "voice-question.webm",
  onBeforeRecord,
  onTranscript,
}: UseVoiceDictationOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const cancelledRecordingRef = useRef(false);
  const mountedRef = useRef(true);

  const onTranscriptRef = useRef(onTranscript);
  const onBeforeRecordRef = useRef(onBeforeRecord);
  const languageCodeRef = useRef(languageCode);
  const fileNameRef = useRef(fileName);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
    onBeforeRecordRef.current = onBeforeRecord;
    languageCodeRef.current = languageCode;
    fileNameRef.current = fileName;
  }, [onTranscript, onBeforeRecord, languageCode, fileName]);

  const stopStreamTracks = useCallback(() => {
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
  }, []);

  const cancelRecording = useCallback(() => {
    cancelledRecordingRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    stopStreamTracks();
    if (mountedRef.current) {
      setIsRecording(false);
    }
  }, [stopStreamTracks]);

  const clearVoiceError = useCallback(() => {
    setVoiceError(null);
  }, []);

  const startRecording = useCallback(async () => {
    if (isRecording || isTranscribing) return;
    setVoiceError(null);
    onBeforeRecordRef.current?.();

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      const msg = "Microphone recording is not supported in this browser.";
      setVoiceError(msg);
      toast.error(msg);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        return;
      }

      mediaStreamRef.current = stream;
      recordedChunksRef.current = [];
      cancelledRecordingRef.current = false;

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        stopStreamTracks();
        if (!mountedRef.current) return;
        setIsRecording(false);

        if (cancelledRecordingRef.current) {
          recordedChunksRef.current = [];
          return;
        }

        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        recordedChunksRef.current = [];

        if (blob.size === 0) {
          const msg = "Recording was empty. Please speak clearly and try again.";
          setVoiceError(msg);
          toast.info(msg);
          return;
        }

        setIsTranscribing(true);
        void services.companion
          .transcribeSpeech(blob, {
            languageCode: languageCodeRef.current || "unknown",
            fileName: fileNameRef.current || "voice-question.webm",
          })
          .then((res) => {
            if (!mountedRef.current) return;
            const transcript = res.transcript?.trim() ?? "";
            if (!transcript) {
              const msg = "No speech was detected. Please try again or type your question.";
              setVoiceError(msg);
              toast.info(msg);
              return;
            }
            onTranscriptRef.current(transcript);
          })
          .catch((err) => {
            if (!mountedRef.current) return;
            const msg =
              err instanceof Error ? err.message : "Could not transcribe voice question.";
            setVoiceError(msg);
            toast.error(msg);
          })
          .finally(() => {
            if (mountedRef.current) setIsTranscribing(false);
          });
      };

      recorder.start();
      setIsRecording(true);
    } catch (err) {
      stopStreamTracks();
      if (!mountedRef.current) return;
      const isDenied =
        err instanceof DOMException &&
        (err.name === "NotAllowedError" || err.name === "PermissionDeniedError");
      const msg = isDenied
        ? "Microphone permission was denied. You can still type your question below."
        : err instanceof Error
          ? err.message
          : "Could not access microphone.";
      setVoiceError(msg);
      toast.error(msg);
    }
  }, [isRecording, isTranscribing, stopStreamTracks]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelRecording();
    };
  }, [cancelRecording]);

  return {
    isRecording,
    isTranscribing,
    voiceError,
    clearVoiceError,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
