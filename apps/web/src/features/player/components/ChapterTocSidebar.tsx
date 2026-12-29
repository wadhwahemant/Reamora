"use client";

import { BookOpen, Filter, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { BookNarrationSegment } from "@/lib/book-parser";
import { cn } from "@/lib/utils";

export interface TocChapterItem {
  key: string;
  chapterId?: string;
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
  const byKey = new Map<string, TocChapterItem>();

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const key = seg.chapterId ? `id:${seg.chapterId}` : `sec:${seg.sectionIndex}`;
    const existing = byKey.get(key);
    if (!existing) {
      const item: TocChapterItem = {
        key,
        chapterId: seg.chapterId,
        sectionIndex: seg.sectionIndex,
        title: seg.sectionTitle || `Section ${seg.sectionIndex}`,
        firstSegmentIndex: i,
        pageNumber: seg.pageNumber ?? null,
        segmentCount: 1,
      };
      byKey.set(key, item);
      chapters.push(item);
    } else {
      existing.segmentCount += 1;
    }
  }

  return chapters;
}

interface ChapterTocSidebarProps {
  title?: string;
  bookTitle?: string;
  segments: BookNarrationSegment[];
  currentSegmentIndex: number;
  skippedSectionIndices?: Set<number>;
  hideSkipped?: boolean;
  showSkippedSections?: boolean;
  onToggleShowSkipped?: () => void;
  onOpenContentPreferences?: () => void;
  onSelectChapter: (segmentIndex: number) => void;
  onClose?: () => void;
}

