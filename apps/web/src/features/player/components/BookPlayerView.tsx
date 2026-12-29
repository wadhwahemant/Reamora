"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ChevronUp,
  Languages,
  Loader2,
  Maximize2,
  Menu,
  Mic,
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
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ROUTES } from "@/constants";
import { StoryCompanionDrawer } from "@/features/companion";
import { VoiceConversationPanel } from "@/features/companion/components/VoiceConversationPanel";
import {
  getNarratorProfileById,
} from "@/features/narrators";
import {
  EnchantedStreakWidget,
  useReadingActivityTracker,
} from "@/features/streaks";
import type { NarratorChattiness } from "@/types";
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
import { useGlobalVoiceControl } from "../hooks/use-global-voice-control";
import { useInteractionPauseManager } from "../hooks/use-interaction-pause";
import {
  buildSkippedSegmentSet,
  classifyBookSegments,
  findNextEligibleSegmentIndex,
  getActiveSkippableSection,
} from "../utils/content-filtering";
import { AppearanceStudioDialog } from "./AppearanceStudioDialog";
import { TranslateBookDialog } from "./TranslateBookDialog";
import { AskYourNarratorPanel } from "./AskYourNarratorPanel";
import { BookPlayerBar } from "./BookPlayerBar";
import { BookReaderPage } from "./BookReaderPage";
import { ChapterTocSidebar } from "./ChapterTocSidebar";
import { ContentPreferencesDialog } from "./ContentPreferencesDialog";
import { GlobalVoiceControlOverlay } from "./GlobalVoiceControlOverlay";

interface BookPlayerViewProps {
  bookId: string;
}

interface HydratedBookPlayerProps {
  bookId: string;
  bookLanguage?: string;
  title: string;
  author: string;
  pageCount: number | null;
  segments: BookNarrationSegment[];
}

