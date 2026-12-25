"use client";

import { ArrowRight } from "lucide-react";
import type { RecommendedBookItem } from "../mocks/dashboard.mock";

interface RecommendedSectionProps {
  items: RecommendedBookItem[];
  onSelectBook: (item: RecommendedBookItem) => void;
  onViewAll: () => void;
}

export function RecommendedSection({
  items,
  onSelectBook,
  onViewAll,
}: RecommendedSectionProps) {
  return (
    <section aria-label="Recommended for You" className="space-y-3">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-serif text-2xl font-medium tracking-[-0.01em] text-foreground">
          Recommended for You
        </h2>
        <button
          type="button"
          onClick={onViewAll}
          className="group inline-flex items-center gap-1.5 text-[12.5px] font-medium text-foreground/80 transition-colors hover:text-primary"
        >
          <span>View all</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectBook(item)}
            className="group flex items-center gap-3.5 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-foreground/25"
          >
            <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg border border-border/50 bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.coverUrl}
                alt={`${item.title} cover`}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <h3 className="truncate text-[14px] font-medium text-foreground group-hover:text-primary">
                {item.title}
              </h3>
              <p className="truncate text-[12px] text-muted-foreground">{item.author}</p>
              <span className="inline-block rounded-md bg-secondary/75 px-2 py-0.5 text-[10.5px] font-medium text-foreground/85">
                {item.genre}
              </span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
