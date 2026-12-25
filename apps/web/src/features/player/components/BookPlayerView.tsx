"use client";

import Link from "next/link";
import { AlertCircle, ArrowLeft, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import { Logo } from "@/components/shared/Logo";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants";
import { StoryCompanionDrawer } from "@/features/companion";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { getReadableSegmentsForBook, useLibraryStore } from "@/stores";
import { useBookNarration } from "../hooks/use-book-narration";
import { BookPlayerBar } from "./BookPlayerBar";
import { BookReaderPage } from "./BookReaderPage";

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
  const [companionOpen, setCompanionOpen] = useState(false);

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

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Minimal Literary Top Header */}
      <header className="sticky top-0 z-20 border-b border-border/80 bg-background/95 px-5 py-3 backdrop-blur-sm sm:px-8">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4">
          <Link
            href={ROUTES.APP_HOME}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </Link>

          <Logo compact />

          <div className="flex items-center gap-3">
            <span className="hidden text-[12px] text-muted-foreground sm:inline">
              <span className="font-medium tabular-nums text-foreground">{progressPct}%</span> read
            </span>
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
          </div>
        </div>
      </header>

      {/* Main Typeset Book Page */}
      <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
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
            <p className="font-serif text-xl text-foreground">No readable text available</p>
            <p className="mt-1 text-sm text-muted-foreground">
              The parsed document did not contain extractable text segments.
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

      {/* Hidden HTML5 Audio Element */}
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

      {/* Persistent In-Player Audio Controls */}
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

export function BookPlayerView({ bookId }: BookPlayerViewProps) {
  const hasHydrated = useLibraryStore((s) => s.hasHydrated);
  const books = useLibraryStore((s) => s.books);
  const parsedBooks = useLibraryStore((s) => s.parsedBooks);

  if (!hasHydrated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
        <p className="text-sm">Loading book...</p>
      </div>
    );
  }

  const parsedBook = parsedBooks[bookId];
  const libraryBook = books.find((b) => b.id === bookId);

  if (!parsedBook && !libraryBook) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center">
        <h1 className="font-serif text-3xl font-medium text-foreground">Book not found</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          This book is not in your current browser library. Upload a PDF from Home or Explore to
          open it in the Book Player.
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
