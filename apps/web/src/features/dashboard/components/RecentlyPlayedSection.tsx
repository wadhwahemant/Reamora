"use client";

import { Clock } from "lucide-react";
import type { RecentlyPlayedItem } from "../mocks/dashboard.mock";

interface RecentlyPlayedSectionProps {
  items: RecentlyPlayedItem[];
  onSelectBook: (item: RecentlyPlayedItem) => void;
}

export function RecentlyPlayedSection({ items, onSelectBook }: RecentlyPlayedSectionProps) {
  return (
    <section aria-label="Recently Played" className="space-y-3">
      <h2 className="font-serif text-xl font-medium tracking-[-0.01em] text-foreground">
        Recently Played
      </h2>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {items.map((item) => (
          <button
            key={item.bookId}
            type="button"
            onClick={() => onSelectBook(item)}
            className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left transition-colors hover:border-foreground/25"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md border border-border/50 bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.coverUrl}
                  alt={item.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-foreground">{item.title}</p>
                <p className="truncate text-[11.5px] text-muted-foreground">
                  {item.author} · {item.chapterLabel}
                </p>
              </div>
            </div>

            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
              <Clock className="h-3 w-3" />
              <span>{item.lastListenedLabel}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
