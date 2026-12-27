"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Filter,
  Headphones,
  Loader2,
  Maximize2,
  Menu,
  MessageCircleQuestion,
  MessageSquareQuote,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AuthGuard } from "@/components/shared/auth-session-provider";
import { VoiceModeIcon } from "@/components/shared/VoiceModeIcon";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ROUTES } from "@/constants";
import { StoryCompanionDrawer } from "@/features/companion";
import { VoiceConversationPanel } from "@/features/companion/components/VoiceConversationPanel";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { isDevPreviewSession } from "@/lib/dev-preview-session";
import { cn } from "@/lib/utils";
import { services } from "@/services";
import {
  getReadableSegmentsForBook,
  mapApiBookToAppBook,
  useAuthStore,
  useLibraryStore,
  useSettingsStore,
} from "@/stores";
import { resolveReaderAppearance } from "../config/reader-appearance";
import { type PlaybackSnapshot, useBookNarration } from "../hooks/use-book-narration";
import { AppearanceStudioDialog } from "./AppearanceStudioDialog";
import { AskYourNarratorPanel } from "./AskYourNarratorPanel";
import { BookPlayerBar } from "./BookPlayerBar";
import { BookReaderPage } from "./BookReaderPage";
import { ChapterTocSidebar } from "./ChapterTocSidebar";
import { ContentPreferencesDialog } from "./ContentPreferencesDialog";
import {
  buildSkippedSegmentSet,
  classifyBookSegments,
} from "../utils/content-filtering";

interface BookPlayerViewProps {
  bookId: string;
}

interface HydratedBookPlayerProps {
  bookId: string;
  title: string;
  author: string;
  pageCount: number | null;
  segments: BookNarrationSegment[];
}

