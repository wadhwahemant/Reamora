"use client";

import { BookOpen, X } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { cn } from "@/lib/utils";

export interface TocChapterItem {
  sectionIndex: number;
  title: string;
  firstSegmentIndex: number;
  pageNumber: number | null;
  segmentCount: number;
}

export function extractChaptersFromSegments(
  segments: BookNarrationSegment[]
): TocChapterItem[] {
  const chapters: TocChapterItem[] = [];
  const bySection = new Map<number, TocChapterItem>();

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const existing = bySection.get(seg.sectionIndex);
    if (!existing) {
      const item: TocChapterItem = {
        sectionIndex: seg.sectionIndex,
        title: seg.sectionTitle || `Section ${seg.sectionIndex}`,
        firstSegmentIndex: i,
        pageNumber: seg.pageNumber ?? null,
        segmentCount: 1,
      };
      bySection.set(seg.sectionIndex, item);
      chapters.push(item);
    } else {
      existing.segmentCount += 1;
    }
  }

  return chapters;
}

interface ChapterTocSidebarProps {
  title?: string;
  segments: BookNarrationSegment[];
  currentSegmentIndex: number;
  onSelectChapter: (segmentIndex: number) => void;
  onClose?: () => void;
}

export function ChapterTocSidebar({
  title = "Table of Contents",
  segments,
  currentSegmentIndex,
  onSelectChapter,
  onClose,
}: ChapterTocSidebarProps) {
  const chapters = extractChaptersFromSegments(segments);
  const activeSection = segments[currentSegmentIndex]?.sectionIndex;

  return (
    <aside
      aria-label="Chapter Table of Contents"
      className="flex h-full flex-col border-r border-border bg-card/85"
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-primary" />
          <h2 className="font-serif text-lg font-medium text-foreground">{title}</h2>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chapters"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <ScrollArea className="flex-1 p-3">
        {chapters.length === 0 ? (
          <p className="px-2 py-4 text-xs text-muted-foreground">No chapters detected.</p>
        ) : (
          <nav className="space-y-1">
            {chapters.map((ch) => {
              const isActive = ch.sectionIndex === activeSection;
              return (
                <button
                  key={`${ch.sectionIndex}-${ch.firstSegmentIndex}`}
                  type="button"
                  onClick={() => onSelectChapter(ch.firstSegmentIndex)}
                  aria-current={isActive ? "location" : undefined}
                  className={cn(
                    "flex w-full flex-col rounded-lg px-3 py-2.5 text-left transition-colors",
                    isActive
                      ? "bg-secondary font-medium text-foreground"
                      : "text-foreground/80 hover:bg-muted/70 hover:text-foreground"
                  )}
                >
                  <span className="line-clamp-2 text-[13px] leading-snug">{ch.title}</span>
                  <span className="mt-0.5 text-[11px] text-muted-foreground">
                    {ch.pageNumber ? `Page ${ch.pageNumber} · ` : ""}
                    {ch.segmentCount} {ch.segmentCount === 1 ? "segment" : "segments"}
                  </span>
                </button>
              );
            })}
          </nav>
        )}
      </ScrollArea>
    </aside>
  );
}
