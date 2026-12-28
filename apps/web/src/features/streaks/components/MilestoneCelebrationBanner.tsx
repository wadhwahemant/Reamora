"use client";

import { Award } from "lucide-react";
import type { PendingMilestoneCelebration } from "@/types";
import { MILESTONE_DISPLAY_MAP } from "./EnchantedAchievementsAndProtection";

interface MilestoneCelebrationBannerProps {
  milestone: PendingMilestoneCelebration;
  onDismiss: (days: number) => void;
  isDismissing?: boolean;
  reducedMotion?: boolean;
}

export function MilestoneCelebrationBanner({
  milestone,
  onDismiss,
  isDismissing = false,
}: MilestoneCelebrationBannerProps) {
  const mappedEntry = Object.entries(MILESTONE_DISPLAY_MAP).find(([, v]) =>
    v.celebrationHeadline.startsWith(`${milestone.days}-`)
  )?.[1];

  const headline = mappedEntry?.celebrationHeadline ?? `${milestone.days}-DAY MILESTONE REACHED!`;
  const message =
    mappedEntry?.celebrationMessage ??
    `${milestone.days} consecutive days of consistent reading completed.`;
  const title = mappedEntry?.title ?? milestone.title;

  return (
    <div
      role="region"
      aria-label="Milestone celebration"
      className="relative overflow-hidden rounded-xl border border-primary/35 bg-gradient-to-b from-secondary/85 via-card to-card p-4 text-center shadow-sm"
    >
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-primary/35 bg-primary/15 text-primary">
        <Award className="h-5 w-5" />
      </div>

      <span className="mt-2.5 inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">
        {milestone.days} Days · {title}
      </span>

      <h3 className="mt-2 font-serif text-base font-semibold tracking-wide text-foreground">
        {headline}
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{message}</p>

      <button
        type="button"
        disabled={isDismissing}
        onClick={() => onDismiss(milestone.days)}
        className="mt-3 inline-flex items-center justify-center rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-[var(--reamora-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        {isDismissing ? "Saving..." : "Continue Reading"}
      </button>
    </div>
  );
}
