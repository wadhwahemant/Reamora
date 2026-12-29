"use client";

import { Clock, Play } from "lucide-react";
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
            className="group flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/35 hover:bg-card/95 hover:shadow-md hover:shadow-primary/10 focus-visible:-translate-y-0.5 focus-visible:border-primary/50 focus-visible:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md border border-border/50 bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.coverUrl}
                  alt={item.title}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
                />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-foreground transition-colors group-hover:text-primary">
                  {item.title}
                </p>
                <p className="truncate text-[11.5px] text-muted-foreground">
                  {item.author} · {item.chapterLabel}
                </p>
              </div>
            </div>

            <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground">
              <Clock className="h-3 w-3" />
              <span>{item.lastListenedLabel}</span>
              <span
                aria-hidden="true"
                className="inline-flex h-5 w-5 -translate-x-1 items-center justify-center rounded-full bg-primary/12 text-primary opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 motion-reduce:transition-none"
              >
                <Play className="h-2.5 w-2.5 fill-current" />
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
