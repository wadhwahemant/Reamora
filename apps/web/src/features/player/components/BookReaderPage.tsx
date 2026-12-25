"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { cn } from "@/lib/utils";

interface BookReaderPageProps {
  title: string;
  author: string;
  segments: BookNarrationSegment[];
  currentSegmentIndex: number;
  pageCount: number | null;
  onSelectSegment: (index: number) => void;
}

export function BookReaderPage({
  title,
  author,
  segments,
  currentSegmentIndex,
  pageCount,
  onSelectSegment,
}: BookReaderPageProps) {
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }, [currentSegmentIndex]);

  const activeSegment = segments[currentSegmentIndex];

  // Determine section boundaries for Previous / Next section navigation
  const sectionStarts = segments.reduce<number[]>((acc, seg, idx) => {
    if (idx === 0 || seg.sectionIndex !== segments[idx - 1].sectionIndex) {
      acc.push(idx);
    }
    return acc;
  }, []);

  const currentSectionPos = sectionStarts.findLastIndex((start) => start <= currentSegmentIndex);
  const prevSectionStart = currentSectionPos > 0 ? sectionStarts[currentSectionPos - 1] : null;
  const nextSectionStart =
    currentSectionPos >= 0 && currentSectionPos + 1 < sectionStarts.length
      ? sectionStarts[currentSectionPos + 1]
      : null;

  return (
    <article className="mx-auto w-full min-w-0 max-w-[74ch] overflow-x-hidden rounded-xl border border-border bg-card px-6 py-8 sm:px-12 sm:py-11">
      {/* Book Title & Metadata Header */}
      <header className="mb-8 border-b border-border/80 pb-6 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
          {activeSegment?.sectionTitle || title}
          {activeSegment?.pageNumber
            ? ` · Page ${activeSegment.pageNumber}${pageCount ? ` of ${pageCount}` : ""}`
            : ""}
        </p>
        <h1 className="mt-2 font-serif text-3xl font-medium tracking-[-0.015em] text-foreground sm:text-4xl">
          {title}
        </h1>
        {author && (
          <p className="mt-1 font-serif text-base italic text-primary">by {author}</p>
        )}
      </header>

      {/* Extracted Book Content */}
      <div className="space-y-4">
        {segments.map((segment, index) => {
          const isActive = index === currentSegmentIndex;
          const isHeading = segment.type === "heading";

          return (
            <button
              key={segment.id}
              ref={isActive ? activeRef : undefined}
              type="button"
              onClick={() => onSelectSegment(index)}
              aria-current={isActive ? "true" : undefined}
              className={cn(
                "block w-full rounded-r-md text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isActive
                  ? "border-l-2 border-primary bg-secondary/65 px-3.5 py-2 -mx-3.5"
                  : "px-1 py-0.5 hover:bg-muted/50"
              )}
            >
              {isHeading ? (
                <h2 className="font-serif text-2xl font-medium leading-snug text-foreground [overflow-wrap:anywhere]">
                  {segment.text}
                </h2>
              ) : (
                <p className="font-serif text-[18.5px] leading-[1.8] text-foreground/95 [overflow-wrap:anywhere]">
                  {segment.text}
                </p>
              )}
            </button>
          );
        })}
      </div>

      {/* Section Navigation */}
      {(prevSectionStart !== null || nextSectionStart !== null) && (
        <footer className="mt-10 flex items-center justify-between border-t border-border/80 pt-5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={prevSectionStart === null}
            onClick={() => prevSectionStart !== null && onSelectSegment(prevSectionStart)}
            className="rounded-full"
          >
            <ChevronLeft className="mr-1 h-4 w-4" />
            <span>Previous Section</span>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={nextSectionStart === null}
            onClick={() => nextSectionStart !== null && onSelectSegment(nextSectionStart)}
            className="rounded-full"
          >
            <span>Next Section</span>
            <ChevronRight className="ml-1 h-4 w-4" />
          </Button>
        </footer>
      )}
    </article>
  );
}
