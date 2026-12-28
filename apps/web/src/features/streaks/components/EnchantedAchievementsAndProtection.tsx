"use client";

import { BookOpen, Check, ChevronDown, Headphones, Lock, ShieldCheck } from "lucide-react";
import { useState } from "react";
import type {
  ReadingHistoryEntry,
  StreakAchievement,
  StreakProtectionState,
} from "@/types";
import { cn } from "@/lib/utils";
import { AchievementEmblemIcon, TimelessHourglassSvg } from "./EnchantedEmblems";

interface EnchantedAchievementsAndProtectionProps {
  achievements: StreakAchievement[];
  nextAchievement: StreakAchievement | null;
  protection: StreakProtectionState;
  history: ReadingHistoryEntry[];
  onProtectYesterday: () => Promise<void>;
  isProtecting?: boolean;
}

export const MILESTONE_DISPLAY_MAP: Record<
  string,
  { title: string; description: string; celebrationHeadline: string; celebrationMessage: string }
> = {
  first_spark: {
    title: "First Spark",
    description: "Complete 3 consecutive days of active reading or listening.",
    celebrationHeadline: "3-DAY MILESTONE REACHED!",
    celebrationMessage: "Three consecutive days of reading completed. A steady habit is taking shape.",
  },
  apprentice_reader: {
    title: "Weekly Reader",
    description: "Maintain your daily reading habit across 7 consecutive days.",
    celebrationHeadline: "7-DAY MILESTONE REACHED!",
    celebrationMessage: "One full week of daily reading and listening completed.",
  },
  keeper_of_stories: {
    title: "Story Keeper",
    description: "Keep your daily reading streak going for 14 consecutive days.",
    celebrationHeadline: "14-DAY MILESTONE REACHED!",
    celebrationMessage: "Two unbroken weeks of returning to your books each day.",
  },
  master_of_library: {
    title: "Monthly Regular",
    description: "Read or listen every day through an entire 30-day cycle.",
    celebrationHeadline: "30-DAY MILESTONE REACHED!",
    celebrationMessage: "Thirty consecutive days of consistent reading discipline.",
  },
  guardian_of_knowledge: {
    title: "Focused Scholar",
    description: "Reach 50 consecutive days of active reading or listening.",
    celebrationHeadline: "50-DAY MILESTONE REACHED!",
    celebrationMessage: "Fifty straight days dedicated to books and stories.",
  },
  eternal_scholar: {
    title: "Century Reader",
    description: "Sustain 100 consecutive days of daily reading sessions.",
    celebrationHeadline: "100-DAY MILESTONE REACHED!",
    celebrationMessage: "A hundred uninterrupted days spent learning and reading.",
  },
  legend_of_archives: {
    title: "Year-Round Reader",
    description: "Complete 365 consecutive days of daily reading.",
    celebrationHeadline: "365-DAY MILESTONE REACHED!",
    celebrationMessage: "An entire year of daily reading completed.",
  },
};

function getDisplayAchievement(item: StreakAchievement) {
  const mapped = MILESTONE_DISPLAY_MAP[item.key];
  return {
    title: mapped?.title ?? item.title,
    description: mapped?.description ?? item.description,
  };
}

function formatSecs(seconds: number): string {
  if (seconds <= 0) return "0m";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) return `${secs}s`;
  return secs > 0 && mins < 10 ? `${mins}m ${secs}s` : `${mins}m`;
}

