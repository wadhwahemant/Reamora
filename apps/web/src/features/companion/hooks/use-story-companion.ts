"use client";

import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { buildCompanionContext } from "@/lib/companion-context";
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

export function useStoryCompanion({
  bookId,
  bookTitle,
  bookAuthor,
  segments,
  currentSegmentIndex,
}: UseStoryCompanionOptions) {
  const abortRef = useRef<AbortController | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);

  const thread = useLibraryStore((s) => s.companionThreads[bookId]);
  const furthestSegmentIndex = useLibraryStore(
    (s) => s.readingPositions[bookId]?.furthestSegmentIndex ?? currentSegmentIndex
  );
  const setCompanionMessages = useLibraryStore((s) => s.setCompanionMessages);
  const setCompanionSpoilerProtection = useLibraryStore(
    (s) => s.setCompanionSpoilerProtection
  );
  const clearCompanionThread = useLibraryStore((s) => s.clearCompanionThread);
  const personality = useSettingsStore((s) => s.companionPersonality);

  const messages = thread?.messages ?? [];
  const spoilerProtectionEnabled = thread?.spoilerProtectionEnabled ?? true;

  const sendQuestion = useCallback(
    async (rawQuestion: string, appendUserMessage = true) => {
      const question = rawQuestion.trim();
      if (!question || isStreaming) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setErrorMessage(null);
      setLastFailedQuestion(null);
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

      const effectiveFurthest = Math.max(currentSegmentIndex, furthestSegmentIndex);
      const { excerpts, hasRestrictedFutureContent } = buildCompanionContext({
        segments,
        currentSegmentIndex,
        furthestSegmentIndex: effectiveFurthest,
        spoilerProtectionEnabled,
        question,
      });

      const currentSegment = segments[currentSegmentIndex];
      const historyPayload = baseMessages
        .slice(0, -1)
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content }));

      try {
        const response = await fetch("/api/sarvam/story-companion", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookId,
            bookTitle,
            bookAuthor,
            currentSectionTitle: currentSegment?.sectionTitle ?? "",
            currentSegmentIndex: effectiveFurthest,
            totalSegments: Math.max(1, segments.length),
            spoilerProtectionEnabled,
            hasRestrictedFutureContent,
            personality,
            excerpts,
            history: historyPayload,
            message: question,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const err = (await response.json().catch(() => ({}))) as {
            error?: { message?: string };
          };
          throw new Error(err.error?.message || `Story Companion failed (${response.status}).`);
        }

        if (!response.body) {
          throw new Error("Empty response stream from Story Companion.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let accumulated = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || !trimmed.startsWith("data:")) continue;
            const dataStr = trimmed.slice(5).trim();
            if (dataStr === "[DONE]") continue;

            try {
              const parsed = JSON.parse(dataStr) as { token?: string; error?: string };
              if (parsed.error) {
                throw new Error(parsed.error);
              }
              if (typeof parsed.token === "string") {
                accumulated += parsed.token;
                setStreamingContent(accumulated);
              }
            } catch (parseErr) {
              if (parseErr instanceof Error && parseErr.message !== "Unexpected token") {
                throw parseErr;
              }
            }
          }
        }

        if (!accumulated.trim()) {
          throw new Error("Sarvam 105B returned an empty response. Please retry.");
        }

        const assistantMsg: StoredCompanionMessage = {
          id: `msg-${Date.now()}-a`,
          role: "assistant",
          content: accumulated.trim(),
          createdAt: new Date().toISOString(),
        };

        setCompanionMessages(bookId, [...baseMessages, assistantMsg]);
        setStreamingContent("");
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        const msg = err instanceof Error ? err.message : "Failed to reach Story Companion.";
        setErrorMessage(msg);
        setLastFailedQuestion(question);
        toast.error(msg);
      } finally {
        setIsStreaming(false);
      }
    },
    [
      isStreaming,
      messages,
      bookId,
      bookTitle,
      bookAuthor,
      segments,
      currentSegmentIndex,
      furthestSegmentIndex,
      spoilerProtectionEnabled,
      personality,
      setCompanionMessages,
    ]
  );

  const retryLast = useCallback(() => {
    if (lastFailedQuestion) {
      void sendQuestion(lastFailedQuestion, false);
    }
  }, [lastFailedQuestion, sendQuestion]);

  const toggleSpoilerProtection = useCallback(() => {
    const next = !spoilerProtectionEnabled;
    setCompanionSpoilerProtection(bookId, next);
    toast.message(
      next
        ? "Spoiler protection enabled (restricted to your reading progress)."
        : "Spoiler protection disabled (full book context allowed)."
    );
  }, [bookId, spoilerProtectionEnabled, setCompanionSpoilerProtection]);

  const clearConversation = useCallback(() => {
    abortRef.current?.abort();
    setStreamingContent("");
    setErrorMessage(null);
    setLastFailedQuestion(null);
    setIsStreaming(false);
    clearCompanionThread(bookId);
    toast.success("Started a fresh conversation.");
  }, [bookId, clearCompanionThread]);

  return {
    messages,
    spoilerProtectionEnabled,
    isStreaming,
    streamingContent,
    errorMessage,
    lastFailedQuestion,
    furthestSegmentIndex: Math.max(currentSegmentIndex, furthestSegmentIndex),
    sendQuestion,
    retryLast,
    toggleSpoilerProtection,
    clearConversation,
  };
}
