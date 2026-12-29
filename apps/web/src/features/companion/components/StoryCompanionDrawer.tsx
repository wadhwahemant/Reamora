"use client";

import {
  AlertCircle,
  Loader2,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  Shield,
  ShieldOff,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useVoiceDictation } from "@/hooks/use-voice-dictation";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { cn } from "@/lib/utils";
import { useStoryCompanion } from "../hooks/use-story-companion";

interface StoryCompanionDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  segments: BookNarrationSegment[];
  currentSegmentIndex: number;
  pendingVoiceQuestion?: { id: number; text: string } | null;
}

const SUGGESTED_PROMPTS = [
  "Explain this paragraph",
  "Summarize what I've read so far",
  "Give me the full book context",
  "What key ideas or themes appear here?",
];

export function StoryCompanionDrawer({
  open,
  onOpenChange,
  bookId,
  bookTitle,
  bookAuthor,
  segments,
  currentSegmentIndex,
  pendingVoiceQuestion,
}: StoryCompanionDrawerProps) {
  const [input, setInput] = useState("");
  const [spoilerBannerDismissed, setSpoilerBannerDismissed] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isNearBottomRef = useRef(true);
  const handledVoiceQuestionIdRef = useRef<number | null>(null);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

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
    speakMessage,
    stopVoicePlayback,
    retryLast,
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

  const {
    isRecording,
    isTranscribing,
    voiceError,
    clearVoiceError,
    startRecording,
    stopRecording,
    cancelRecording,
  } = useVoiceDictation({
    languageCode: "unknown",
    fileName: "companion-question.webm",
    onBeforeRecord: stopVoicePlayback,
    onTranscript: (transcript) => {
      setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
      requestAnimationFrame(() => textareaRef.current?.focus());
    },
  });

  useEffect(() => {
    if (!open) {
      stopVoicePlayback();
      cancelRecording();
    }
  }, [open, stopVoicePlayback, cancelRecording]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || !isNearBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, streamingContent, isStreaming]);

  useEffect(() => {
    if (!open || !pendingVoiceQuestion?.text.trim()) return;
    if (handledVoiceQuestionIdRef.current === pendingVoiceQuestion.id) return;
    handledVoiceQuestionIdRef.current = pendingVoiceQuestion.id;
    isNearBottomRef.current = true;
    void sendQuestion(pendingVoiceQuestion.text, true);
  }, [open, pendingVoiceQuestion, sendQuestion]);

  const totalBookSegments = Math.max(segments.length, spoilerMeta?.totalSegments ?? 0);
  const eligibleSegments = spoilerProtectionEnabled
    ? (spoilerMeta?.eligibleSegmentCount ??
      Math.min(totalBookSegments, furthestSegmentIndex + 1))
    : totalBookSegments;

  const hasUnreadProcessedContent =
    spoilerProtectionEnabled &&
    totalBookSegments > 0 &&
    (spoilerMeta?.restrictedFutureContent ?? eligibleSegments < totalBookSegments);

  const currentSection =
    segments[currentSegmentIndex]?.sectionTitle ?? "Current Section";

  const submitCurrentInput = () => {
    if (!input.trim() || isStreaming || isRecording) return;
    const q = input;
    setInput("");
    clearVoiceError();
    isNearBottomRef.current = true;
    void sendQuestion(q, true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitCurrentInput();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitCurrentInput();
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      stopVoicePlayback();
      cancelRecording();
    }
    onOpenChange(nextOpen);
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="flex h-dvh max-h-dvh w-full flex-col gap-0 overflow-hidden border-l border-border bg-background/95 p-0 text-foreground shadow-[-18px_0_48px_rgba(16,8,24,0.22)] backdrop-blur-xl sm:max-w-[440px]"
      >
        {/* 1. COMPACT HEADER */}
        <div className="shrink-0 border-b border-border/80 bg-card/80 px-4 py-3.5 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-secondary/70 text-primary">
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
              </span>
              <SheetTitle className="truncate font-serif text-lg font-medium tracking-wide text-foreground">
                Story Companion
              </SheetTitle>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={clearConversation}
                  aria-label="Clear conversation"
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-background/70 px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>New Chat</span>
                </button>
              )}

              <SheetClose
                aria-label="Close Story Companion"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border bg-background/70 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <X className="h-3.5 w-3.5" />
                <span className="sr-only">Close</span>
              </SheetClose>
            </div>
          </div>

          <p className="mt-1 truncate text-[11.5px] text-muted-foreground">
            {bookTitle} · {currentSection}
          </p>
        </div>

        {/* 2. SCROLLABLE CONVERSATION HISTORY */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          tabIndex={0}
          role="log"
          aria-label="Story Companion conversation"
          data-testid="companion-messages-scroll"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 focus-visible:outline-none [scrollbar-color:rgba(114,87,121,0.35)_transparent] [scrollbar-width:thin]"
        >
          {messages.length === 0 && !isStreaming ? (
            <div className="space-y-4 py-2">
              <div className="space-y-1.5 rounded-2xl border border-border/80 bg-card/75 p-4 backdrop-blur-sm">
                <p className="font-serif text-lg font-medium text-foreground">
                  Ask anything about what you&apos;re reading
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Grounded in your reading progress with {companionVoiceName} ready to speak
                  answers aloud.
                </p>
              </div>

              <div className="flex flex-col gap-2">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => {
                      isNearBottomRef.current = true;
                      void sendQuestion(prompt, true);
                    }}
                    className="rounded-2xl border border-border/80 bg-card/70 px-3.5 py-2.5 text-left text-[12.5px] font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-secondary/50"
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
                      "flex flex-col",
                      msg.role === "user" ? "items-end" : "items-start"
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[88%] break-words [overflow-wrap:anywhere] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap",
                        msg.role === "user"
                          ? "rounded-br-sm border border-primary/25 bg-primary text-primary-foreground shadow-sm"
                          : "rounded-bl-sm border border-border/80 bg-card/85 text-foreground shadow-sm backdrop-blur-sm"
                      )}
                    >
                      <p>{msg.content}</p>

                      {msg.role === "assistant" && (
                        <div className="mt-2.5 flex items-center border-t border-border/60 pt-2">
                          <button
                            type="button"
                            onClick={() => void speakMessage(msg)}
                            disabled={isMsgLoadingAudio}
                            aria-label={
                              isMsgPlaying
                                ? "Stop voice"
                                : `Listen to response (${companionVoiceName})`
                            }
                            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/70 px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          >
                            {isMsgLoadingAudio ? (
                              <Loader2 className="h-3 w-3 animate-spin text-primary" />
                            ) : isMsgPlaying ? (
                              <Square className="h-3 w-3 fill-primary text-primary" />
                            ) : (
                              <Play className="h-3 w-3 fill-primary text-primary" />
                            )}
                            <span>
                              {isMsgLoadingAudio
                                ? "Generating voice..."
                                : isMsgPlaying
                                  ? "Stop voice"
                                  : "Listen to response"}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {isStreaming && (
                <div className="flex flex-col items-start">
                  <div className="max-w-[88%] break-words [overflow-wrap:anywhere] rounded-2xl rounded-bl-sm border border-border/80 bg-card/85 px-3.5 py-2.5 text-[13px] leading-relaxed text-foreground whitespace-pre-wrap backdrop-blur-sm">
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
              className="mt-4 flex items-start justify-between gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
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
        </div>

        {/* 3. DISMISSIBLE SPOILER PROTECTION CARD (above composer) */}
        {!spoilerBannerDismissed && (
          <div className="shrink-0 px-3.5 pb-2 pt-1.5">
            <div className="rounded-2xl border border-border/80 bg-card/80 px-3 py-2 backdrop-blur-md">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  {spoilerProtectionEnabled ? (
                    <Shield className="h-3.5 w-3.5 shrink-0 text-primary" />
                  ) : (
                    <ShieldOff className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      Spoiler Protection: {spoilerProtectionEnabled ? "ON" : "OFF"}
                    </p>
                    <p className="truncate text-[10.5px] text-muted-foreground">
                      {spoilerProtectionEnabled
                        ? `Segment 1–${eligibleSegments} of ${Math.max(1, totalBookSegments)} · ${spoilerMeta?.effectiveScope ?? contextScope}`
                        : `Full book unlocked (Segments 1–${Math.max(1, totalBookSegments)})`}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={spoilerProtectionEnabled}
                    aria-label="Toggle spoiler protection"
                    onClick={toggleSpoilerProtection}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                      spoilerProtectionEnabled
                        ? "border-primary bg-primary text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
                        : "border-border bg-background/80 text-foreground hover:bg-muted"
                    )}
                  >
                    {spoilerProtectionEnabled ? "Unlock Spoilers" : "Lock Spoilers"}
                  </button>

                  <button
                    type="button"
                    aria-label="Dismiss spoiler protection"
                    title="Dismiss (manage anytime in Settings)"
                    onClick={() => setSpoilerBannerDismissed(true)}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {hasUnreadProcessedContent && (
                <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-border/60 pt-1.5 text-[10.5px] text-muted-foreground">
                  <span className="truncate">Later sections hidden by Spoiler Protection.</span>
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
          </div>
        )}

        {/* 4. FIXED MESSAGE COMPOSER */}
        <form
          onSubmit={handleSubmit}
          className="shrink-0 space-y-2 border-t border-border/80 bg-card/80 px-3.5 py-3 backdrop-blur-md"
        >
          {voiceError && (
            <p role="alert" className="px-1 text-[11px] text-destructive">
              {voiceError}
            </p>
          )}

          {(isRecording || isTranscribing) && (
            <div className="flex items-center gap-2 px-1 text-[11px] text-muted-foreground">
              {isRecording ? (
                <>
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-destructive animate-pulse"
                  />
                  <span>Recording voice question... tap stop to insert text</span>
                </>
              ) : (
                <>
                  <Loader2 className="h-3 w-3 animate-spin text-primary" />
                  <span>Transcribing voice with Saaras...</span>
                </>
              )}
            </div>
          )}

          <div className="flex items-end gap-1.5 rounded-2xl border border-border bg-background/80 px-3 py-2 focus-within:border-primary/50">
            <textarea
              ref={textareaRef}
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              aria-label="Question for Story Companion"
              placeholder={
                isRecording
                  ? "Listening... click Stop to transcribe"
                  : isTranscribing
                    ? "Transcribing voice..."
                    : "Ask about characters, plot, or a passage..."
              }
              disabled={isStreaming}
              className="max-h-24 flex-1 resize-none bg-transparent text-[13px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
            />

            {isRecording ? (
              <>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={cancelRecording}
                  aria-label="Cancel voice recording"
                  title="Cancel recording"
                  className="h-9 w-9 shrink-0 rounded-full border-border bg-card/80 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="destructive"
                  onClick={stopRecording}
                  aria-label="Stop recording voice question"
                  title="Stop & transcribe"
                  className="h-9 w-9 shrink-0 rounded-full shadow-sm"
                >
                  <MicOff className="h-4 w-4" />
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="icon"
                variant="outline"
                disabled={isStreaming || isTranscribing}
                onClick={() => void startRecording()}
                aria-label={
                  isTranscribing ? "Transcribing voice question" : "Record voice question"
                }
                title="Record voice question"
                className="h-9 w-9 shrink-0 rounded-full border-border bg-card/80 text-foreground transition-colors hover:border-primary/45 hover:bg-muted disabled:opacity-45"
              >
                {isTranscribing ? (
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </Button>
            )}

            <Button
              type="submit"
              size="icon"
              disabled={isStreaming || isRecording || !input.trim()}
              aria-label="Send question"
              className="h-9 w-9 shrink-0 rounded-full bg-primary text-primary-foreground shadow-sm transition-colors hover:bg-[var(--reamora-accent-hover)] disabled:opacity-45"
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
