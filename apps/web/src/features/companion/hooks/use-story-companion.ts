"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { getNarratorProfileById } from "@/features/narrators";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { services } from "@/services";
import type {
  ApiSpoilerShieldInfo,
  CompanionContextScope,
  ReaderHelpAction,
} from "@/services/rest/companion.rest";
import {
  type StoredCompanionMessage,
  useLibraryStore,
  useSettingsStore,
} from "@/stores";

interface UseStoryCompanionOptions {
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  segments: BookNarrationSegment[];
  currentSegmentIndex: number;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function useStoryCompanion({
  bookId,
  segments,
  currentSegmentIndex,
}: UseStoryCompanionOptions) {
  const abortRef = useRef<AbortController | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);
  const [lastFailedHelp, setLastFailedHelp] = useState<{
    helpAction?: ReaderHelpAction;
    targetText?: string;
    scopeOverride?: CompanionContextScope;
  } | null>(null);
  const [spoilerMeta, setSpoilerMeta] = useState<ApiSpoilerShieldInfo | null>(null);
  const [contextScope, setContextScope] = useState<CompanionContextScope>("AUTO");
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [loadingAudioMessageId, setLoadingAudioMessageId] = useState<string | null>(null);

  const thread = useLibraryStore((s) => s.companionThreads[bookId]);
  const furthestSegmentIndex = useLibraryStore(
    (s) => s.readingPositions[bookId]?.furthestSegmentIndex ?? currentSegmentIndex
  );
  const setCompanionConversationId = useLibraryStore((s) => s.setCompanionConversationId);
  const setCompanionMessages = useLibraryStore((s) => s.setCompanionMessages);
  const setCompanionSpoilerProtection = useLibraryStore(
    (s) => s.setCompanionSpoilerProtection
  );
  const clearCompanionThread = useLibraryStore((s) => s.clearCompanionThread);

  const companionVoiceId = useSettingsStore((s) => s.companionVoiceId);
  const companionVoiceEnabled = useSettingsStore((s) => s.companionVoiceEnabled);
  const companionVoiceProfile = useMemo(
    () => getNarratorProfileById(companionVoiceId),
    [companionVoiceId]
  );

  const messages = useMemo(() => thread?.messages ?? [], [thread?.messages]);
  const spoilerProtectionEnabled = thread?.spoilerProtectionEnabled ?? true;
  const conversationId = thread?.conversationId;

  // Load persisted backend conversation thread on mount if available
  useEffect(() => {
    let active = true;
    if (!bookId || !UUID_REGEX.test(bookId)) return;

    void (async () => {
      try {
        const conversations = await services.companion.listConversations(bookId);
        if (!active || conversations.length === 0) return;

        const targetConv = conversations[0];
        setCompanionConversationId(bookId, targetConv.id);
        setCompanionSpoilerProtection(bookId, !targetConv.spoilerPermission);

        const apiMessages = await services.companion.getMessages(targetConv.id);
        if (!active) return;

        setCompanionMessages(
          bookId,
          apiMessages.map((m) => ({
            id: m.id,
            role: m.role === "USER" ? "user" : "assistant",
            content: m.content,
            audioUrl: m.audioUrl ?? null,
            createdAt: m.createdAt,
          }))
        );
      } catch {
        // Ignore if not loaded yet or unauthenticated
      }
    })();

    return () => {
      active = false;
    };
  }, [bookId, setCompanionConversationId, setCompanionMessages, setCompanionSpoilerProtection]);

  const stopVoicePlayback = useCallback(() => {
    if (voiceAudioRef.current) {
      voiceAudioRef.current.onended = null;
      voiceAudioRef.current.onerror = null;
      voiceAudioRef.current.pause();
      voiceAudioRef.current.currentTime = 0;
      voiceAudioRef.current = null;
    }
    setPlayingMessageId(null);
  }, []);

  useEffect(() => {
    return () => {
      if (voiceAudioRef.current) {
        voiceAudioRef.current.onended = null;
        voiceAudioRef.current.onerror = null;
        voiceAudioRef.current.pause();
        voiceAudioRef.current.currentTime = 0;
        voiceAudioRef.current = null;
      }
    };
  }, [bookId]);

  const playAudioUrl = useCallback(
    async (messageId: string, audioUrl: string) => {
      stopVoicePlayback();
      const audio = new Audio(audioUrl);
      voiceAudioRef.current = audio;
      setPlayingMessageId(messageId);

      audio.onended = () => {
        if (voiceAudioRef.current === audio) {
          setPlayingMessageId(null);
          voiceAudioRef.current = null;
        }
      };
      audio.onerror = () => {
        if (voiceAudioRef.current === audio) {
          setPlayingMessageId(null);
          voiceAudioRef.current = null;
        }
        toast.error("Could not play companion audio.");
      };

      try {
        await audio.play();
      } catch (err) {
        setPlayingMessageId(null);
        toast.error(err instanceof Error ? err.message : "Audio playback blocked by browser.");
      }
    },
    [stopVoicePlayback]
  );