export function ChapterTocSidebar({
  title = "Table of Contents",
  bookTitle,
  segments,
  currentSegmentIndex,
  skippedSectionIndices,
  hideSkipped = false,
  showSkippedSections = false,
  onToggleShowSkipped,
  onOpenContentPreferences,
  onSelectChapter,
  onClose,
}: ChapterTocSidebarProps) {
  const chapters = extractChaptersFromSegments(segments);
  const skippedCount = chapters.filter((ch) =>
    skippedSectionIndices?.has(ch.sectionIndex)
  ).length;
  const visibleChapters =
    hideSkipped && !showSkippedSections
      ? chapters.filter((ch) => !skippedSectionIndices?.has(ch.sectionIndex))
      : chapters;
  const activeSegment = segments[currentSegmentIndex];
  const activeChapterKey = activeSegment
    ? activeSegment.chapterId
      ? `id:${activeSegment.chapterId}`
      : `sec:${activeSegment.sectionIndex}`
    : null;
  const activeChapterPos = Math.max(
    0,
    chapters.findIndex((ch) => ch.key === activeChapterKey)
  );
  const progressPct =
    segments.length > 0
      ? Math.min(100, Math.round(((currentSegmentIndex + 1) / segments.length) * 100))
      : 0;

  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const el = activeItemRef.current;
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [activeChapterKey]);

  return (
    <aside
      aria-label="Chapter Table of Contents"
      data-testid="chapter-toc-sidebar"
      className="flex h-full max-h-dvh min-h-0 flex-col overflow-hidden bg-[#f7efe6] text-[#231921]"
    >
      {/* Fixed Top Header */}
      <header className="shrink-0 border-b border-[#dfd0c4] bg-[#f5ebe2] px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 shrink-0 text-[#725779]" strokeWidth={1.75} />
              <h2 className="font-serif text-xl font-medium tracking-tight text-[#231921]">
                {title}
              </h2>
            </div>
            {bookTitle && (
              <p className="mt-1 truncate text-xs text-[#6a5866]">{bookTitle}</p>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {onOpenContentPreferences && (
              <button
                type="button"
                onClick={onOpenContentPreferences}
                aria-label="Content Preferences"
                title="Content Preferences"
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[#d6c5ba] bg-[#f7efe8] px-2.5 text-[11px] font-medium text-[#594654] transition-colors hover:bg-[#eadcd2]"
              >
                <Filter className="h-3 w-3" />
                <span>Filter</span>
              </button>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Table of Contents"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#6a5866] transition-colors hover:bg-[#eadfd6] hover:text-[#231921]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] font-medium text-[#7a6774]">
          <span>
            {chapters.length} {chapters.length === 1 ? "chapter" : "chapters"}
          </span>
          {chapters.length > 0 && (
            <span>
              Chapter {activeChapterPos + 1} of {chapters.length}
            </span>
          )}
        </div>
        {hideSkipped && skippedCount > 0 && onToggleShowSkipped && (
          <button
            type="button"
            onClick={onToggleShowSkipped}
            className="mt-2 text-[11px] font-medium text-[#725779] hover:underline"
          >
            {showSkippedSections
              ? "Hide skipped sections"
              : `Show skipped sections (${skippedCount})`}
          </button>
        )}
      </header>

      {/* Independently Scrollable Chapter List */}
      <div
        data-testid="chapter-toc-scroll-list"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 [scrollbar-color:rgba(114,87,121,0.35)_transparent] [scrollbar-width:thin]"
      >
        {chapters.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-[#6a5866]">
            No chapters detected.
          </p>
        ) : (
          <nav aria-label="Chapters" className="space-y-1">
            {visibleChapters.map((ch, idx) => {
              const isActive = ch.key === activeChapterKey;
              const isSkipped = skippedSectionIndices?.has(ch.sectionIndex) ?? false;
              const chapterNum = String(idx + 1).padStart(2, "0");

              return (
                <button
                  key={`${ch.key}-${ch.firstSegmentIndex}`}
                  ref={isActive ? activeItemRef : undefined}
                  type="button"
                  onClick={() => onSelectChapter(ch.firstSegmentIndex)}
                  aria-current={isActive ? "location" : undefined}
                  className={cn(
                    "group flex w-full items-start gap-2.5 rounded-lg border-l-2 px-3 py-2.5 text-left transition-colors",
                    isActive
                      ? "border-[#725779] bg-[#e7dce6] text-[#231921]"
                      : "border-transparent text-[#3a2b36]/85 hover:bg-[#ede2d8] hover:text-[#231921]"
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 w-5 shrink-0 text-[11px] font-medium tabular-nums",
                      isActive ? "text-[#725779]" : "text-[#8a7684] group-hover:text-[#594654]"
                    )}
                  >
                    {chapterNum}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span
                        className={cn(
                          "block line-clamp-2 text-[13.5px] leading-snug [overflow-wrap:anywhere]",
                          isActive ? "font-medium text-[#171414]" : "font-normal"
                        )}
                      >
                        {ch.title}
                      </span>
                      {isSkipped && (
                        <span className="shrink-0 rounded-full bg-[#dfd0c4] px-1.5 py-0.5 text-[10px] font-medium text-[#594654]">
                          Skipped
                        </span>
                      )}
                    </span>

                    <span className="mt-1 flex items-center gap-2 text-[11px] text-[#7a6774]">
                      {ch.pageNumber ? <span>Page {ch.pageNumber}</span> : null}
                      {ch.pageNumber ? <span aria-hidden="true">·</span> : null}
                      <span>
                        {ch.segmentCount} {ch.segmentCount === 1 ? "passage" : "passages"}
                      </span>
                    </span>
                  </span>

                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#725779]"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {/* Fixed Bottom Reading Progress Footer */}
      {segments.length > 0 && (
        <footer className="shrink-0 border-t border-[#dfd0c4] bg-[#f5ebe2] px-5 py-2.5 text-[11px] text-[#6a5866]">
          <div className="flex items-center justify-between">
            <span>Reading progress</span>
            <span className="font-medium tabular-nums text-[#231921]">{progressPct}%</span>
          </div>
          <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#dfd0c4]">
            <div
              className="h-full rounded-full bg-[#725779] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </footer>
      )}
    </aside>
  );
}
