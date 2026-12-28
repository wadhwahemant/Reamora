"use client";

import {
  Award,
  BookMarked,
  BookOpen,
  CalendarCheck2,
  Compass,
  Crown,
  Flame,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import type { AchievementEmblemId, WeeklySymbolId } from "@/types";
import { cn } from "@/lib/utils";

/**
 * Clean flame-and-book streak mark styled with active app theme colors.
 */
export function EnchantedNavFlameBookIcon({
  className = "h-[17px] w-[17px]",
  hasActiveFlame = false,
}: {
  className?: string;
  hasActiveFlame?: boolean;
}) {
  return (
    <Flame
      aria-hidden="true"
      strokeWidth={1.85}
      className={cn(
        className,
        hasActiveFlame ? "fill-primary/25 text-primary" : "text-current"
      )}
    />
  );
}

/**
 * Editorial streak crest matching Reamora's primary plum/lavender sanctuary aesthetic.
 */
export function EnchantedChamberCrest({
  activeStreak,
  reducedMotion,
  className = "h-11 w-11",
}: {
  activeStreak: boolean;
  reducedMotion: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative inline-flex items-center justify-center rounded-2xl border border-primary/25 bg-primary/10 text-primary shadow-sm",
        className
      )}
    >
      {!reducedMotion && activeStreak && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-2xl bg-primary/15 blur-md animate-pulse"
        />
      )}
      <Flame
        aria-hidden="true"
        strokeWidth={1.75}
        className={cn("relative h-5 w-5", activeStreak && "fill-primary/20")}
      />
    </div>
  );
}

export function WeeklySealSymbol({
  symbolId,
  className = "h-3.5 w-3.5",
}: {
  symbolId: WeeklySymbolId;
  className?: string;
}) {
  switch (symbolId) {
    case "wax_seal":
      return <Flame aria-hidden="true" className={className} strokeWidth={1.8} />;
    case "crescent":
      return <BookOpen aria-hidden="true" className={className} strokeWidth={1.8} />;
    case "quill":
      return <BookMarked aria-hidden="true" className={className} strokeWidth={1.8} />;
    case "north_star":
      return <Star aria-hidden="true" className={className} strokeWidth={1.8} />;
    case "lantern":
      return <Compass aria-hidden="true" className={className} strokeWidth={1.8} />;
    case "open_tome":
      return <CalendarCheck2 aria-hidden="true" className={className} strokeWidth={1.8} />;
    case "sunburst":
      return <Sparkles aria-hidden="true" className={className} strokeWidth={1.8} />;
  }
}

export function AchievementEmblemIcon({
  emblem,
  unlocked,
  className = "h-8 w-8",
}: {
  emblem: AchievementEmblemId;
  unlocked: boolean;
  className?: string;
}) {
  const Icon = (() => {
    switch (emblem) {
      case "spark":
        return Flame;
      case "scroll":
        return CalendarCheck2;
      case "quill":
        return BookMarked;
      case "tome":
        return BookOpen;
      case "lantern":
        return Compass;
      case "astrolabe":
        return Award;
      case "crown_tome":
        return Crown;
    }
  })();

  return (
    <div
      aria-hidden="true"
      className={cn(
        "inline-flex items-center justify-center rounded-xl border transition-colors",
        unlocked
          ? "border-primary/40 bg-primary/15 text-primary"
          : "border-border bg-muted/60 text-muted-foreground/70",
        className
      )}
    >
      <Icon className="h-4 w-4" strokeWidth={1.8} />
    </div>
  );
}

export function TimelessHourglassSvg({
  className = "h-7 w-7",
  active = false,
}: {
  className?: string;
  active?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "inline-flex items-center justify-center rounded-lg border",
        active
          ? "border-primary/35 bg-primary/12 text-primary"
          : "border-border bg-muted/60 text-muted-foreground",
        className
      )}
    >
      <ShieldCheck className="h-4 w-4" strokeWidth={1.8} />
    </div>
  );
}