function HydratedBookPlayer({
  bookId,
  bookLanguage,
  title,
  author,
  pageCount,
  segments,
}: HydratedBookPlayerProps) {
  const router = useRouter();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const readerContainerRef = useRef<HTMLDivElement | null>(null);
  const reactionAudioRef = useRef<HTMLAudioElement | null>(null);
  const explainAudioRef = useRef<HTMLAudioElement | null>(null);
  const [companionOpen, setCompanionOpen] = useState(false);
  const [askNarratorOpen, setAskNarratorOpen] = useState(false);
  const [pausedSnapshot, setPausedSnapshot] = useState<PlaybackSnapshot | null>(null);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [translateOpen, setTranslateOpen] = useState(false);
  const [activeTranslatedLang, setActiveTranslatedLang] = useState<string | null>(null);
  const [translationsMap, setTranslationsMap] = useState<Record<string, string>>({});
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);
  const [mobileChromeHidden, setMobileChromeHidden] = useState(false);

  const displayedSegments = useMemo(() => {
    if (!activeTranslatedLang || Object.keys(translationsMap).length === 0) {
      return segments;
    }
    return segments.map((seg) =>
      translationsMap[seg.id] ? { ...seg, text: translationsMap[seg.id] } : seg
    );
  }, [segments, activeTranslatedLang, translationsMap]);

  const userId = useAuthStore((s) => s.user?.id);
  const {
    readerAppearance,
    syncReaderAppearanceForUser,
    setReaderAppearance,
    contentFilterPreferences,
    narratorChattiness,
    setNarratorChattiness,
  } = useSettingsStore();

  useEffect(() => {
    syncReaderAppearanceForUser(userId);
  }, [userId, syncReaderAppearanceForUser]);

  const resolvedAppearance = resolveReaderAppearance(readerAppearance);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const [playerExpanded, setPlayerExpanded] = useState(false);
  const [contentPrefsOpen, setContentPrefsOpen] = useState(false);
  const [showSkippedSections, setShowSkippedSections] = useState(false);
  const [isFullscreenReading, setIsFullscreenReading] = useState(false);
  const [navigationRevision, setNavigationRevision] = useState(0);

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

  const [pageInfo, setPageInfo] = useState<{ currentPage: number; totalPages: number }>({
    currentPage: 1,
    totalPages: 1,
  });
  const [requestedPage, setRequestedPage] = useState<{
    pageNumber: number;
    lineNumber?: number;
    autoPlay?: boolean;
    seq: number;
  } | null>(null);
  const pendingPageResolversRef = useRef<
    Map<number, (res: { ok: boolean; pageNumber: number; totalPages: number; error?: string }) => void>
  >(new Map());
  const handledPageTargetSeqRef = useRef<number | null>(null);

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
    const params = new URLSearchParams(window.location.search);
    if (params.get("voice") === "1") {
      void Promise.resolve().then(() => setVoiceMenuOpen(true));
    }
    const langParam = params.get("lang")?.trim();
    if (langParam) {
      void services.translation
        .getTranslatedSegmentsMap(bookId, langParam)
        .then((map) => {
          if (Object.keys(map).length > 0) {
            setActiveTranslatedLang(langParam);
            setTranslationsMap(map);
          }
        })
        .catch(() => undefined);
    }
  }, [bookId]);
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
    activeSentenceOverride,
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
    narrators: availableNarrators,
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
    bookLanguage: activeTranslatedLang || bookLanguage,
    segments: displayedSegments,
    audioRef,
    reactionAudioRef,
    skippedSegmentIndices,
  });

  const { notifyReaderInteraction } = useReadingActivityTracker({
    bookId,
    isPlaying,
    audioRef,
  });

  const [pendingVoiceQuestion, setPendingVoiceQuestion] = useState<{
    id: number;
    text: string;
  } | null>(null);

  const { beginInteraction, endInteraction, updateSnapshotTarget } = useInteractionPauseManager({
    isPlaying,
    pauseAtCurrentPosition,
    resumeFromSnapshot,
  });

  const handleCompanionOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        beginInteraction("story-companion");
      } else {
        endInteraction("story-companion");
      }
      setCompanionOpen(nextOpen);
    },
    [beginInteraction, endInteraction]
  );

  const handleAppearanceOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        beginInteraction("appearance-studio");
      } else {
        endInteraction("appearance-studio");
      }
      setAppearanceOpen(nextOpen);
    },
    [beginInteraction, endInteraction]
  );

  const handleNavigateToPageTarget = useCallback(
    (target: {
      seq: number;
      pageNumber: number;
      totalPages: number;
      segmentIndex: number;
      sentenceIndex?: number;
      ratio?: number;
      autoPlay?: boolean;
    }) => {
      if (handledPageTargetSeqRef.current === target.seq) return;
      handledPageTargetSeqRef.current = target.seq;
      updateSnapshotTarget(target.segmentIndex, 0);
      goToSegment(
        target.segmentIndex,
        Boolean(target.autoPlay),
        target.ratio ?? 0,
        target.sentenceIndex
      );
      const resolver = pendingPageResolversRef.current.get(target.seq);
      if (resolver) {
        pendingPageResolversRef.current.delete(target.seq);
        resolver({
          ok: true,
          pageNumber: target.pageNumber,
          totalPages: target.totalPages,
        });
      }
    },
    [goToSegment, updateSnapshotTarget]
  );

  useEffect(() => {
    if (companionOpen) {
      beginInteraction("story-companion");
    } else {
      endInteraction("story-companion");
    }
  }, [companionOpen, beginInteraction, endInteraction]);

  useEffect(() => {
    if (appearanceOpen) {
      beginInteraction("appearance-studio");
    } else {
      endInteraction("appearance-studio");
    }
  }, [appearanceOpen, beginInteraction, endInteraction]);

  const voiceControl = useGlobalVoiceControl({
    bookId,
    bookTitle: title,
    beginInteraction,
    endInteraction,
    actionContext: {
      segments,
      currentSegmentIndex,
      currentPage: pageInfo.currentPage,
      totalPages: pageInfo.totalPages,
      isPlaying,
      volume,
      playbackSpeed,
      narratorId,
      narrators: availableNarrators,
      readerAppearance,
      togglePlay,
      pauseAtCurrentPosition: () => {
        void pauseAtCurrentPosition();
      },
      resumeFromSnapshot: async () => {
        await togglePlay();
      },
      goToSegment,
      goToReaderPage: (
        pageNumber: number,
        options?: { lineNumber?: number; autoPlay?: boolean }
      ) =>
        new Promise((resolve) => {
          if (segments.length === 0) {
            resolve({
              ok: false,
              pageNumber: 1,
              totalPages: 1,
              error: "Book pages are not loaded yet.",
            });
            return;
          }
          const clamped = Math.min(Math.max(1, pageNumber), Math.max(1, pageInfo.totalPages));
          const seq = Date.now() + Math.random();
          pendingPageResolversRef.current.set(seq, resolve);
          setRequestedPage({
            pageNumber: clamped,
            lineNumber: options?.lineNumber,
            autoPlay: options?.autoPlay,
            seq,
          });
          window.setTimeout(() => {
            const pending = pendingPageResolversRef.current.get(seq);
            if (pending) {
              pendingPageResolversRef.current.delete(seq);
              pending({
                ok: false,
                pageNumber: pageInfo.currentPage,
                totalPages: pageInfo.totalPages,
                error: "Timed out waiting for target reader page to render.",
              });
            }
          }, 1500);
        }),
      nextSegment,
      previousSegment,
      setVolume,
      setPlaybackSpeed,
      changeNarrator,
      updateReaderAppearance: (patch) => setReaderAppearance(patch, userId),
      openAppearanceStudio: () => handleAppearanceOpenChange(true),
      openStoryCompanionWithQuestion: (q) => {
        setPendingVoiceQuestion({ id: Date.now(), text: q });
        handleCompanionOpenChange(true);
      },
      enterFullscreen: async () => {
        if (typeof document === "undefined") {
          return { ok: false, error: "Fullscreen is not available in this environment." };
        }
        if (document.fullscreenElement) {
          return { ok: true };
        }
        const target = readerContainerRef.current ?? document.documentElement;
        if (typeof target?.requestFullscreen !== "function") {
          return { ok: false, error: "Browser fullscreen API is not supported." };
        }
        try {
          await target.requestFullscreen();
          const active = Boolean(document.fullscreenElement);
          if (active) setIsFullscreenReading(true);
          return active
            ? { ok: true }
            : {
              ok: false,
              error:
                "Browser blocked automatic fullscreen without a direct click. Please click the Fullscreen icon in the top-right header.",
            };
        } catch (err) {
          return {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : "Browser blocked automatic fullscreen without a direct click.",
          };
        }
      },
      exitFullscreen: async () => {
        if (typeof document === "undefined") return { ok: true };
        try {
          if (document.fullscreenElement) {
            await document.exitFullscreen();
          }
          setIsFullscreenReading(false);
          return { ok: true };
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : "Could not exit fullscreen.",
          };
        }
      },
      goToDashboard: () => {
        void pauseAtCurrentPosition();
        router.push(ROUTES.APP_HOME);
      },
    },
  });

  useEffect(() => {
    notifyReaderInteraction();
  }, [pageInfo.currentPage, notifyReaderInteraction]);

  const activeSkippableSection = useMemo(
    () => getActiveSkippableSection(segments, currentSegmentIndex),
    [segments, currentSegmentIndex]
  );

  const handleSkipToStory = useCallback(() => {
    if (!activeSkippableSection) return;
    const targetIdx = activeSkippableSection.nextMainIndex;
    if (pendingPageResolversRef.current.size > 0) {
      for (const resolver of pendingPageResolversRef.current.values()) {
        resolver({
          ok: false,
          pageNumber: pageInfo.currentPage,
          totalPages: pageInfo.totalPages,
          error: "Cancelled by Skip to story.",
        });
      }
      pendingPageResolversRef.current.clear();
    }
    setRequestedPage(null);
    updateSnapshotTarget(targetIdx, 0);
    setNavigationRevision((rev) => rev + 1);
    goToSegment(targetIdx, isPlaying);
  }, [
    activeSkippableSection,
    goToSegment,
    isPlaying,
    pageInfo.currentPage,
    pageInfo.totalPages,
    updateSnapshotTarget,
  ]);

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

      const isVoiceShortcut =
        e.key === "CapsLock" ||
        e.code === "CapsLock" ||
        (e.altKey && (e.code === "Space" || e.key === "v" || e.key === "V"));

      if (isVoiceShortcut && !e.ctrlKey && !e.metaKey) {
        if ((e.key === "CapsLock" || e.code === "CapsLock") && e.altKey) return;
        e.preventDefault();
        if (!e.repeat) {
          void voiceControl.startHoldToTalk();
        }
        return;
      }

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
    const handleKeyUp = (e: KeyboardEvent) => {
      if (
        e.key === "CapsLock" ||
        e.code === "CapsLock" ||
        e.code === "Space" ||
        e.key === "v" ||
        e.key === "V"
      ) {
        if (voiceControl.phase === "LISTENING" || e.key === "CapsLock" || e.code === "CapsLock") {
          voiceControl.stopHoldToTalk();
        }
      }
    };
    const handleWindowBlur = () => {
      if (voiceControl.phase === "LISTENING") {
        voiceControl.cancelVoiceControl();
      }
    };
    const handleVisibilityChange = () => {
      if (document.hidden && voiceControl.phase === "LISTENING") {
        voiceControl.cancelVoiceControl();
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("keyup", handleKeyUp, true);
    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("keyup", handleKeyUp, true);
      window.removeEventListener("blur", handleWindowBlur);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [
    askNarratorOpen,
    voiceControl,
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
        setIsFullscreenReading(Boolean(document.fullscreenElement));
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

  const activeNarratorProfile =
    availableNarrators.find((n) => n.id === narratorId) ?? getNarratorProfileById(narratorId);
  const activeNarratorShortName = activeNarratorProfile.name.split(" ")[0] || activeNarratorProfile.name;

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
        <header
          className={cn(
            "relative z-20 mx-auto w-full max-w-[1280px] shrink-0 items-center justify-between gap-2 px-3 pb-1.5 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-8 sm:py-2.5",
            mobileChromeHidden && !playerExpanded ? "hidden md:flex" : "flex"
          )}
        >
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Link
              href={ROUTES.APP_HOME}
              aria-label="Back to Dashboard"
              title="Back to Dashboard"
              className={cn(
                "inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-full border text-xs font-medium backdrop-blur-sm transition-colors md:w-auto md:px-3.5",
                headerPillClass
              )}
            >
              <ArrowLeft className="h-4 w-4" />
              <span className={segments.length > 0 ? "hidden md:inline" : ""}>Dashboard</span>
            </Link>
            {segments.length > 0 && (
              <button
                type="button"
                aria-label="Toggle Chapters sidebar"
                aria-expanded={chaptersOpen}
                onClick={() => setChaptersOpen((open) => !open)}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium backdrop-blur-sm transition-colors min-[360px]:px-3 sm:gap-2 sm:px-4",
                  headerPillClass
                )}
              >
                <Menu className="h-4 w-4 shrink-0" />
                <span className="hidden min-[360px]:inline">Chapters</span>
              </button>
            )}
          </div>

          {/* Mobile compact narrator status pill */}
          {segments.length > 0 && (
            <button
              type="button"
              onClick={() => setPlayerExpanded(true)}
              aria-label={`Narrator: ${activeNarratorProfile.name}. Open player controls`}
              className={cn(
                "inline-flex h-8 min-w-0 max-w-[140px] items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-medium backdrop-blur-sm transition-colors md:hidden",
                headerPillClass
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "h-1.5 w-1.5 shrink-0 rounded-full",
                  isPlaying
                    ? "animate-pulse bg-emerald-400"
                    : isGenerating
                      ? "animate-pulse bg-amber-400"
                      : "bg-[#cfaee0]"
                )}
              />
              <span className="truncate">{activeNarratorShortName}</span>
              {playbackSpeed !== 1 && (
                <span className="shrink-0 tabular-nums opacity-75">{playbackSpeed}x</span>
              )}
            </button>
          )}

          {/* Desktop Reamora wordmark */}
          <Link
            href={ROUTES.APP_HOME}
            className="hidden items-center gap-2 font-serif text-lg font-medium tracking-wide transition-opacity hover:opacity-85 md:inline-flex"
          >
            <Sparkles
              className={cn(
                "h-4 w-4",
                resolvedAppearance.isLightBackground ? "text-[#5b3f63]" : "text-[#e2cde8]"
              )}
            />
            <span>Reamora</span>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <EnchantedStreakWidget
              compact
              isLightBackdrop={resolvedAppearance.isLightBackground}
            />

            {segments.length > 0 && (
              <button
                type="button"
                aria-label="Enter full-screen reading mode"
                title="Full-screen reading mode"
                onClick={toggleFullscreenReading}
                className={cn(
                  "hidden h-9 w-9 items-center justify-center rounded-full border backdrop-blur-sm transition-colors md:inline-flex",
                  headerPillClass
                )}
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              aria-label="Open Story Companion"
              onClick={() => handleCompanionOpenChange(true)}
              className={cn(
                "inline-flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-sm transition-colors",
                headerPillClass
              )}
            >
              <Sparkles className="h-4 w-4" />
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
            ? "relative z-10 flex min-h-0 w-full flex-1 flex-col items-center justify-center p-1.5 sm:p-2"
            : cn(
              "relative z-10 mx-auto flex min-h-0 w-full max-w-[1240px] flex-1 flex-col items-center justify-center px-1.5 pt-0.5 sm:px-8 sm:pt-1 md:pb-16",
              mobileChromeHidden && !playerExpanded
                ? "pb-[max(0.5rem,env(safe-area-inset-bottom))]"
                : "pb-[calc(5.25rem+env(safe-area-inset-bottom))]"
            )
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

        {segments.length === 0 ? (
          <div className="mx-auto max-w-[560px] rounded-2xl border border-[#d6c5ba] bg-[#f7efe6] p-8 text-center text-[#261c24] shadow-xl">
            <p className="font-serif text-xl font-medium">No readable text segments yet</p>
            <p className="mt-1.5 text-sm text-[#6a5866]">
              Upload and parse a PDF document to extract chapters and start Bulbul narration.
            </p>
          </div>
        ) : (
          <div
            className={cn(
              "flex min-h-0 w-full flex-1 flex-col items-center justify-center",
              !isFullscreenReading && "py-1"
            )}
          >
            <BookReaderPage
              title={title}
              author={author}
              segments={displayedSegments}
              currentSegmentIndex={currentSegmentIndex}
              isPlaying={isPlaying}
              pageCount={pageCount}
              currentTime={currentTime}
              duration={duration}
              selectedSentenceIndex={activeSentenceOverride}
              fullScreen={isFullscreenReading}
              typography={resolvedAppearance.typography}
              hiddenSegmentIndices={hiddenSegmentIndices}
              navigationRevision={navigationRevision}
              onPageInfoChange={handlePageInfoChange}
              requestedPage={requestedPage}
              onNavigateToPageTarget={handleNavigateToPageTarget}
              onPageJump={(firstSegIdx) => {
                notifyReaderInteraction();
                const eligible =
                  findNextEligibleSegmentIndex(
                    firstSegIdx,
                    segments.length,
                    skippedSegmentIndices
                  ) ?? firstSegIdx;
                updateSnapshotTarget(eligible, 0);
                goToSegment(eligible, isPlaying);
              }}
              onSelectSegment={(idx, sentenceIdx, ratio) => {
                notifyReaderInteraction();
                goToSegment(idx, true, ratio ?? 0, sentenceIdx);
              }}
              mobileChromeHidden={mobileChromeHidden}
              onToggleMobileChrome={() => setMobileChromeHidden((hidden) => !hidden)}
            />
          </div>
        )}
      </main>

      {activeReaction && !isFullscreenReading && (
        <aside
          role="status"
          aria-label="Living Narrator Reaction"
          className="fixed left-3 right-3 top-14 z-30 rounded-2xl border border-[#d6c5ba] bg-[#fbf7f2]/95 p-3.5 text-[#231921] shadow-[0_18px_42px_-12px_rgba(35,25,33,0.38)] backdrop-blur-md sm:left-auto sm:right-4 sm:top-20 sm:w-[340px] sm:p-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-medium text-[#4a354d]">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#684979]" />
              <span className="truncate font-semibold text-[#231921]">
                {(availableNarrators.find((n) => n.id === narratorId) ??
                  getNarratorProfileById(narratorId)).name}
              </span>
              {activeReaction.emotion && (
                <span className="rounded-full border border-[#cbb7d4] bg-[#efe5f3] px-2 py-0.5 text-[10px] font-medium capitalize text-[#593a67]">
                  {activeReaction.emotion}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={skipReaction}
              aria-label="Skip Reaction"
              title="Skip Reaction"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#6a5866] transition-colors hover:bg-[#eadfd6] hover:text-[#231921]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="mt-1 text-[10.5px] font-medium text-[#6a5866]">
            {isPlayingReaction ? "Speaking Commentary" : "Commentary Paused"}
          </p>

          <p className="mt-2 font-serif text-[13.5px] italic leading-relaxed text-[#261c24]">
            &ldquo;{activeReaction.reactionText}&rdquo;
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#e7dad0] pt-2.5">
            {activeReaction.audioUrl && (
              <>
                <button
                  type="button"
                  onClick={toggleReactionPlay}
                  className="inline-flex items-center gap-1 rounded-full border border-[#d6c5ba] bg-white px-2.5 py-1 text-[11px] font-medium text-[#231921] transition-colors hover:bg-[#f2e8df]"
                >
                  {isPlayingReaction ? (
                    <>
                      <Pause className="h-3 w-3 text-[#684979]" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3 w-3 text-[#684979]" />
                      <span>Play</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={replayReaction}
                  className="inline-flex items-center gap-1 rounded-full border border-[#d6c5ba] bg-white px-2.5 py-1 text-[11px] font-medium text-[#231921] transition-colors hover:bg-[#f2e8df]"
                >
                  <RotateCcw className="h-3 w-3 text-[#684979]" />
                  <span>Replay</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={skipReaction}
              className="ml-auto inline-flex items-center gap-1 rounded-full border border-[#cbb7d4] bg-[#efe5f3] px-2.5 py-1 text-[11px] font-medium text-[#593a67] transition-colors hover:bg-[#e5d5ec]"
            >
              <span>Skip Reaction</span>
            </button>
          </div>
        </aside>
      )}

      {/* Contextual Skip to Story Button */}
      {segments.length > 0 && activeSkippableSection && !isFullscreenReading && (
        <div className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-1/2 z-30 -translate-x-1/2 md:bottom-16">
          <button
            type="button"
            data-testid="skip-intro-button"
            onClick={(e) => {
              e.stopPropagation();
              handleSkipToStory();
            }}
            className="inline-flex items-center gap-2 rounded-full border border-[#cfaee0]/50 bg-[#2a1a38]/92 px-4 py-2 text-xs font-medium text-[#f5ebf7] shadow-lg backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-[#cfaee0]/80 hover:bg-[#3a254d]"
          >
            <span>{activeSkippableSection.label}</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      )}

      {/* Mobile Cohesive Bottom Narrator Dock */}
      {segments.length > 0 && !playerExpanded && !isFullscreenReading && !mobileChromeHidden && (
        <div className="fixed inset-x-3 bottom-[max(0.6rem,env(safe-area-inset-bottom))] z-30 md:hidden">
          <div className="mx-auto flex max-w-[440px] items-center justify-between gap-2 rounded-[26px] border border-[#cfaee0]/25 bg-[#22162d]/94 px-2.5 py-2 text-[#f7efe6] shadow-[0_14px_36px_rgba(10,4,16,0.55)] backdrop-blur-xl">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <button
                type="button"
                onClick={() => void togglePlay()}
                disabled={isGenerating}
                aria-label={
                  isGenerating
                    ? "Generating narration"
                    : isPlaying
                      ? "Pause narration"
                      : "Play narration"
                }
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#5b3f63] text-[#faf6f2] shadow-md ring-1 ring-[#e2cde8]/40 transition-transform active:scale-95 disabled:opacity-70"
              >
                {isGenerating ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="h-5 w-5 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-5 w-5 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setPlayerExpanded(true)}
                aria-label="Open full audio player"
                className="min-w-0 flex-1 text-left"
              >
                <p className="truncate text-xs font-semibold text-[#f7efe6]">
                  {activeNarratorProfile.name}
                </p>
                <p className="truncate text-[11px] tabular-nums text-[#d6c2df]">
                  {Math.round(bookProgressPercentage)}% · {playbackSpeed}x
                  {activeEmotion?.emotion && activeEmotion.emotion !== "neutral"
                    ? ` · ${activeEmotion.emotion}`
                    : ""}
                </p>
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-label="Voice Mode"
                title="Voice Mode"
                onClick={() => void voiceControl.startHoldToTalk()}
                className="inline-flex h-9 w-9 touch-manipulation items-center justify-center rounded-full border border-white/12 bg-white/8 text-[#e2cde8] transition-colors active:bg-white/18"
              >
                <Mic className="h-4 w-4" />
              </button>

              <button
                type="button"
                aria-label="Translate Book"
                title="Translate Book"
                onClick={() => setTranslateOpen(true)}
                className={cn(
                  "inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors",
                  activeTranslatedLang
                    ? "border-primary/60 bg-primary text-primary-foreground"
                    : "border-white/12 bg-white/8 text-[#f7efe6] active:bg-white/18"
                )}
              >
                <Languages className="h-4 w-4" />
              </button>

              <button
                type="button"
                aria-label="Appearance Studio"
                title="Reader & Living Narrator Settings"
                onClick={() => handleAppearanceOpenChange(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/8 text-[#f7efe6] transition-colors active:bg-white/18"
              >
                <Settings className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setPlayerExpanded(true)}
                aria-label="Expand audio player"
                title="Expand audio player"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/8 text-[#f7efe6] transition-colors active:bg-white/18"
              >
                <ChevronUp className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Minimal Three-Part Bottom Controls (Desktop) */}
      {segments.length > 0 && !playerExpanded && !isFullscreenReading && (
        <div className="fixed bottom-3 left-1/2 z-30 hidden -translate-x-1/2 items-center justify-center gap-3.5 md:flex">
          {/* LEFT — Translate Book */}
          <button
            type="button"
            aria-label="Translate Book"
            title="Translate Book"
            onClick={() => setTranslateOpen(true)}
            className={cn(
              "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border shadow-md backdrop-blur-md transition-colors",
              activeTranslatedLang
                ? "border-primary/60 bg-primary text-primary-foreground"
                : "border-white/15 bg-[#2d2136]/85 text-[#f7efe6] hover:bg-[#3c2d48]"
            )}
          >
            <Languages className="h-4 w-4" />
          </button>

          {/* CENTRE — Prominent Circular Expand Book Player */}
          <button
            type="button"
            onClick={() => setPlayerExpanded(true)}
            aria-label="Open audio player"
            aria-expanded={false}
            title="Expand audiobook player"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#5b3f63] text-[#faf6f2] shadow-[0_10px_28px_rgba(14,7,20,0.45)] ring-2 ring-[#e2cde8]/45 transition-all duration-200 hover:scale-105 hover:bg-[#4b3352] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e2cde8]"
          >
            <ChevronUp className="h-5 w-5" />
          </button>

          {/* RIGHT — Settings */}
          <button
            type="button"
            aria-label="Appearance Studio"
            title="Reader & Living Narrator Settings"
            onClick={() => handleAppearanceOpenChange(true)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#2d2136]/85 text-[#f7efe6] shadow-md backdrop-blur-md transition-colors hover:bg-[#3c2d48]"
          >
            <Settings className="h-4 w-4" />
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
              const selectedSeg = displayedSegments[idx];
              let targetIdx = idx;
              if (hiddenSegmentIndices?.has(idx) && selectedSeg) {
                const firstVisibleInChapter = displayedSegments.findIndex(
                  (s, i) =>
                    !hiddenSegmentIndices.has(i) &&
                    (s.chapterId && selectedSeg.chapterId
                      ? s.chapterId === selectedSeg.chapterId
                      : s.sectionIndex === selectedSeg.sectionIndex)
                );
                if (firstVisibleInChapter >= 0) {
                  targetIdx = firstVisibleInChapter;
                }
              }

              // Cancel obsolete pending page-navigation requests
              if (pendingPageResolversRef.current.size > 0) {
                for (const resolver of pendingPageResolversRef.current.values()) {
                  resolver({
                    ok: false,
                    pageNumber: pageInfo.currentPage,
                    totalPages: pageInfo.totalPages,
                    error: "Cancelled by chapter selection.",
                  });
                }
                pendingPageResolversRef.current.clear();
              }
              setRequestedPage(null);
              updateSnapshotTarget(targetIdx, 0);
              setNavigationRevision((rev) => rev + 1);
              goToSegment(targetIdx, isPlaying);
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
        onDurationChange={handleLoadedMetadata}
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
        <div className="animate-in slide-in-from-bottom-4 fade-in duration-200">
          <BookPlayerBar
            title={title}
            segmentIndex={currentSegmentIndex}
            totalSegments={segments.length}
            currentPage={pageInfo.currentPage}
            totalPages={pageInfo.totalPages}
            bookProgressPercentage={bookProgressPercentage}
            narratorId={narratorId}
            bookLanguage={bookLanguage}
            narrators={availableNarrators}
            activeEmotion={activeEmotion}
            narratorChattiness={narratorChattiness}
            activeReaction={activeReaction}
            isPlayingReaction={isPlayingReaction}
            onChattinessChange={(nextLevel: NarratorChattiness) => {
              setNarratorChattiness(nextLevel);
              void services.settings
                .updatePreferences({ narratorChattiness: nextLevel })
                .catch(() => undefined);
              toast.success(`Living Narrator set to ${nextLevel.toLowerCase()}.`);
            }}
            onSkipReaction={skipReaction}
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
        </div>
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
        onOpenChange={handleAppearanceOpenChange}
      />

      <TranslateBookDialog
        open={translateOpen}
        onOpenChange={setTranslateOpen}
        bookId={bookId}
        bookTitle={title}
        bookAuthor={author}
        activeChapterNumber={segments[currentSegmentIndex]?.sectionIndex}
        activeLanguage={activeTranslatedLang}
        onSelectLanguage={(langCode, map) => {
          setActiveTranslatedLang(langCode);
          setTranslationsMap(map);
        }}
        onSelectNarrator={(id) => changeNarrator(id)}
      />

      <ContentPreferencesDialog
        open={contentPrefsOpen}
        onOpenChange={setContentPrefsOpen}
        bookTitle={title}
        detectedSections={detectedSections}
      />

      <StoryCompanionDrawer
        open={companionOpen}
        onOpenChange={handleCompanionOpenChange}
        bookId={bookId}
        bookTitle={title}
        bookAuthor={author}
        segments={segments}
        currentSegmentIndex={currentSegmentIndex}
        pendingVoiceQuestion={pendingVoiceQuestion}
      />

      <GlobalVoiceControlOverlay
        phase={voiceControl.phase}
        statusMessage={voiceControl.statusMessage}
        transcript={voiceControl.transcript}
        showOnboardingHint={voiceControl.showOnboardingHint}
        permissionState={voiceControl.permissionState}
        platform={voiceControl.platform}
        canUndo={voiceControl.canUndo}
        onStartListening={() => void voiceControl.startHoldToTalk()}
        onStopAndSend={voiceControl.stopHoldToTalk}
        onRetry={voiceControl.retryLastTranscript}
        onCancel={voiceControl.cancelVoiceControl}
        onUndo={voiceControl.undoLastSettingChange}
      />

      <AskYourNarratorPanel
        open={askNarratorOpen}
        bookId={bookId}
        bookTitle={title}
        segments={displayedSegments}
        currentSegmentIndex={currentSegmentIndex}
        narratorId={narratorId}
        targetLanguage={activeTranslatedLang}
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

        const sortedChapters = [...chapters].sort(
          (a, b) => (a.chapterNumber ?? 0) - (b.chapterNumber ?? 0)
        );
        const sortedApiSegments = [...apiSegments].sort(
          (a, b) => (a.segmentIndex ?? 0) - (b.segmentIndex ?? 0)
        );

        const chapterTitleById = new Map(sortedChapters.map((c) => [c.id, c.title]));
        const chapterOrderById = new Map(
          sortedChapters.map((c, orderIdx) => [
            c.id,
            c.chapterNumber && c.chapterNumber > 0 ? c.chapterNumber : orderIdx + 1,
          ])
        );

        const mappedSegments: BookNarrationSegment[] = sortedApiSegments.map((seg, idx) => ({
          id: seg.id,
          index: idx,
          chapterId: seg.chapterId ?? undefined,
          sectionIndex: seg.chapterId ? (chapterOrderById.get(seg.chapterId) ?? 1) : 1,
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
  const bookLanguage = parsedBook?.language || "en-IN";
  const pageCount = parsedBook?.pageCount ?? null;

  return (
    <HydratedBookPlayer
      key={bookId}
      bookId={bookId}
      bookLanguage={bookLanguage}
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