export function EnchantedAchievementsAndProtection({
  achievements,
  nextAchievement,
  protection,
  history,
  onProtectYesterday,
  isProtecting = false,
}: EnchantedAchievementsAndProtectionProps) {
  const [showAllAchievements, setShowAllAchievements] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [confirmingProtect, setConfirmingProtect] = useState(false);

  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const nextDisplay = nextAchievement ? getDisplayAchievement(nextAchievement) : null;

  return (
    <div className="space-y-3">
      {/* Upcoming Milestone + Expandable All Milestones */}
      <section
        aria-label="Reading milestones"
        className="rounded-xl border border-border/80 bg-card/85 p-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
            {nextAchievement ? "NEXT MILESTONE" : "ALL MILESTONES UNLOCKED"}
          </p>
          <span className="text-[10.5px] text-muted-foreground tabular-nums">
            {unlockedCount} / {achievements.length} unlocked
          </span>
        </div>

        {nextAchievement && nextDisplay ? (
          <div className="mt-2.5 flex items-center gap-3 rounded-lg border border-border/75 bg-background/70 p-2.5">
            <AchievementEmblemIcon
              emblem={nextAchievement.emblem}
              unlocked={false}
              className="h-9 w-9 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate font-serif text-sm font-medium text-foreground">
                  {nextDisplay.title}
                </p>
                <span className="shrink-0 text-[10.5px] font-medium text-primary tabular-nums">
                  {nextAchievement.progressDays}/{nextAchievement.requiredDays}d
                </span>
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                {nextDisplay.description}
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-500"
                  style={{ width: `${nextAchievement.progressPercent}%` }}
                />
              </div>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-xs text-primary">
            Year-Round Reader — every milestone achieved.
          </p>
        )}

        <button
          type="button"
          onClick={() => setShowAllAchievements((v) => !v)}
          aria-expanded={showAllAchievements}
          className="mt-2.5 flex w-full items-center justify-between rounded-lg border border-border/80 bg-background/60 px-3 py-1.5 text-[11.5px] font-medium text-foreground transition-colors hover:border-primary/45 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span>View all milestones</span>
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 text-primary transition-transform duration-200",
              showAllAchievements && "rotate-180"
            )}
          />
        </button>

        {showAllAchievements && (
          <ul className="mt-2.5 space-y-2 border-t border-border/70 pt-2.5">
            {achievements.map((item) => {
              const display = getDisplayAchievement(item);
              return (
                <li
                  key={item.key}
                  className={cn(
                    "flex items-start gap-2.5 rounded-lg border p-2.5 transition-colors",
                    item.unlocked
                      ? "border-primary/35 bg-primary/8"
                      : "border-border/70 bg-background/50 opacity-85"
                  )}
                >
                  <div className="relative shrink-0">
                    <AchievementEmblemIcon
                      emblem={item.emblem}
                      unlocked={item.unlocked}
                      className="h-8 w-8"
                    />
                    {!item.unlocked && (
                      <Lock className="bg-card text-muted-foreground absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full p-0.5" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "font-serif text-[13.5px] font-medium",
                          item.unlocked ? "text-primary" : "text-foreground/80"
                        )}
                      >
                        {display.title}
                      </span>
                      <span className="shrink-0 text-[10px] font-medium text-muted-foreground tabular-nums">
                        {item.unlocked
                          ? "Unlocked"
                          : `${item.progressDays}/${item.requiredDays} days`}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                      {display.description}
                    </p>
                    {!item.unlocked && (
                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary/75"
                          style={{ width: `${item.progressPercent}%` }}
                        />
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Streak Protection */}
      <section
        aria-label="Streak protection"
        className="rounded-xl border border-border/80 bg-card/85 p-3.5"
      >
        <div className="flex items-start gap-2.5">
          <TimelessHourglassSvg
            active={protection.availableTokens > 0}
            className="mt-0.5 h-7 w-7 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
                STREAK PROTECTION
              </p>
              <span className="rounded-full border border-border bg-background/80 px-2 py-0.5 text-[10px] font-medium text-foreground tabular-nums">
                {protection.availableTokens} / {protection.maxTokens} freezes
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              Earn 1 Streak Freeze at 3 reading days, then every 7 completed days (max{" "}
              {protection.maxTokens}). Protects 1 missed day from yesterday with a 14-day cooldown.
            </p>

            {protection.cooldownDaysRemaining > 0 && (
              <p className="mt-1.5 text-[10.5px] font-medium text-primary">
                Cooldown: {protection.cooldownDaysRemaining} day(s) remaining before next use.
              </p>
            )}

            {protection.canProtectYesterday && !confirmingProtect && (
              <button
                type="button"
                onClick={() => setConfirmingProtect(true)}
                className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-primary/40 bg-primary/12 px-3 py-1.5 text-[11.5px] font-medium text-primary transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>
                  Protect yesterday ({protection.yesterdayDate}) · Preserve{" "}
                  {protection.restorableStreak}-day streak
                </span>
              </button>
            )}

            {protection.canProtectYesterday && confirmingProtect && (
              <div className="mt-2.5 rounded-lg border border-primary/35 bg-background/90 p-2.5">
                <p className="text-[11px] leading-relaxed text-foreground">
                  Use <strong className="text-primary">1 Streak Freeze</strong> to protect{" "}
                  <span className="tabular-nums">{protection.yesterdayDate}</span> and restore your{" "}
                  <strong className="text-primary">{protection.restorableStreak}-day</strong> streak?
                  (Starts a 14-day cooldown.)
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isProtecting}
                    onClick={async () => {
                      await onProtectYesterday();
                      setConfirmingProtect(false);
                    }}
                    className="inline-flex flex-1 items-center justify-center rounded-md bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground transition-colors hover:bg-[var(--reamora-accent-hover)] disabled:opacity-60"
                  >
                    {isProtecting ? "Applying..." : "Confirm Protection"}
                  </button>
                  <button
                    type="button"
                    disabled={isProtecting}
                    onClick={() => setConfirmingProtect(false)}
                    className="inline-flex items-center justify-center rounded-md border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Collapsible Reading History */}
      <section
        aria-label="Recent reading history"
        className="rounded-xl border border-border/80 bg-card/85 p-3.5"
      >
        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          aria-expanded={showHistory}
          className="flex w-full items-center justify-between text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
              RECENT READING SESSIONS
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {history.length > 0
                ? `${history.length} recent book session${history.length === 1 ? "" : "s"}`
                : "No timed sessions recorded yet"}
            </p>
          </div>
          <ChevronDown
            className={cn(
              "h-4 w-4 text-primary transition-transform duration-200",
              showHistory && "rotate-180"
            )}
          />
        </button>

        {showHistory && (
          <div className="mt-2.5 border-t border-border/70 pt-2.5">
            {history.length === 0 ? (
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                Open any book in the reader or play narration to log your reading and listening
                time automatically.
              </p>
            ) : (
              <ul className="space-y-2">
                {history.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-start justify-between gap-2.5 rounded-lg border border-border/75 bg-background/60 px-2.5 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-serif text-[13px] font-medium text-foreground">
                        {entry.bookTitle}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] text-muted-foreground tabular-nums">
                        <span>{entry.activityDate}</span>
                        {entry.readingSeconds > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <BookOpen className="h-3 w-3 text-primary" />
                            {formatSecs(entry.readingSeconds)}
                          </span>
                        )}
                        {entry.listeningSeconds > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Headphones className="h-3 w-3 text-primary" />
                            {formatSecs(entry.listeningSeconds)}
                          </span>
                        )}
                      </div>
                    </div>

                    {entry.goalCompleted && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/30 bg-primary/12 px-2 py-0.5 text-[10px] font-medium text-primary">
                        <Check className="h-2.5 w-2.5" />
                        Completed
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
