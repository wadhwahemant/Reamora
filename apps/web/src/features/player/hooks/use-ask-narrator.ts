"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { getNarratorProfileById } from "@/features/narrators";
import { useVoiceDictation } from "@/hooks/use-voice-dictation";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { services } from "@/services";
import type { ApiSpoilerShieldInfo } from "@/services/rest/companion.rest";
import { useLibraryStore, useSettingsStore } from "@/stores";

export interface NarratorExchange {
  id: string;
  role: "user" | "narrator";
  content: string;
  audioUrl?: string | null;
  createdAt: string;
}

interface UseAskNarratorOptions {
  bookId: string;
  segments: BookNarrationSegment[];
  currentSegmentIndex: number;
  narratorId: string;
  targetLanguage?: string | null;
  onBeforePlayAnswer: () => void;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function useAskNarrator({
  bookId,
  segments,
  currentSegmentIndex,
  narratorId,
  targetLanguage,
  onBeforePlayAnswer,
}: UseAskNarratorOptions) {
  const narratorProfile = getNarratorProfileById(narratorId);

  const thread = useLibraryStore((s) => s.companionThreads[bookId]);
  const setCompanionConversationId = useLibraryStore((s) => s.setCompanionConversationId);
  const setCompanionSpoilerProtection = useLibraryStore((s) => s.setCompanionSpoilerProtection);
  const playbackSpeed = useSettingsStore((s) => s.narrationSpeed);
  const volume = useSettingsStore((s) => s.volume);
  const isMuted = useSettingsStore((s) => s.isMuted);

  const conversationId = thread?.conversationId;
  const spoilerProtectionEnabled = thread?.spoilerProtectionEnabled ?? true;

  const [exchanges, setExchanges] = useState<NarratorExchange[]>([]);
  const [questionDraft, setQuestionDraft] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);
  const [spoilerMeta, setSpoilerMeta] = useState<ApiSpoilerShieldInfo | null>(null);

