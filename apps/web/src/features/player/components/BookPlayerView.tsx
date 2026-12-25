"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ListTree,
  Loader2,
  MessageSquareQuote,
  Pause,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AuthGuard } from "@/components/shared/auth-session-provider";
import { Logo } from "@/components/shared/Logo";
import { VoiceModeIcon } from "@/components/shared/VoiceModeIcon";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ROUTES } from "@/constants";
import { StoryCompanionDrawer } from "@/features/companion";
import { VoiceConversationPanel } from "@/features/companion/components/VoiceConversationPanel";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { services } from "@/services";
import {
  getReadableSegmentsForBook,
  mapApiBookToAppBook,
  useLibraryStore,
} from "@/stores";
import { useBookNarration } from "../hooks/use-book-narration";
import { BookPlayerBar } from "./BookPlayerBar";
import { BookReaderPage } from "./BookReaderPage";
import { ChapterTocSidebar } from "./ChapterTocSidebar";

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
  const router = useRouter();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const explainAudioRef = useRef<HTMLAudioElement | null>(null);
  const removeBook = useLibraryStore((s) => s.removeBook);
  const [companionOpen, setCompanionOpen] = useState(false);
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);
  const [tocDesktopOpen, setTocDesktopOpen] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("voice") === "1") {
      void Promise.resolve().then(() => setVoiceMenuOpen(true));
    }
  }, []);
  const [tocMobileOpen, setTocMobileOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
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
    errorMessage,
    setVolume,
    toggleMute,
    togglePlay,
    goToSegment,
    nextSegment,
    previousSegment,
    changeNarrator,
    setPlaybackSpeed,
    seekTo,
    retryCurrentSegment,
    handlePlayStateChange,
    handleTimeUpdate,
    handleLoadedMetadata,
    handleAudioError,
    handleSegmentEnded,
  } = useBookNarration({ bookId, segments, audioRef });

  const progressPct =
    segments.length > 0 ? Math.round(((currentSegmentIndex + 1) / segments.length) * 100) : 0;

  const handleDeleteBook = async () => {
    setIsDeleting(true);
    try {
      await services.library.deleteBook(bookId);
      removeBook(bookId);
      toast.success(`Deleted "${title}".`);
      router.replace(ROUTES.LIBRARY);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete book.");
    } finally {
      setIsDeleting(false);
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

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Top Reader Bar */}
      <header className="sticky top-0 z-20 border-b border-border/80 bg-background/95 px-4 py-3 backdrop-blur-sm sm:px-8">
        <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              href={ROUTES.APP_HOME}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Home</span>
            </Link>

            {segments.length > 0 && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Toggle Chapters sidebar"
                  onClick={() => setTocDesktopOpen((o) => !o)}
                  className="hidden rounded-full text-xs lg:inline-flex"
                >
                  <ListTree className="mr-1.5 h-3.5 w-3.5" />
                  <span>Chapters</span>
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Open Chapters drawer"
                  onClick={() => setTocMobileOpen(true)}
                  className="rounded-full text-xs lg:hidden"
                >
                  <ListTree className="mr-1.5 h-3.5 w-3.5" />
                  <span>Chapters</span>
                </Button>
              </>
            )}
          </div>

          <Logo compact />

          <div className="flex items-center gap-2.5">
            <span className="hidden text-[12px] text-muted-foreground md:inline">
              <span className="font-medium tabular-nums text-foreground">{progressPct}%</span> read
            </span>

            {segments.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isExplaining}
                onClick={() => void handleExplainPassage()}
                className="rounded-full border-border bg-card text-xs font-medium text-foreground hover:bg-secondary/60"
              >
                {isExplaining ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin text-primary" />
                ) : (
                  <MessageSquareQuote className="mr-1.5 h-3.5 w-3.5 text-primary" />
                )}
                <span className="hidden sm:inline">
                  {isExplaining ? "Clarifying..." : "Clarify Aloud"}
                </span>
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCompanionOpen(true)}
              className="rounded-full border-border bg-card text-xs font-medium text-foreground hover:bg-secondary/60"
            >
              <Sparkles className="mr-1.5 h-3.5 w-3.5 text-primary" />
              <span>Story Companion</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={isDeleting}
              aria-label={`Delete ${title}`}
              onClick={() => void handleDeleteBook()}
              className="h-8 w-8 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              {isDeleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content with Chapter Table of Contents Sidebar */}
      <div className="mx-auto flex w-full max-w-[1320px] flex-1">
        {segments.length > 0 && tocDesktopOpen && (
          <div className="hidden w-[268px] shrink-0 lg:block">
            <div className="sticky top-[57px] h-[calc(100vh-128px)]">
              <ChapterTocSidebar
                segments={segments}
                currentSegmentIndex={currentSegmentIndex}
                onSelectChapter={(idx) => goToSegment(idx, isPlaying)}
              />
            </div>
          </div>
        )}

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
          {explanationCard && (
            <div className="mx-auto mb-5 max-w-[74ch] rounded-xl border border-primary/30 bg-card p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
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
                      className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-[11px] font-medium hover:bg-muted"
                    >
                      {explainPlaying ? (
                        <>
                          <Pause className="h-3 w-3 text-primary" />
                          <span>Pause Voice</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3 w-3 text-primary" />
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
                    className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-foreground">
                {explanationCard.explanation}
              </p>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mx-auto mb-5 flex max-w-[74ch] items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive"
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
            <div className="mx-auto max-w-[74ch] rounded-xl border border-border bg-card p-8 text-center">
              <p className="font-serif text-xl text-foreground">No readable text segments yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Upload and parse a PDF document to extract chapters and start Bulbul narration.
              </p>
            </div>
          ) : (
            <BookReaderPage
              title={title}
              author={author}
              segments={segments}
              currentSegmentIndex={currentSegmentIndex}
              pageCount={pageCount}
              onSelectSegment={(idx) => goToSegment(idx, true)}
            />
          )}
        </main>
      </div>

      {/* Mobile Chapter Drawer */}
      <Sheet open={tocMobileOpen} onOpenChange={setTocMobileOpen}>
        <SheetContent side="left" className="w-[290px] p-0">
          <SheetTitle className="sr-only">Table of Contents</SheetTitle>
          <ChapterTocSidebar
            segments={segments}
            currentSegmentIndex={currentSegmentIndex}
            onSelectChapter={(idx) => {
              goToSegment(idx, isPlaying);
              setTocMobileOpen(false);
            }}
            onClose={() => setTocMobileOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <audio
        ref={audioRef}
        onPlaying={() => handlePlayStateChange(true)}
        onPause={() => handlePlayStateChange(false)}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleSegmentEnded}
        onError={handleAudioError}
        className="hidden"
      />

      {segments.length > 0 && (
        <BookPlayerBar
          title={title}
          segmentIndex={currentSegmentIndex}
          totalSegments={segments.length}
          narratorId={narratorId}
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
          onSeek={seekTo}
          onSpeedChange={setPlaybackSpeed}
          onNarratorChange={changeNarrator}
          onVolumeChange={setVolume}
          onToggleMute={toggleMute}
        />
      )}

      {/* Right-Edge Interactive Voice Mode Trigger */}
      {segments.length > 0 && (
        <div className="fixed right-4 top-1/2 z-30 -translate-y-1/2">
          <Button
            type="button"
            onClick={() => setVoiceMenuOpen((v) => !v)}
            aria-label="Open Interactive Voice Mode"
            aria-expanded={voiceMenuOpen}
            className="h-12 gap-2.5 rounded-full border border-primary/35 bg-gradient-to-r from-[#5a3b52] to-[#744b68] px-4 text-primary-foreground shadow-xl ring-1 ring-white/15 transition-transform hover:scale-[1.03] hover:from-[#4b3044] hover:to-[#653f5a]"
          >
            <VoiceModeIcon size={20} />
            <span className="hidden text-xs font-medium tracking-wide sm:inline">Voice Mode</span>
          </Button>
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

      <StoryCompanionDrawer
        open={companionOpen}
        onOpenChange={setCompanionOpen}
        bookId={bookId}
        bookTitle={title}
        bookAuthor={author}
        segments={segments}
        currentSegmentIndex={currentSegmentIndex}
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

        if (progress && !hasSegments) {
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
        if (active && !existingBook) {
          setNotFoundBookId(bookId);
        }
      } finally {
        if (active) setLoadedForBookId(bookId);
      }
    })();

    return () => {
      active = false;
    };
  }, [bookId, hasSegments, existingBook, addUploadedBook, saveParsedBook, saveReadingPosition]);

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
          This book does not exist in your Reamora library. Upload a PDF from Home or Library to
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
