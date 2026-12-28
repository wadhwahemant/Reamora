"use client";

import {
  AlertCircle,
  Loader2,
  MessageCircleQuestion,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Send,
  Shield,
  ShieldOff,
  Square,
  Volume2,
  X,
} from "lucide-react";
import type { FormEvent, KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import type { BookNarrationSegment } from "@/lib/book-parser";
import type { PlaybackSnapshot } from "../hooks/use-book-narration";
import { useAskNarrator } from "../hooks/use-ask-narrator";

interface AskYourNarratorPanelProps {
  open: boolean;
  bookId: string;
  bookTitle: string;
  segments: BookNarrationSegment[];
  currentSegmentIndex: number;
  narratorId: string;
  targetLanguage?: string | null;
  pausedSnapshot: PlaybackSnapshot | null;
  onBeforePlayAnswer: () => void;
  onResumeNarration: () => void;
  onCloseKeepPaused: () => void;
}

const QUICK_QUESTIONS = [
  "Who is this character?",
  "Explain what just happened",
  "Remind me what happened earlier",
];

export function AskYourNarratorPanel({
  open,
  bookId,
  bookTitle,
  segments,
  currentSegmentIndex,
  narratorId,
  targetLanguage,
  pausedSnapshot,
  onBeforePlayAnswer,
  onResumeNarration,
  onCloseKeepPaused,
}: AskYourNarratorPanelProps) {
  const {
    narratorName,
    exchanges,
    questionDraft,
    setQuestionDraft,
    isStreaming,
    streamingContent,
    errorMessage,
    lastFailedQuestion,
    spoilerProtectionEnabled,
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
  } = useAskNarrator({
    bookId,
    segments,
    currentSegmentIndex,
    narratorId,
    targetLanguage,
    onBeforePlayAnswer,
  });

  if (!open) return null;

  const currentSection = segments[currentSegmentIndex]?.sectionTitle || "Current Section";

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!questionDraft.trim() || isStreaming) return;
    void askQuestion(questionDraft, true);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (questionDraft.trim() && !isStreaming) {
        void askQuestion(questionDraft, true);
      }
    }
  };

  const handleClose = () => {
    stopAnswerAudio();
    if (isRecording) cancelRecording();
    onCloseKeepPaused();
  };

  const handleResume = () => {
    stopAnswerAudio();
    if (isRecording) cancelRecording();
    onResumeNarration();
  };

  return (
    <section
      role="dialog"
      aria-label="Ask Your Narrator"
      data-testid="ask-your-narrator-panel"
      className="fixed bottom-16 right-4 z-40 flex max-h-[min(74dvh,540px)] w-[min(94vw,410px)] flex-col overflow-hidden rounded-2xl border border-[#d6c5ba] bg-[#f7efe6] text-[#231921] shadow-2xl"
    >
      {/* Compact Header */}
      <header className="shrink-0 border-b border-[#dfd0c4] bg-[#f5ebe2] px-4 py-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <MessageCircleQuestion className="h-4 w-4 text-[#725779]" />
              <h2 className="font-serif text-lg font-medium text-[#231921]">
                Ask {narratorName}
              </h2>
            </div>
            <p className="truncate text-[11px] text-[#6a5866]">
              {bookTitle} · {currentSection}
            </p>
          </div>

          <div className="flex items-center gap-1">
            {exchanges.length > 0 && (
              <button
                type="button"
                onClick={clearSession}
                className="rounded-full px-2 py-0.5 text-[11px] text-[#6a5866] hover:bg-[#eadfd6] hover:text-[#231921]"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close Ask Your Narrator"
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#6a5866] hover:bg-[#eadfd6] hover:text-[#231921]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 text-[#594654]">
            {spoilerProtectionEnabled ? (
              <Shield className="h-3 w-3 text-[#725779]" />
            ) : (
              <ShieldOff className="h-3 w-3 text-[#8a7684]" />
            )}
            <span>
              Spoiler Shield:{" "}
              {spoilerProtectionEnabled
                ? `ON (up to Seg ${currentSegmentIndex + 1})`
                : "OFF"}
            </span>
          </span>
          <button
            type="button"
            onClick={() => void toggleSpoilerProtection()}
            className="font-medium text-[#725779] hover:underline"
          >
            {spoilerProtectionEnabled ? "Unlock" : "Lock"}
          </button>
        </div>
      </header>

      {/* Scrollable Conversation */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3">
        {exchanges.length === 0 && !isStreaming ? (
          <div className="space-y-2.5 py-1">
            <p className="text-xs leading-relaxed text-[#594654]">
              Narration is paused at your exact position. Ask anything about what you&apos;ve
              heard so far.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void askQuestion(q, true)}
                  className="rounded-full border border-[#d5c3b6] bg-[#fffaf5] px-2.5 py-1 text-[11px] font-medium text-[#231921] transition-colors hover:border-[#725779]/50 hover:bg-[#efe3d7]"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          exchanges.map((item) => {
            const isThisPlaying = playingAnswerId === item.id && !isAnswerPaused;
            const isThisPaused = playingAnswerId === item.id && isAnswerPaused;
            const isLoadingAudio = loadingAudioId === item.id;

            return (
              <div
                key={item.id}
                className={`flex flex-col gap-1 ${
                  item.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-xl px-3 py-2 text-[12.5px] leading-relaxed whitespace-pre-wrap ${
                    item.role === "user"
                      ? "bg-[#e7dce6] text-[#231921]"
                      : "border border-[#dfd0c4] bg-[#fffaf5] text-[#231921]"
                  }`}
                >
                  {item.content}
                </div>

                {item.role === "narrator" && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isLoadingAudio}
                      onClick={() => void playAnswerAudio(item)}
                      aria-label={
                        isThisPlaying
                          ? "Pause narrator answer"
                          : isThisPaused
                            ? "Resume narrator answer"
                            : `Listen with ${narratorName}`
                      }
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-[#5b3f63] hover:bg-[#eadfd6]"
                    >
                      {isLoadingAudio ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : isThisPlaying ? (
                        <Pause className="h-3 w-3" />
                      ) : (
                        <Volume2 className="h-3 w-3" />
                      )}
                      <span>
                        {isLoadingAudio
                          ? "Generating..."
                          : isThisPlaying
                            ? "Pause"
                            : isThisPaused
                              ? "Resume Answer"
                              : `Listen (${narratorName})`}
                      </span>
                    </button>

                    {(isThisPlaying || isThisPaused) && (
                      <>
                        <button
                          type="button"
                          onClick={() => void playAnswerAudio(item, true)}
                          aria-label="Replay narrator answer"
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-[#6a5866] hover:bg-[#eadfd6]"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Replay</span>
                        </button>
                        <button
                          type="button"
                          onClick={stopAnswerAudio}
                          aria-label="Stop narrator answer"
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-[#6a5866] hover:bg-[#eadfd6]"
                        >
                          <Square className="h-2.5 w-2.5 fill-current" />
                          <span>Stop</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}

        {isStreaming && (
          <div className="flex items-start">
            <div className="max-w-[90%] rounded-xl border border-[#dfd0c4] bg-[#fffaf5] px-3 py-2 text-[12.5px] leading-relaxed text-[#231921]">
              {streamingContent || (
                <span className="inline-flex items-center gap-1.5 text-[#6a5866]">
                  <Loader2 className="h-3 w-3 animate-spin text-[#725779]" />
                  <span>{narratorName} is thinking...</span>
                </span>
              )}
            </div>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-xl border border-destructive/35 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            <div className="flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            {lastFailedQuestion && (
              <button
                type="button"
                onClick={retryLastQuestion}
                className="shrink-0 font-medium underline"
              >
                Retry
              </button>
            )}
          </div>
        )}
      </div>

      {/* Input + Voice (Saaras) + Resume Footer */}
      <footer className="shrink-0 space-y-2 border-t border-[#dfd0c4] bg-[#f5ebe2] px-4 py-3">
        {voiceError && (
          <p role="alert" className="text-[11px] text-destructive">
            {voiceError}
          </p>
        )}

        <form onSubmit={handleSubmit} className="flex items-end gap-1.5">
          <textarea
            rows={1}
            value={questionDraft}
            onChange={(e) => setQuestionDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isStreaming}
            placeholder={
              isRecording
                ? "Listening..."
                : isTranscribing
                  ? "Transcribing with Saaras..."
                  : `Ask ${narratorName} a question...`
            }
            aria-label="Question for narrator"
            className="max-h-24 min-h-[36px] flex-1 resize-none rounded-xl border border-[#d5c3b6] bg-[#fffaf5] px-3 py-2 text-xs text-[#231921] placeholder:text-[#8a7684] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#725779]"
          />

          {isRecording ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={stopRecording}
                aria-label="Stop recording"
                className="h-9 rounded-xl px-2.5 text-xs"
              >
                <MicOff className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={cancelRecording}
                aria-label="Cancel recording"
                className="h-9 rounded-xl px-2 text-xs"
              >
                Cancel
              </Button>
            </>
          ) : (
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={isStreaming || isTranscribing}
              onClick={() => void startRecording()}
              aria-label="Record voice question"
              className="h-9 w-9 shrink-0 rounded-xl border-[#d5c3b6] bg-[#fffaf5] text-[#231921] hover:bg-[#efe3d7]"
            >
              {isTranscribing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#725779]" />
              ) : (
                <Mic className="h-3.5 w-3.5" />
              )}
            </Button>
          )}

          <Button
            type="submit"
            size="icon"
            disabled={!questionDraft.trim() || isStreaming || isRecording}
            aria-label="Send question to narrator"
            className="h-9 w-9 shrink-0 rounded-xl bg-[#725779] text-white hover:bg-[#5e4664]"
          >
            <Send className="h-3.5 w-3.5" />
          </Button>
        </form>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          {pausedSnapshot?.wasPlaying ? (
            <Button
              type="button"
              size="sm"
              onClick={handleResume}
              className="h-8 rounded-full bg-[#725779] px-3.5 text-xs text-white hover:bg-[#5e4664]"
            >
              <Play className="mr-1.5 h-3 w-3 fill-current" />
              Resume Narration
            </Button>
          ) : (
            <span className="text-[11px] text-[#6a5866]">Narration paused</span>
          )}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClose}
            className="h-8 rounded-full px-3 text-xs text-[#594654] hover:bg-[#eadfd6]"
          >
            Keep Paused
          </Button>
        </div>
      </footer>
    </section>
  );
}