  const speakMessage = useCallback(
    async (message: StoredCompanionMessage) => {
      if (playingMessageId === message.id) {
        stopVoicePlayback();
        return;
      }

      if (message.audioUrl) {
        await playAudioUrl(message.id, message.audioUrl);
        return;
      }

      setLoadingAudioMessageId(message.id);
      try {
        const res = await services.companion.speakWithCompanionVoice(
          companionVoiceId,
          message.content
        );
        const updatedMessages = messages.map((m) =>
          m.id === message.id ? { ...m, audioUrl: res.audioUrl } : m
        );
        setCompanionMessages(bookId, updatedMessages);
        await playAudioUrl(message.id, res.audioUrl);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Companion voice synthesis failed.");
      } finally {
        setLoadingAudioMessageId(null);
      }
    },
    [
      playingMessageId,
      stopVoicePlayback,
      playAudioUrl,
      companionVoiceId,
      messages,
      bookId,
      setCompanionMessages,
    ]
  );

  const sendQuestion = useCallback(
    async (
      rawQuestion: string,
      appendUserMessage = true,
      scopeOverride?: CompanionContextScope,
      forceConversationId?: string,
      helpOptions?: {
        helpAction?: ReaderHelpAction;
        targetText?: string;
      }
    ) => {
      const question = rawQuestion.trim();
      if (!question || isStreaming) return;

      stopVoicePlayback();
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setErrorMessage(null);
      setLastFailedQuestion(null);
      setLastFailedHelp(null);
      setIsStreaming(true);
      setStreamingContent("");

      const baseMessages: StoredCompanionMessage[] = appendUserMessage
        ? [
            ...messages,
            {
              id: `msg-${Date.now()}-u`,
              role: "user",
              content: question,
              createdAt: new Date().toISOString(),
            },
          ]
        : messages;

      if (appendUserMessage) {
        setCompanionMessages(bookId, baseMessages);
      }

      try {
        const effectiveScope = scopeOverride ?? contextScope;
        let convId = forceConversationId ?? conversationId;
        if (!convId) {
          const createdConv = await services.companion.createConversation(bookId, {
            title: "Story Companion",
            spoilerPermission:
              effectiveScope === "FULL_BOOK" ? true : !spoilerProtectionEnabled,
          });
          convId = createdConv.id;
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
          contextScope: effectiveScope,
          helpAction: helpOptions?.helpAction,
          targetText: helpOptions?.targetText,
          narratorId: companionVoiceProfile.dbId,
          currentSegmentId: currentSegUuid,
          signal: controller.signal,
          onMeta: (meta) => {
            setSpoilerMeta(meta.spoilerShield);
          },
          onToken: (delta) => {
            accumulated += delta;
            setStreamingContent(accumulated);
          },
        });

        const assistantMsg: StoredCompanionMessage = {
          id: streamed.assistantMessage.id,
          role: "assistant",
          content: streamed.assistantMessage.content,
          audioUrl: streamed.assistantMessage.audioUrl ?? null,
          createdAt: streamed.assistantMessage.createdAt,
        };

        const updatedThread = [...baseMessages, assistantMsg];
        setCompanionMessages(bookId, updatedThread);
        setStreamingContent("");
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        const msg = err instanceof Error ? err.message : "Failed to reach Story Companion.";
        setErrorMessage(msg);
        setLastFailedQuestion(question);
        setLastFailedHelp(
          helpOptions?.helpAction
            ? {
                helpAction: helpOptions.helpAction,
                targetText: helpOptions.targetText,
                scopeOverride,
              }
            : null
        );
        toast.error(msg);
      } finally {
        setIsStreaming(false);
      }
    },
    [
      isStreaming,
      messages,
      bookId,
      conversationId,
      spoilerProtectionEnabled,
      contextScope,
      segments,
      currentSegmentIndex,
      companionVoiceEnabled,
      companionVoiceProfile.dbId,
      setCompanionMessages,
      setCompanionConversationId,
      stopVoicePlayback,
      playAudioUrl,
    ]
  );

  const retryLast = useCallback(() => {
    if (lastFailedQuestion) {
      void sendQuestion(
        lastFailedQuestion,
        false,
        lastFailedHelp?.scopeOverride,
        undefined,
        lastFailedHelp?.helpAction
          ? {
              helpAction: lastFailedHelp.helpAction,
              targetText: lastFailedHelp.targetText,
            }
          : undefined
      );
    }
  }, [lastFailedQuestion, lastFailedHelp, sendQuestion]);

  const triggerReaderHelp = useCallback(
    async (action: ReaderHelpAction, wordOrPhrase?: string) => {
      const activeSegment = segments[currentSegmentIndex];
      const sectionLabel = activeSegment?.sectionTitle || "this chapter";

      if (action === "DEFINE_WORD") {
        const cleanWord = wordOrPhrase?.trim();
        if (!cleanWord) return;
        await sendQuestion(
          `Define "${cleanWord}" in the context of this passage.`,
          true,
          "CURRENT_PASSAGE",
          undefined,
          { helpAction: "DEFINE_WORD", targetText: cleanWord }
        );
        return;
      }

      if (action === "EXPLAIN_PARAGRAPH") {
        await sendQuestion(
          "Explain this paragraph clearly in context.",
          true,
          "CURRENT_PASSAGE",
          undefined,
          {
            helpAction: "EXPLAIN_PARAGRAPH",
            targetText: activeSegment?.text,
          }
        );
        return;
      }

      await sendQuestion(
        `Summarize ${sectionLabel} up to my current reading progress.`,
        true,
        "READ_SUMMARY",
        undefined,
        { helpAction: "SUMMARIZE_CHAPTER" }
      );
    },
    [segments, currentSegmentIndex, sendQuestion]
  );

  const setSpoilerProtection = useCallback(
    async (enableProtection: boolean) => {
      setCompanionSpoilerProtection(bookId, enableProtection);
      if (enableProtection && contextScope === "FULL_BOOK") {
        setContextScope("AUTO");
      }
      try {
        if (conversationId && UUID_REGEX.test(conversationId)) {
          await services.companion.updateSpoilerPermission(
            conversationId,
            !enableProtection
          );
        } else {
          const freshConv = await services.companion.createConversation(bookId, {
            title: "Story Companion",
            spoilerPermission: !enableProtection,
          });
          setCompanionConversationId(bookId, freshConv.id);
        }
      } catch {
        // Non-blocking if backend thread isn't started yet
      }
      toast.message(
        enableProtection
          ? "Spoiler protection enabled (server-enforced reading boundary)."
          : "Spoiler protection disabled (full processed book unlocked)."
      );
    },
    [
      bookId,
      conversationId,
      contextScope,
      setCompanionSpoilerProtection,
      setCompanionConversationId,
      stopVoicePlayback,
    ]
  );

  const toggleSpoilerProtection = useCallback(async () => {
    await setSpoilerProtection(!spoilerProtectionEnabled);
  }, [setSpoilerProtection, spoilerProtectionEnabled]);

  const selectContextScope = useCallback(
    async (nextScope: CompanionContextScope) => {
      setContextScope(nextScope);
      if (nextScope === "FULL_BOOK" && spoilerProtectionEnabled) {
        await setSpoilerProtection(false);
      }
    },
    [setSpoilerProtection, spoilerProtectionEnabled]
  );

  const askWithFullBookUnlocked = useCallback(async () => {
    setContextScope("FULL_BOOK");
    let convId = conversationId;
    setCompanionSpoilerProtection(bookId, false);
    try {
      if (convId && UUID_REGEX.test(convId)) {
        await services.companion.updateSpoilerPermission(convId, true);
      } else {
        const freshConv = await services.companion.createConversation(bookId, {
          title: "Story Companion",
          spoilerPermission: true,
        });
        convId = freshConv.id;
        setCompanionConversationId(bookId, convId);
      }
    } catch {
      // Proceed cleanly
    }

    const lastUserMessage = [...messages].reverse().find((m) => m.role === "user");
    if (lastUserMessage) {
      await sendQuestion(lastUserMessage.content, true, "FULL_BOOK", convId);
    }
  }, [
    bookId,
    conversationId,
    messages,
    sendQuestion,
    setCompanionConversationId,
    setCompanionSpoilerProtection,
  ]);

  const clearConversation = useCallback(() => {
    abortRef.current?.abort();
    stopVoicePlayback();
    if (conversationId && UUID_REGEX.test(conversationId)) {
      void services.companion.deleteConversation(conversationId).catch(() => undefined);
    }
    setStreamingContent("");
    setErrorMessage(null);
    setLastFailedQuestion(null);
    setIsStreaming(false);
    clearCompanionThread(bookId);
    toast.success("Started a fresh conversation.");
  }, [bookId, conversationId, clearCompanionThread, stopVoicePlayback]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopVoicePlayback();
    };
  }, [stopVoicePlayback]);

  return {
    messages,
    spoilerProtectionEnabled,
    spoilerMeta,
    contextScope,
    isStreaming,
    streamingContent,
    errorMessage,
    lastFailedQuestion,
    furthestSegmentIndex: Math.max(currentSegmentIndex, furthestSegmentIndex),
    companionVoiceName: companionVoiceProfile.name,
    playingMessageId,
    loadingAudioMessageId,
    sendQuestion,
    triggerReaderHelp,
    speakMessage,
    stopVoicePlayback,
    retryLast,
    selectContextScope: (scope: CompanionContextScope) => void selectContextScope(scope),
    askWithFullBookUnlocked: () => void askWithFullBookUnlocked(),
    toggleSpoilerProtection: () => void toggleSpoilerProtection(),
    clearConversation,
  };
}
