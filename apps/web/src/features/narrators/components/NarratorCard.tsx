"use client";

import { Check, Heart, Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { getNarratorLanguageMeta, type NarratorProfile } from "../mocks/narrators.mock";

interface NarratorCardProps {
  narrator: NarratorProfile;
  isSelected: boolean;
  isPreviewing: boolean;
  isFavourite: boolean;
  onListenSample: (narrator: NarratorProfile) => void;
  onSelectNarrator: (narrator: NarratorProfile) => void;
  onToggleFavourite: (narratorId: string) => void;
}

export function NarratorCard({
  narrator,
  isSelected,
  isPreviewing,
  isFavourite,
  onListenSample,
  onSelectNarrator,
  onToggleFavourite,
}: NarratorCardProps) {
  return (
    <article
      className={cn(
        "group flex flex-col justify-between rounded-2xl border bg-card/85 p-4 backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(24,13,34,0.1)]",
        isSelected
          ? "border-primary ring-1 ring-primary/35 shadow-[0_12px_28px_rgba(104,73,121,0.16)]"
          : "border-border/70 hover:border-primary/40"
      )}
    >
      <div className="flex gap-4">
        <div className="relative h-[112px] w-[96px] shrink-0 overflow-hidden rounded-xl border border-border/60 bg-secondary/40 shadow-xs">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={narrator.portraitUrl}
            alt={narrator.name}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          {isPreviewing ? (
            <span className="absolute bottom-1.5 right-1.5 flex h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-card animate-pulse" />
          ) : null}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <h2 className="truncate font-serif text-xl font-medium text-foreground">
              {narrator.name}
            </h2>
            <button
              type="button"
              onClick={() => onSelectNarrator(narrator)}
              className={cn(
                "shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                isSelected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-foreground/80 hover:bg-muted"
              )}
            >
              {isSelected ? (
                <span className="inline-flex items-center gap-1">
                  <Check className="h-3 w-3" /> Selected
                </span>
              ) : (
                "Select"
              )}
            </button>
          </div>

          <p className="text-[11px] font-medium text-primary/90">
            {(() => {
              const meta = getNarratorLanguageMeta(narrator.languageCode);
              return meta.label === meta.nativeLabel
                ? `${meta.label} (${meta.code})`
                : `${meta.label} · ${meta.nativeLabel}`;
            })()}
          </p>

          <p className="line-clamp-2 text-[12.5px] leading-relaxed text-muted-foreground">
            {narrator.description}
          </p>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {narrator.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-secondary/75 px-2.5 py-0.5 text-[11px] font-medium text-foreground/85"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3">
        <button
          type="button"
          onClick={() => onListenSample(narrator)}
          className="inline-flex items-center gap-2 text-[12.5px] font-medium text-foreground transition-colors hover:text-primary"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border bg-background">
            {isPreviewing ? (
              <Pause className="h-3 w-3 fill-current text-primary" />
            ) : (
              <Play className="ml-0.5 h-3 w-3 fill-current" />
            )}
          </span>
          <span>{isPreviewing ? "Stop Sample" : "Listen Sample"}</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleFavourite(narrator.id)}
          aria-label={isFavourite ? `Unfavourite ${narrator.name}` : `Favourite ${narrator.name}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-foreground/75 transition-colors hover:bg-muted"
        >
          <Heart
            className={cn("h-4 w-4", isFavourite ? "fill-primary text-primary" : "")}
            strokeWidth={1.75}
          />
        </button>
      </div>
    </article>
  );
}