function HydratedBookPlayer({
  bookId,
  title,
  author,
  pageCount,
  segments,
}: HydratedBookPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const readerContainerRef = useRef<HTMLDivElement | null>(null);
  const reactionAudioRef = useRef<HTMLAudioElement | null>(null);
  const explainAudioRef = useRef<HTMLAudioElement | null>(null);
  const [companionOpen, setCompanionOpen] = useState(false);
  const [askNarratorOpen, setAskNarratorOpen] = useState(false);
  const [pausedSnapshot, setPausedSnapshot] = useState<PlaybackSnapshot | null>(null);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);

  const userId = useAuthStore((s) => s.user?.id);
  const {
    readerAppearance,
    syncReaderAppearanceForUser,
    contentFilterPreferences,
  } = useSettingsStore();

  useEffect(() => {
    syncReaderAppearanceForUser(userId);
  }, [userId, syncReaderAppearanceForUser]);

  const resolvedAppearance = resolveReaderAppearance(readerAppearance);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const [playerExpanded, setPlayerExpanded] = useState(false);
  const [contentPrefsOpen, setContentPrefsOpen] = useState(false);
  const [showSkippedSections, setShowSkippedSections] = useState(false);
  const [overviewDismissed, setOverviewDismissed] = useState(false);
  const [isFullscreenReading, setIsFullscreenReading] = useState(false);

  const { sections: detectedSections, categoryBySegmentIndex } = useMemo(
    () => classifyBookSegments(segments),
    [segments]
  );

  const skippedSegmentIndices = useMemo(
    () => buildSkippedSegmentSet(categoryBySegmentIndex, contentFilterPreferences),
    [categoryBySegmentIndex, contentFilterPreferences]
  );

  const skippedSectionIndices = useMemo(
    () =>
      new Set(
        detectedSections
          .filter(
            (s) =>
              s.category !== "main" &&
              contentFilterPreferences.categories[s.category]
          )
          .map((s) => s.sectionIndex)
      ),
    [detectedSections, contentFilterPreferences]
  );

  const hiddenSegmentIndices =
    contentFilterPreferences.behavior === "hide_from_navigation" &&
    !showSkippedSections
      ? skippedSegmentIndices
      : undefined;

  const supplementarySectionCount = detectedSections.filter(
    (s) => s.category !== "main"
  ).length;
  const [pageInfo, setPageInfo] = useState<{ currentPage: number; totalPages: number }>({
    currentPage: 1,
    totalPages: 1,
  });

  const handlePageInfoChange = useCallback(
    (next: { currentPage: number; totalPages: number }) => {
      setPageInfo((prev) =>
        prev.currentPage === next.currentPage && prev.totalPages === next.totalPages
          ? prev
          : next
      );
    },
    []
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("voice") === "1") {
      void Promise.resolve().then(() => setVoiceMenuOpen(true));
    }
  }, []);
  const [isExplaining, setIsExplaining] = useState(false);
  const [explainPlaying, setExplainPlaying] = useState(false);
  const [explanationCard, setExplanationCard] = useState<{
    segmentId: string;
    explanation: string;
    audioUrl: string | null;
    narratorName: string | null;
  } | null>(null);

  const {
    currentSegmentIndex,
    narratorId,
    playbackSpeed,
    volume,
    isMuted,
    isPlaying,
    isGenerating,
    currentTime,
    duration,
    bookProgressPercentage,
    errorMessage,
    activeEmotion,
    activeReaction,
    isPlayingReaction,
    setVolume,
    toggleMute,
    togglePlay,
    pauseAtCurrentPosition,
    resumeFromSnapshot,
    goToSegment,
    nextSegment,
    previousSegment,
    changeNarrator,
    setPlaybackSpeed,
    seekTo,
    seekToBookProgress,
    retryCurrentSegment,
    skipReaction,
    replayReaction,
    toggleReactionPlay,
    handleReactionEnded,
    handlePlayStateChange,
    handleTimeUpdate,
    handleLoadedMetadata,
    handleAudioError,
    handleSegmentEnded,
  } = useBookNarration({
    bookId,
    segments,
    audioRef,
    reactionAudioRef,
    skippedSegmentIndices,
  });

  useEffect(() => {
    const aud = explainAudioRef.current;
    if (!aud) return;
    aud.playbackRate = Number.isFinite(playbackSpeed) ? playbackSpeed : 1.0;
    aud.volume = isMuted ? 0 : Math.min(1, Math.max(0, volume));
  }, [playbackSpeed, volume, isMuted, explanationCard]);

  const openAskNarrator = useCallback(() => {
    const snapshot = pauseAtCurrentPosition();
    if (explainAudioRef.current && !explainAudioRef.current.paused) {
      explainAudioRef.current.pause();
      setExplainPlaying(false);
    }
    setPausedSnapshot(snapshot);
    setAskNarratorOpen(true);
  }, [pauseAtCurrentPosition]);

  const handleResumeAfterAsk = useCallback(() => {
    const snap = pausedSnapshot;
    setAskNarratorOpen(false);
    setPausedSnapshot(null);
    if (snap) {
      void resumeFromSnapshot(snap);
    }
  }, [pausedSnapshot, resumeFromSnapshot]);

  const handleCloseKeepPaused = useCallback(() => {
    setAskNarratorOpen(false);
    setPausedSnapshot(null);
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      if (typeof document === "undefined") return;
      setIsFullscreenReading(Boolean(document.fullscreenElement));
    };
    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target.isContentEditable
      );
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (askNarratorOpen) {
          e.preventDefault();
          handleCloseKeepPaused();
          return;
        }
        setIsFullscreenReading(false);
        return;
      }

      if (isEditableTarget(e.target)) return;

      if (e.altKey && (e.key === "a" || e.key === "A")) {
        e.preventDefault();
        if (askNarratorOpen) {
          handleCloseKeepPaused();
        } else {
          openAskNarrator();
        }
        return;
      }

      if (
        e.code === "Space" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !askNarratorOpen &&
        !companionOpen &&
        !voiceMenuOpen &&
        !appearanceOpen &&
        !chaptersOpen &&
        !contentPrefsOpen
      ) {
        e.preventDefault();
        void togglePlay();
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    askNarratorOpen,
    companionOpen,
    voiceMenuOpen,
    appearanceOpen,
    chaptersOpen,
    contentPrefsOpen,
    handleCloseKeepPaused,
    openAskNarrator,
    togglePlay,
  ]);

  const toggleFullscreenReading = async () => {
    if (typeof document === "undefined") return;

    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch (err) {
        setIsFullscreenReading(false);
        toast.error(
          err instanceof Error ? err.message : "Could not exit full-screen mode."
        );
      }
      return;
    }

    if (isFullscreenReading) {
      setIsFullscreenReading(false);
      return;
    }

    const target = readerContainerRef.current ?? document.documentElement;
    if (typeof target?.requestFullscreen === "function") {
      try {
        await target.requestFullscreen();
        setIsFullscreenReading(Boolean(document.fullscreenElement) || true);
      } catch (err) {
        setIsFullscreenReading(false);
        toast.error(
          err instanceof Error
            ? `Full-screen mode was blocked by the browser: ${err.message}`
            : "Full-screen mode was blocked by browser permissions."
        );
      }
    } else {
      setIsFullscreenReading(true);
    }
  };

  const handleExplainPassage = async () => {
    const activeSeg = segments[currentSegmentIndex];
    if (!activeSeg || isExplaining) return;

    setIsExplaining(true);
    try {
      const res = await services.library.explainSegment(bookId, activeSeg.id, narratorId);
      setExplanationCard(res);
      if (res.audioUrl) {
        if (explainAudioRef.current) {
          explainAudioRef.current.pause();
        }
        const explainAudio = new Audio(res.audioUrl);
        explainAudioRef.current = explainAudio;
        explainAudio.onended = () => setExplainPlaying(false);
        explainAudio.onpause = () => setExplainPlaying(false);
        explainAudio.onplaying = () => setExplainPlaying(true);
        void explainAudio.play().catch(() => setExplainPlaying(false));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not explain passage with 105B.");
    } finally {
      setIsExplaining(false);
    }
  };

  const headerPillClass = resolvedAppearance.isLightBackground
    ? "border-black/15 bg-black/8 text-[#1f191d] hover:bg-black/15"
    : "border-white/15 bg-white/10 text-[#f7efe6] hover:bg-white/18";

  return (
    <div
      ref={readerContainerRef}
      data-testid="book-player-backdrop"
      className={cn(
        "relative flex h-dvh flex-col overflow-hidden transition-[background] duration-300",
        resolvedAppearance.isLightBackground ? "text-[#1f191d]" : "text-[#f7efe6]"
      )}
      style={{
        background: resolvedAppearance.backgroundStyle,
        ["--reamora-reader-highlight-bg" as string]:
          resolvedAppearance.highlightTokens.backgroundRgba,
        ["--reamora-reader-highlight-fg" as string]:
          resolvedAppearance.highlightTokens.textColor,
        ["--reamora-reader-selection-bg" as string]:
          resolvedAppearance.highlightTokens.selectionRgba,
      }}
    >
      {/* Atmospheric starlight overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-80"
        style={{
          backgroundImage:
            "radial-gradient(circle at 14% 22%, rgba(247,239,230,0.55) 1px, transparent 1.5px), radial-gradient(circle at 86% 18%, rgba(247,239,230,0.5) 1px, transparent 1.5px), radial-gradient(circle at 24% 68%, rgba(247,239,230,0.35) 1px, transparent 1.5px), radial-gradient(circle at 78% 72%, rgba(247,239,230,0.4) 1px, transparent 1.5px), radial-gradient(circle at 92% 45%, rgba(247,239,230,0.35) 1px, transparent 1.5px)",
        }}
      />

      {/* Minimal Floating Header */}
      {!isFullscreenReading && (
        <header className="relative z-20 mx-auto flex w-full max-w-[1280px] shrink-0 items-center justify-between gap-2 px-3 py-2 sm:px-8 sm:py-2.5">
          <div className="flex items-center">
            {segments.length > 0 ? (
              <button
                type="button"
                aria-label="Toggle Chapters sidebar"
                aria-expanded={chaptersOpen}
                onClick={() => setChaptersOpen((open) => !open)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium backdrop-blur-sm transition-colors sm:h-9 sm:gap-2 sm:px-4",
                  headerPillClass
                )}
              >
                <Menu className="h-4 w-4" />
                <span>Chapters</span>
              </button>
            ) : (
              <Link
                href={ROUTES.APP_HOME}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium backdrop-blur-sm transition-colors sm:h-9 sm:px-3.5",
                  headerPillClass
                )}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Home</span>
              </Link>
            )}
          </div>

          <Link
            href={ROUTES.APP_HOME}
            className="inline-flex items-center gap-1.5 font-serif text-base font-medium tracking-wide transition-opacity hover:opacity-85 sm:gap-2 sm:text-lg"
          >
            <Sparkles
              className={cn(
                "h-4 w-4",
                resolvedAppearance.isLightBackground ? "text-[#5b3f63]" : "text-[#e2cde8]"
              )}
            />
            <span>Reamora</span>
          </Link>

          <div className="flex items-center gap-2">
            {segments.length > 0 && (
              <button
                type="button"
                aria-label="Enter full-screen reading mode"
                title="Full-screen reading mode"
                onClick={toggleFullscreenReading}
                className={cn(
                  "inline-flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-sm transition-colors",
                  headerPillClass
                )}
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              aria-label="Open Story Companion"
              onClick={() => setCompanionOpen(true)}
              className={cn(
                "inline-flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-sm transition-colors",
                headerPillClass
              )}
            >
              <Sparkles className="h-4 w-4" />
            </button>

            <button
              type="button"
              aria-label="Appearance Studio"
              onClick={() => setAppearanceOpen(true)}
              className={cn(
                "inline-flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-sm transition-colors",
                headerPillClass
              )}
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>
      )}

      {isFullscreenReading && (
        <div className="fixed right-3 top-3 z-50 flex items-center gap-1.5 opacity-45 transition-opacity hover:opacity-100 focus-within:opacity-100">
          {segments.length > 0 && (
            <button
              type="button"
              aria-label={isPlaying ? "Pause narration" : "Play narration"}
              title={isPlaying ? "Pause narration (Space)" : "Play narration (Space)"}
              onClick={() => void togglePlay()}
              disabled={isGenerating}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#d8c7bc] bg-[#efe4db]/85 text-[#2b1f27] shadow-md backdrop-blur-sm disabled:opacity-60"
            >
              {isGenerating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="ml-0.5 h-3.5 w-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            aria-label="Exit full-screen reading mode"
            title="Exit full-screen (Esc)"
            onClick={() => void toggleFullscreenReading()}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#d8c7bc] bg-[#efe4db]/85 text-[#2b1f27] shadow-md backdrop-blur-sm"
          >
            <Minimize2 className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Open-Book Reading Stage */}
      <main
        className={
          isFullscreenReading
            ? "relative z-10 flex min-h-0 w-full flex-1 flex-col items-center justify-center p-2.5 sm:p-4"
            : "relative z-10 mx-auto flex min-h-0 w-full max-w-[1240px] flex-1 flex-col items-center justify-center px-2.5 pb-24 pt-1 sm:px-8 sm:pb-16"
        }
      >
        {explanationCard && (
          <div className="mb-3 w-full max-w-[780px] rounded-xl border border-[#d6c2d8]/40 bg-[#f6ede5]/95 p-4 text-[#261c24] shadow-lg backdrop-blur-sm">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5b3f63]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Clarified by Sarvam 105B</span>
              </span>
              <div className="flex items-center gap-2">
                {explanationCard.audioUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      const aud = explainAudioRef.current;
                      if (!aud) return;
                      if (explainPlaying) aud.pause();
                      else void aud.play().catch(() => undefined);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-[#cbb7a8] px-2.5 py-0.5 text-[11px] font-medium hover:bg-[#eadcd2]"
                  >
                    {explainPlaying ? (
                      <>
                        <Pause className="h-3 w-3 text-[#5b3f63]" />
                        <span>Pause Voice</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3 w-3 text-[#5b3f63]" />
                        <span>Play Explanation</span>
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Close explanation"
                  onClick={() => {
                    explainAudioRef.current?.pause();
                    setExplainPlaying(false);
                    setExplanationCard(null);
                  }}
                  className="rounded-full p-1 text-[#6a5866] hover:bg-[#eadcd2] hover:text-[#231921]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-[#261c24]">
              {explanationCard.explanation}
            </p>
          </div>
        )}

        {activeReaction && (
          <div
            role="status"
            aria-label="Living Narrator Reaction"
            className="mb-3 w-full max-w-[760px] rounded-2xl border border-[#b895cb]/45 bg-[#2d2136]/92 px-4 py-3 text-[#f7efe6] shadow-xl backdrop-blur-md"
          >
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-[#e2cde8]">
                <Sparkles className="h-3.5 w-3.5 text-[#c79ce0]" />
                <span>Narrator Reaction</span>
                {activeReaction.emotion && (
                  <span className="rounded-full border border-[#c79ce0]/35 bg-[#c79ce0]/15 px-2 py-0.5 text-[10px] capitalize text-[#eadbf3]">
                    {activeReaction.emotion}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                {activeReaction.audioUrl && (
                  <>
                    <button
                      type="button"
                      onClick={toggleReactionPlay}
                      className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium hover:bg-white/20"
                    >
                      {isPlayingReaction ? (
                        <>
                          <Pause className="h-3 w-3" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3 w-3" />
                          <span>Play</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={replayReaction}
                      className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium hover:bg-white/20"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Replay</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={skipReaction}
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium hover:bg-white/20"
                >
                  <X className="h-3 w-3" />
                  <span>Skip Reaction</span>
                </button>
              </div>
            </div>
            <p className="font-serif text-sm italic leading-relaxed text-[#faf6f2]">
              &ldquo;{activeReaction.reactionText}&rdquo;
            </p>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mb-3 flex w-full max-w-[780px] items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-[#f7efe6]/95 px-4 py-2.5 text-xs text-destructive shadow-md"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={retryCurrentSegment}
              className="shrink-0 rounded-full border-destructive/40 text-destructive hover:bg-destructive/10"
            >
              <RotateCcw className="mr-1.5 h-3 w-3" />
              Retry Segment
            </Button>
          </div>
        )}

        {!isFullscreenReading &&
          !overviewDismissed &&
          supplementarySectionCount > 0 && (
            <div className="mb-2 flex w-full max-w-[780px] flex-wrap items-center justify-between gap-2 rounded-xl border border-white/15 bg-[#2d2136]/80 px-3.5 py-2 text-xs text-[#f7efe6] backdrop-blur-md">
              <div className="flex items-center gap-2">
                <Filter className="h-3.5 w-3.5 text-[#e2cde8]" />
                <span>
                  Detected {detectedSections.length - supplementarySectionCount} main{" "}
                  {detectedSections.length - supplementarySectionCount === 1
                    ? "section"
                    : "sections"}{" "}
                  &amp; {supplementarySectionCount} supplementary{" "}
                  {supplementarySectionCount === 1 ? "section" : "sections"}
                  {skippedSegmentIndices.size > 0 ? " (auto-skip active)" : ""}.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setContentPrefsOpen(true)}
                  className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium hover:bg-white/20"
                >
                  Content Preferences
                </button>
                <button
                  type="button"
                  aria-label="Dismiss content overview"
                  onClick={() => setOverviewDismissed(true)}
                  className="rounded-full p-0.5 text-[#e2cde8] hover:bg-white/15"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

        {segments.length === 0 ? (
          <div className="mx-auto max-w-[560px] rounded-2xl border border-[#d6c5ba] bg-[#f7efe6] p-8 text-center text-[#261c24] shadow-xl">
            <p className="font-serif text-xl font-medium">No readable text segments yet</p>
            <p className="mt-1.5 text-sm text-[#6a5866]">
              Upload and parse a PDF document to extract chapters and start Bulbul narration.
            </p>
          </div>
        ) : (
          <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center py-1">
            <BookReaderPage
              title={title}
              author={author}
              segments={segments}
              currentSegmentIndex={currentSegmentIndex}
              pageCount={pageCount}
              currentTime={currentTime}
              duration={duration}
              fullScreen={isFullscreenReading}
              typography={resolvedAppearance.typography}
              hiddenSegmentIndices={hiddenSegmentIndices}
              onPageInfoChange={handlePageInfoChange}
              onSelectSegment={(idx) => goToSegment(idx, true)}
            />
          </div>
        )}
      </main>

      {/* Compact Bottom Floating Controls (Collapsed Player + AI Entry Points) */}
      {segments.length > 0 && !playerExpanded && !isFullscreenReading && (
        <div className="fixed bottom-2.5 left-1/2 z-30 flex w-[calc(100%-1rem)] max-w-[780px] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 sm:bottom-3 sm:w-auto sm:max-w-[96vw] sm:gap-2">
          <button
            type="button"
            onClick={() => setPlayerExpanded(true)}
            aria-label="Open audio player"
            aria-expanded={false}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#d8c7bc] bg-[#efe4db]/95 px-3 text-[11px] font-medium text-[#2b1f27] shadow-[0_8px_24px_rgba(14,7,20,0.35)] backdrop-blur-md transition-transform hover:scale-[1.03] hover:bg-[#f7efe8] sm:h-9 sm:gap-2 sm:px-4 sm:text-xs"
          >
            <Headphones className="h-3.5 w-3.5 text-[#5b3f63]" />
            <span>{isPlaying ? "Playing" : isGenerating ? "Preparing..." : "Listen"}</span>
            {activeEmotion?.emotion && (
              <span className="rounded-full bg-[#5b3f63]/12 px-2 py-0.5 text-[10px] capitalize text-[#5b3f63]">
                {activeEmotion.emotion}
              </span>
            )}
            {isPlaying && (
              <span
                aria-hidden="true"
                className="h-2 w-2 animate-pulse rounded-full bg-[#5b3f63]"
              />
            )}
          </button>

          <button
            type="button"
            onClick={openAskNarrator}
            aria-label="Ask Your Narrator"
            title="Ask Your Narrator (Alt+A)"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#c8b8d6]/40 bg-[#4b3556]/90 px-3 text-[11px] font-medium text-[#f7efe6] shadow-md backdrop-blur-md transition-colors hover:bg-[#5c4269] sm:h-9 sm:px-3.5 sm:text-xs"
          >
            <MessageCircleQuestion className="h-3.5 w-3.5 text-[#e9d8f4]" />
            <span>Ask Narrator</span>
          </button>

          <button
            type="button"
            onClick={() => setCompanionOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/15 bg-[#2d2136]/80 px-3 text-[11px] font-medium text-[#f7efe6] shadow-md backdrop-blur-md transition-colors hover:bg-[#3c2d48] sm:h-9 sm:px-3.5 sm:text-xs"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#e2cde8]" />
            <span>Story Companion</span>
          </button>

          <button
            type="button"
            disabled={isExplaining}
            onClick={() => void handleExplainPassage()}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/15 bg-[#2d2136]/80 px-3 text-[11px] font-medium text-[#f7efe6] shadow-md backdrop-blur-md transition-colors hover:bg-[#3c2d48] disabled:opacity-60 sm:h-9 sm:px-3.5 sm:text-xs"
          >
            {isExplaining ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#e2cde8]" />
            ) : (
              <MessageSquareQuote className="h-3.5 w-3.5 text-[#e2cde8]" />
            )}
            <span>{isExplaining ? "Clarifying..." : "Clarify Aloud"}</span>
          </button>

          <button
            type="button"
            onClick={() => setVoiceMenuOpen((v) => !v)}
            aria-label="Open Interactive Voice Mode"
            aria-expanded={voiceMenuOpen}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/15 bg-[#2d2136]/80 px-3 text-[11px] font-medium text-[#f7efe6] shadow-md backdrop-blur-md transition-colors hover:bg-[#3c2d48] sm:h-9 sm:px-3.5 sm:text-xs"
          >
            <VoiceModeIcon size={14} />
            <span className="hidden sm:inline">Voice Mode</span>
          </button>
        </div>
      )}

      {/* Collapsible Chapter Sidebar Overlay */}
      <Sheet open={chaptersOpen} onOpenChange={setChaptersOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          className="flex h-dvh max-h-dvh w-[min(86vw,320px)] flex-col overflow-hidden border-r border-[#dfd0c4] bg-[#f7efe6] p-0 sm:w-[320px]"
        >
          <SheetTitle className="sr-only">Table of Contents</SheetTitle>
          <ChapterTocSidebar
            bookTitle={title}
            segments={segments}
            currentSegmentIndex={currentSegmentIndex}
            skippedSectionIndices={skippedSectionIndices}
            hideSkipped={contentFilterPreferences.behavior === "hide_from_navigation"}
            showSkippedSections={showSkippedSections}
            onToggleShowSkipped={() => setShowSkippedSections((s) => !s)}
            onOpenContentPreferences={() => {
              setChaptersOpen(false);
              setContentPrefsOpen(true);
            }}
            onSelectChapter={(idx) => {
              goToSegment(idx, isPlaying);
              setChaptersOpen(false);
            }}
            onClose={() => setChaptersOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <audio
        ref={audioRef}
        onPlaying={() => handlePlayStateChange(true)}
        onPause={() => handlePlayStateChange(false)}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={() => void handleSegmentEnded()}
        onError={handleAudioError}
        className="hidden"
      />

      <audio
        ref={reactionAudioRef}
        onEnded={handleReactionEnded}
        onError={handleReactionEnded}
        className="hidden"
      />

      {segments.length > 0 && playerExpanded && !isFullscreenReading && (
        <BookPlayerBar
          title={title}
          segmentIndex={currentSegmentIndex}
          totalSegments={segments.length}
          currentPage={pageInfo.currentPage}
          totalPages={pageInfo.totalPages}
          bookProgressPercentage={bookProgressPercentage}
          narratorId={narratorId}
          activeEmotion={activeEmotion}
          playbackSpeed={playbackSpeed}
          volume={volume}
          isMuted={isMuted}
          isPlaying={isPlaying}
          isGenerating={isGenerating}
          currentTime={currentTime}
          duration={duration}
          onTogglePlay={() => void togglePlay()}
          onPreviousSegment={previousSegment}
          onNextSegment={nextSegment}
          onSeekAudio={seekTo}
          onSeekBookProgress={seekToBookProgress}
          onSpeedChange={setPlaybackSpeed}
          onNarratorChange={changeNarrator}
          onVolumeChange={setVolume}
          onToggleMute={toggleMute}
          onCollapse={() => setPlayerExpanded(false)}
        />
      )}

      <VoiceConversationPanel
        open={voiceMenuOpen}
        onOpenChange={setVoiceMenuOpen}
        bookId={bookId}
        bookTitle={title}
        currentSegmentId={segments[currentSegmentIndex]?.id}
        onBeforeSpeak={() => {
          if (audioRef.current && !audioRef.current.paused) {
            audioRef.current.pause();
          }
          if (explainAudioRef.current && !explainAudioRef.current.paused) {
            explainAudioRef.current.pause();
            setExplainPlaying(false);
          }
        }}
      />

      <AppearanceStudioDialog
        open={appearanceOpen}
        onOpenChange={setAppearanceOpen}
      />

      <ContentPreferencesDialog
        open={contentPrefsOpen}
        onOpenChange={setContentPrefsOpen}
        bookTitle={title}
        detectedSections={detectedSections}
      />

      <StoryCompanionDrawer
        open={companionOpen}
        onOpenChange={setCompanionOpen}
        bookId={bookId}
        bookTitle={title}
        bookAuthor={author}
        segments={segments}
        currentSegmentIndex={currentSegmentIndex}
      />

      <AskYourNarratorPanel
        open={askNarratorOpen}
        bookId={bookId}
        bookTitle={title}
        segments={segments}
        currentSegmentIndex={currentSegmentIndex}
        narratorId={narratorId}
        pausedSnapshot={pausedSnapshot}
        onBeforePlayAnswer={() => {
          if (audioRef.current && !audioRef.current.paused) {
            audioRef.current.pause();
          }
          if (explainAudioRef.current && !explainAudioRef.current.paused) {
            explainAudioRef.current.pause();
            setExplainPlaying(false);
          }
        }}
        onResumeNarration={handleResumeAfterAsk}
        onCloseKeepPaused={handleCloseKeepPaused}
      />
    </div>
  );
}

function BookPlayerLoader({ bookId }: BookPlayerViewProps) {
  const books = useLibraryStore((s) => s.books);
  const parsedBooks = useLibraryStore((s) => s.parsedBooks);
  const addUploadedBook = useLibraryStore((s) => s.addUploadedBook);
  const saveParsedBook = useLibraryStore((s) => s.saveParsedBook);
  const saveReadingPosition = useLibraryStore((s) => s.saveReadingPosition);

  const [loadedForBookId, setLoadedForBookId] = useState<string | null>(null);
  const [notFoundBookId, setNotFoundBookId] = useState<string | null>(null);

  const existingParsed = parsedBooks[bookId];
  const existingBook = books.find((b) => b.id === bookId);
  const hasSegments = Boolean(existingParsed && existingParsed.segments.length > 0);
  const isLoadingRemote = !hasSegments && loadedForBookId !== bookId && notFoundBookId !== bookId;
  const notFoundError = notFoundBookId === bookId;

  useEffect(() => {
    let active = true;
    const state = useLibraryStore.getState();
    const initialParsed = state.parsedBooks[bookId];
    const initialBook = state.books.find((b) => b.id === bookId);
    const alreadyHasSegments = Boolean(initialParsed && initialParsed.segments.length > 0);

    if (isDevPreviewSession() && alreadyHasSegments) {
      return;
    }

    void (async () => {
      try {
        const [book, chapters, apiSegments, progress] = await Promise.all([
          services.library.getBookById(bookId),
          services.library.getBookChapters(bookId).catch(() => []),
          services.library.getBookSegments(bookId).catch(() => []),
          services.progress.getProgressByBookId(bookId).catch(() => null),
        ]);

        if (!active) return;

        addUploadedBook(mapApiBookToAppBook(book, progress ?? undefined));

        const chapterTitleById = new Map(chapters.map((c) => [c.id, c.title]));
        const chapterNumberById = new Map(chapters.map((c) => [c.id, c.chapterNumber]));

        const mappedSegments: BookNarrationSegment[] = apiSegments.map((seg, idx) => ({
          id: seg.id,
          index: seg.segmentIndex ?? idx,
          sectionIndex: seg.chapterId ? (chapterNumberById.get(seg.chapterId) ?? 1) : 1,
          sectionTitle:
            (seg.chapterId ? chapterTitleById.get(seg.chapterId) : undefined) ||
            book.title ||
            "Section 1",
          pageNumber: seg.pageNumber ?? 1,
          type: "paragraph",
          text: seg.text,
        }));

        if (mappedSegments.length > 0) {
          saveParsedBook({
            bookId: book.id,
            title: book.title,
            author: book.author || "Uploaded PDF",
            language: (book.language as "en-IN") || "en-IN",
            pageCount: book.totalPages ?? null,
            sectionCount: chapters.length || 1,
            markdown: mappedSegments.map((s) => s.text).join("\n\n"),
            segments: mappedSegments,
            status: "completed",
            createdAt: book.createdAt,
          });
        }

        if (progress && !alreadyHasSegments) {
          const restoredIdx = progress.textSegmentId
            ? Math.max(
                0,
                mappedSegments.findIndex((s) => s.id === progress.textSegmentId)
              )
            : 0;
          saveReadingPosition({
            bookId: book.id,
            chapterId: progress.chapterId,
            textSegmentId: progress.textSegmentId,
            pageNumber: progress.pageNumber,
            progressPercentage: progress.progressPercentage,
            segmentIndex: restoredIdx,
            audioOffsetSeconds: progress.audioOffsetSeconds,
            narratorId: "",
            playbackSpeed: 1.0,
            updatedAt: progress.lastListenedAt,
          });
        }
      } catch {
        if (active && !initialBook) {
          setNotFoundBookId(bookId);
        }
      } finally {
        if (active) setLoadedForBookId(bookId);
      }
    })();

    return () => {
      active = false;
    };
  }, [bookId, addUploadedBook, saveParsedBook, saveReadingPosition]);

  if (isLoadingRemote && !hasSegments) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
        <p className="text-sm">Loading chapters and reading position...</p>
      </div>
    );
  }

  if (notFoundError && !existingBook && !existingParsed) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center">
        <h1 className="font-serif text-3xl font-medium text-foreground">Book not found</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          This book does not exist in your Reamora library. Upload a PDF, EPUB, or TXT book from Home or Library to
          begin listening.
        </p>
        <Link
          href={ROUTES.APP_HOME}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Home</span>
        </Link>
      </div>
    );
  }

  const parsedBook = parsedBooks[bookId];
  const libraryBook = books.find((b) => b.id === bookId);
  const segments = getReadableSegmentsForBook(bookId, parsedBooks, books);
  const title = parsedBook?.title || libraryBook?.title || "Book";
  const author = parsedBook?.author || libraryBook?.author || "";
  const pageCount = parsedBook?.pageCount ?? null;

  return (
    <HydratedBookPlayer
      key={bookId}
      bookId={bookId}
      title={title}
      author={author}
      pageCount={pageCount}
      segments={segments}
    />
  );
}

export function BookPlayerView({ bookId }: BookPlayerViewProps) {
  return (
    <AuthGuard>
      <BookPlayerLoader bookId={bookId} />
    </AuthGuard>
  );
}
