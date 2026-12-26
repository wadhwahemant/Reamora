"use client";

import {
  AlertCircle,
  BookOpen,
  FileText,
  Languages,
  Loader2,
  Pause,
  RotateCcw,
  Send,
  Shield,
  ShieldOff,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { cn } from "@/lib/utils";
import type {
  CompanionContextScope,
  ReaderHelpAction,
} from "@/services/rest/companion.rest";
import { useStoryCompanion } from "../hooks/use-story-companion";

interface StoryCompanionDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  segments: BookNarrationSegment[];
  currentSegmentIndex: number;
}

const SUGGESTED_PROMPTS = [
  "Explain this paragraph",
  "Summarize what I've read so far",
  "Give me the full book context",
  "What key ideas or themes appear here?",
];

const CONTEXT_SCOPES: Array<{
  value: CompanionContextScope;
  label: string;
  hint: string;
}> = [
  { value: "AUTO", label: "Smart", hint: "Follows your question" },
  { value: "CURRENT_PASSAGE", label: "This Passage", hint: "Focuses on active paragraph" },
  { value: "READ_SUMMARY", label: "Read So Far", hint: "Summarizes till read progress" },
  { value: "FULL_BOOK", label: "Full Book", hint: "Includes future chapters" },
];

export function StoryCompanionDrawer({
  open,
  onOpenChange,
  bookId,
  bookTitle,
  bookAuthor,
  segments,
  currentSegmentIndex,
}: StoryCompanionDrawerProps) {
  const [input, setInput] = useState("");
  const [defineWordOpen, setDefineWordOpen] = useState(false);
  const [wordToDefine, setWordToDefine] = useState("");

  const {
    messages,
    spoilerProtectionEnabled,
    spoilerMeta,
    contextScope,
    isStreaming,
    streamingContent,
    errorMessage,
    lastFailedQuestion,
    furthestSegmentIndex,
    companionVoiceName,
    playingMessageId,
    loadingAudioMessageId,
    sendQuestion,
    triggerReaderHelp,
    speakMessage,
    retryLast,
    selectContextScope,
    askWithFullBookUnlocked,
    toggleSpoilerProtection,
    clearConversation,
  } = useStoryCompanion({
    bookId,
    bookTitle,
    bookAuthor,
    segments,
    currentSegmentIndex,
  });

  const totalBookSegments = Math.max(segments.length, spoilerMeta?.totalSegments ?? 0);
  const eligibleSegments = spoilerProtectionEnabled
    ? Math.min(
        totalBookSegments,
        Math.max(
          1,
          spoilerMeta?.eligibleSegmentCount ?? furthestSegmentIndex + 1
        )
      )
    : totalBookSegments;
  const hasUnreadProcessedContent =
    spoilerProtectionEnabled &&
    totalBookSegments > 0 &&
    (spoilerMeta?.restrictedFutureContent ?? eligibleSegments < totalBookSegments);

  const currentSection = segments[currentSegmentIndex]?.sectionTitle || "Current Section";

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isStreaming) return;
    const q = input;
    setInput("");
    void sendQuestion(q, true);
  };

  const handleReaderHelp = (action: ReaderHelpAction) => {
    if (isStreaming) return;
    if (action === "DEFINE_WORD") {
      setDefineWordOpen((prev) => !prev);
      return;
    }
    void triggerReaderHelp(action);
  };

  const handleDefineWordSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = wordToDefine.trim();
    if (!cleaned || isStreaming) return;
    setWordToDefine("");
    setDefineWordOpen(false);
    void triggerReaderHelp("DEFINE_WORD", cleaned);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (input.trim() && !isStreaming) {
        const q = input;
        setInput("");
        void sendQuestion(q, true);
      }
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col border-l border-border bg-background p-0 sm:max-w-[440px]"
      >
        {/* Header */}
        <div className="border-b border-border bg-card px-5 py-4 pr-12">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" strokeWidth={1.75} />
              <SheetTitle className="font-serif text-xl font-medium text-foreground">
                Story Companion
              </SheetTitle>
            </div>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={clearConversation}
                aria-label="Clear conversation"
                className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Trash2 className="h-3 w-3" />
                <span>New Chat</span>
              </button>
            )}
          </div>

          <p className="mt-1 truncate text-xs text-muted-foreground">
            {bookTitle} · {currentSection} · Voice: {companionVoiceName}
          </p>

          {spoilerMeta && (
            <p className="mt-1 text-[11px] text-muted-foreground">
              Retrieval: {spoilerMeta.retrievalMode} · Scope:{" "}
              {spoilerMeta.effectiveScope ?? contextScope} · Eligible up to Segment{" "}
              {eligibleSegments} of {Math.max(1, totalBookSegments)}
            </p>
          )}

          {/* Spoiler Protection Control */}
          <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-border bg-background/80 px-3 py-2">
            <div className="flex items-center gap-2 text-xs">
              {spoilerProtectionEnabled ? (
                <Shield className="h-3.5 w-3.5 text-primary" />
              ) : (
                <ShieldOff className="h-3.5 w-3.5 text-muted-foreground" />
              )}
              <div>
                <p className="font-medium text-foreground">
                  Spoiler Protection: {spoilerProtectionEnabled ? "ON" : "OFF"}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {spoilerProtectionEnabled
                    ? `Server-enforced limit: Segment 1–${eligibleSegments} of ${totalBookSegments}`
                    : `Full processed book unlocked (Segments 1–${totalBookSegments})`}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={spoilerProtectionEnabled}
              aria-label="Toggle spoiler protection"
              onClick={toggleSpoilerProtection}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                spoilerProtectionEnabled
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:bg-muted"
              )}
            >
              {spoilerProtectionEnabled ? "Unlock Spoilers" : "Lock Spoilers"}
            </button>
          </div>

          {/* Context Scope Selector */}
          <div className="mt-2.5 space-y-1">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Context scope">
              {CONTEXT_SCOPES.map((scope) => {
                const active = contextScope === scope.value;
                return (
                  <button
                    key={scope.value}
                    type="button"
                    title={scope.hint}
                    onClick={() => selectContextScope(scope.value)}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                      active
                        ? "border-primary bg-secondary text-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {scope.label}
                  </button>
                );
              })}
            </div>
            {hasUnreadProcessedContent && (
              <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-muted-foreground">
                <span>Later sections are processed and hidden by Spoiler Protection.</span>
                <button
                  type="button"
                  onClick={askWithFullBookUnlocked}
                  disabled={isStreaming}
                  className="shrink-0 font-medium text-primary hover:underline"
                >
                  Use Full Book
                </button>
              </div>
            )}
          </div>

          {/* Reader Help Actions */}
          <div className="mt-2.5 space-y-2 border-t border-border/60 pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Reader help">
              <button
                type="button"
                disabled={isStreaming}
                onClick={() => handleReaderHelp("DEFINE_WORD")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-50",
                  defineWordOpen
                    ? "border-primary bg-secondary text-foreground"
                    : "border-border bg-background text-foreground hover:bg-muted"
                )}
              >
                <Languages className="h-3 w-3 text-primary" />
                <span>Define Word</span>
              </button>
              <button
                type="button"
                disabled={isStreaming}
                onClick={() => handleReaderHelp("EXPLAIN_PARAGRAPH")}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
              >
                <FileText className="h-3 w-3 text-primary" />
                <span>Explain Paragraph</span>
              </button>
              <button
                type="button"
                disabled={isStreaming}
                onClick={() => handleReaderHelp("SUMMARIZE_CHAPTER")}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
              >
                <BookOpen className="h-3 w-3 text-primary" />
                <span>Summarize Chapter</span>
              </button>
            </div>

            {defineWordOpen && (
              <form onSubmit={handleDefineWordSubmit} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={wordToDefine}
                  onChange={(e) => setWordToDefine(e.target.value)}
                  placeholder="Enter a word or phrase from this passage..."
                  disabled={isStreaming}
                  aria-label="Word or phrase to define"
                  className="h-8 flex-1 rounded-lg border border-border bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={!wordToDefine.trim() || isStreaming}
                  className="h-8 rounded-lg bg-primary px-3 text-xs text-primary-foreground hover:bg-primary/90"
                >
                  Define
                </Button>
              </form>
            )}
          </div>
        </div>

        {/* Conversation Area */}
        <ScrollArea className="flex-1 px-5 py-4">
          {messages.length === 0 && !isStreaming ? (
            <div className="space-y-4 py-4">
              <div className="space-y-1">
                <p className="font-serif text-lg font-medium text-foreground">
                  Ask anything about what you&apos;re reading
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Powered by Sarvam 105B with PostgreSQL pgvector RAG scoped to your reading
                  progress and Bulbul companion voice ({companionVoiceName}).
                </p>
              </div>

              <div className="flex flex-col gap-2">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendQuestion(prompt, true)}
                    className="rounded-xl border border-border bg-card px-3.5 py-2.5 text-left text-[12.5px] font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-secondary/40"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {messages.map((msg) => {
                const isMsgPlaying = playingMessageId === msg.id;
                const isMsgLoadingAudio = loadingAudioMessageId === msg.id;

                return (
                  <div
                    key={msg.id}
                    className={cn(
                      "flex flex-col gap-1",
                      msg.role === "user" ? "items-end" : "items-start"
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[88%] rounded-xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap",
                        msg.role === "user"
                          ? "bg-secondary text-foreground"
                          : "border border-border bg-card text-foreground"
                      )}
                    >
                      {msg.content}
                    </div>

                    {msg.role === "assistant" && (
                      <button
                        type="button"
                        onClick={() => void speakMessage(msg)}
                        disabled={isMsgLoadingAudio}
                        aria-label={
                          isMsgPlaying
                            ? "Stop companion voice playback"
                            : `Listen with ${companionVoiceName}`
                        }
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        {isMsgLoadingAudio ? (
                          <Loader2 className="h-3 w-3 animate-spin text-primary" />
                        ) : isMsgPlaying ? (
                          <Pause className="h-3 w-3 text-primary" />
                        ) : (
                          <Volume2 className="h-3 w-3 text-primary" />
                        )}
                        <span>
                          {isMsgLoadingAudio
                            ? "Generating voice..."
                            : isMsgPlaying
                              ? "Stop Voice"
                              : `Listen (${companionVoiceName})`}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}

              {isStreaming && (
                <div className="flex flex-col items-start">
                  <div className="max-w-[88%] rounded-xl border border-border bg-card px-3.5 py-2.5 text-[13px] leading-relaxed text-foreground whitespace-pre-wrap">
                    {streamingContent ? (
                      streamingContent
                    ) : (
                      <span className="inline-flex items-center gap-2 text-muted-foreground">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                        <span>Thinking...</span>
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 flex items-start justify-between gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              {lastFailedQuestion && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={retryLast}
                  className="h-7 shrink-0 rounded-full border-destructive/40 px-2.5 text-[11px] text-destructive"
                >
                  <RotateCcw className="mr-1 h-3 w-3" />
                  Retry
                </Button>
              )}
            </div>
          )}
        </ScrollArea>

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="border-t border-border bg-card px-4 py-3">
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about characters, plot, or a passage..."
              disabled={isStreaming}
              className="flex-1 resize-none rounded-xl border border-border bg-background px-3 py-2 text-[13px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            <Button
              type="submit"
              size="icon"
              disabled={isStreaming || !input.trim()}
              aria-label="Send question"
              className="h-9 w-9 shrink-0 rounded-full bg-primary text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
            >
              {isStreaming ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