  // Voice recording (Saaras) state via shared dictation hook
  const {
    isRecording,
    isTranscribing,
    voiceError,
    clearVoiceError,
    startRecording,
    stopRecording,
    cancelRecording,
  } = useVoiceDictation({
    languageCode: narratorProfile.languageCode || "unknown",
    fileName: "narrator-question.webm",
    onTranscript: (transcript) => {
      // Place transcript in draft for user review/editing (never auto-submit)
      setQuestionDraft((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
    },
  });

  // Spoken answer (Bulbul) playback state
  const answerAudioRef = useRef<HTMLAudioElement | null>(null);
  const [playingAnswerId, setPlayingAnswerId] = useState<string | null>(null);
  const [isAnswerPaused, setIsAnswerPaused] = useState(false);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  // Keep active Ask Your Narrator spoken answer synchronized with global speed and volume
  useEffect(() => {
    const audio = answerAudioRef.current;
    if (!audio) return;
    audio.playbackRate = Number.isFinite(playbackSpeed) ? playbackSpeed : 1.0;
    audio.volume = isMuted ? 0 : Math.min(1, Math.max(0, volume));
  }, [playbackSpeed, volume, isMuted]);

  const stopAnswerAudio = useCallback(() => {
    const audio = answerAudioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
      answerAudioRef.current = null;
    }
    setPlayingAnswerId(null);
    setIsAnswerPaused(false);
  }, []);

  const playAnswerAudio = useCallback(
    async (exchange: NarratorExchange, forceReplay = false) => {
      // Ensure audiobook narration is paused before playing any narrator answer
      onBeforePlayAnswer();

      if (playingAnswerId === exchange.id && answerAudioRef.current && !forceReplay) {
        if (isAnswerPaused) {
          try {
            await answerAudioRef.current.play();
            setIsAnswerPaused(false);
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Could not resume audio.");
          }
        } else {
          answerAudioRef.current.pause();
          setIsAnswerPaused(true);
        }
        return;
      }

      stopAnswerAudio();

      let audioUrl = exchange.audioUrl ?? null;
      if (!audioUrl) {
        setLoadingAudioId(exchange.id);
        try {
          const res = await services.companion.speakWithCompanionVoice(
            narratorProfile.dbId,
            exchange.content
          );
          audioUrl = res.audioUrl;
          setExchanges((prev) =>
            prev.map((item) => (item.id === exchange.id ? { ...item, audioUrl } : item))
          );
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : "Could not generate narrator voice; text answer remains available.";
          toast.info(msg);
          return;
        } finally {
          if (mountedRef.current) setLoadingAudioId(null);
        }
      }

      if (!audioUrl || !mountedRef.current) return;

      const audio = new Audio(audioUrl);
      audio.playbackRate = Number.isFinite(playbackSpeed) ? playbackSpeed : 1.0;
      audio.volume = isMuted ? 0 : Math.min(1, Math.max(0, volume));
      answerAudioRef.current = audio;
      setPlayingAnswerId(exchange.id);
      setIsAnswerPaused(false);

      audio.onended = () => {
        if (answerAudioRef.current === audio) {
          setPlayingAnswerId(null);
          setIsAnswerPaused(false);
          answerAudioRef.current = null;
        }
      };
      audio.onerror = () => {
        if (answerAudioRef.current === audio) {
          setPlayingAnswerId(null);
          setIsAnswerPaused(false);
          answerAudioRef.current = null;
        }
        toast.info("Audio playback failed; text answer remains available.");
      };

      try {
        await audio.play();
      } catch (err) {
        setPlayingAnswerId(null);
        setIsAnswerPaused(false);
        toast.info(err instanceof Error ? err.message : "Audio playback blocked by browser.");
      }
    },
    [
      onBeforePlayAnswer,
      playingAnswerId,
      isAnswerPaused,
      stopAnswerAudio,
      narratorProfile.dbId,
      playbackSpeed,
      isMuted,
      volume,
    ]
  );

  const askQuestion = useCallback(
    async (rawQuestion: string, appendUserMessage = true) => {
      const question = rawQuestion.trim();
      if (!question || isStreaming) return;

      streamAbortRef.current?.abort();
      const controller = new AbortController();
      streamAbortRef.current = controller;

      setErrorMessage(null);
      setLastFailedQuestion(null);
      setIsStreaming(true);
      setStreamingContent("");

      const userExchange: NarratorExchange = {
        id: `ask-u-${Date.now()}`,
        role: "user",
        content: question,
        createdAt: new Date().toISOString(),
      };

      if (appendUserMessage) {
        setExchanges((prev) => [...prev, userExchange]);
        setQuestionDraft("");
      }

      try {
        let convId = conversationId;
        if (!convId) {
          const created = await services.companion.createConversation(bookId, {
            title: "Ask Your Narrator",
            spoilerPermission: !spoilerProtectionEnabled,
          });
          convId = created.id;
          setCompanionConversationId(bookId, convId);
        }

        const activeSeg = segments[currentSegmentIndex];
        const currentSegUuid =
          activeSeg?.id && UUID_REGEX.test(activeSeg.id) ? activeSeg.id : undefined;

        let accumulated = "";
        const streamed = await services.companion.streamMessage({
          conversationId: convId,
          content: question,
          inputType: "TEXT",
          responseMode: "TEXT",
          contextScope: "AUTO",
          interactionMode: "NARRATOR_ASK",
          narratorId: narratorProfile.dbId,
          currentSegmentId: currentSegUuid,
          ...(targetLanguage ? { targetLanguage } : {}),
          signal: controller.signal,
          onMeta: (meta) => {
            setSpoilerMeta(meta.spoilerShield);
          },
          onToken: (delta) => {
            accumulated += delta;
            setStreamingContent(accumulated);
          },
        });

        const narratorExchange: NarratorExchange = {
          id: streamed.assistantMessage.id,
          role: "narrator",
          content: streamed.assistantMessage.content,
          audioUrl: streamed.assistantMessage.audioUrl ?? null,
          createdAt: streamed.assistantMessage.createdAt,
        };

        setExchanges((prev) => [...prev, narratorExchange]);
        setStreamingContent("");
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        const msg =
          err instanceof Error ? err.message : "Could not reach your narrator right now.";
        setErrorMessage(msg);
        setLastFailedQuestion(question);
      } finally {
        if (mountedRef.current) {
          setIsStreaming(false);
        }
      }
    },
    [
      isStreaming,
      conversationId,
      bookId,
      spoilerProtectionEnabled,
      setCompanionConversationId,
      segments,
      currentSegmentIndex,
      narratorProfile.dbId,
    ]
  );

  const retryLastQuestion = useCallback(() => {
    if (lastFailedQuestion) {
      void askQuestion(lastFailedQuestion, false);
    }
  }, [lastFailedQuestion, askQuestion]);

  const toggleSpoilerProtection = useCallback(async () => {
    const nextProtection = !spoilerProtectionEnabled;
    setCompanionSpoilerProtection(bookId, nextProtection);
    if (conversationId && UUID_REGEX.test(conversationId)) {
      await services.companion
        .updateSpoilerPermission(conversationId, !nextProtection)
        .catch(() => undefined);
    }
  }, [bookId, conversationId, setCompanionSpoilerProtection, spoilerProtectionEnabled]);

  const clearSession = useCallback(() => {
    streamAbortRef.current?.abort();
    stopAnswerAudio();
    setExchanges([]);
    setStreamingContent("");
    setErrorMessage(null);
    setLastFailedQuestion(null);
    clearVoiceError();
  }, [stopAnswerAudio, clearVoiceError]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      streamAbortRef.current?.abort();
      cancelRecording();
      stopAnswerAudio();
    };
  }, [cancelRecording, stopAnswerAudio]);

  return {
    narratorName: narratorProfile.name,
    exchanges,
    questionDraft,
    setQuestionDraft,
    isStreaming,
    streamingContent,
    errorMessage,
    lastFailedQuestion,
    spoilerProtectionEnabled,
    spoilerMeta,
    isRecording,
    isTranscribing,
    voiceError,
    playingAnswerId,
    isAnswerPaused,
    loadingAudioId,
    askQuestion,
    retryLastQuestion,
    startRecording,
    stopRecording,
    cancelRecording,
    playAnswerAudio,
    stopAnswerAudio,
    toggleSpoilerProtection,
    clearSession,
  };
}
