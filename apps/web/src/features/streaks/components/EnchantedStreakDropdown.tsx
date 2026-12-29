"use client";

import { AnimatePresence, motion } from "motion/react";
import { Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useAuthStore, useStreakStore } from "@/stores";
import type { DailyGoalMinutes, EnchantedStreakSummary } from "@/types";
import { cn } from "@/lib/utils";
import { ChamberGoalRing } from "./ChamberGoalRing";
import { EnchantedAchievementsAndProtection } from "./EnchantedAchievementsAndProtection";
import { EnchantedChamberCrest, EnchantedNavFlameBookIcon } from "./EnchantedEmblems";
import { MilestoneCelebrationBanner } from "./MilestoneCelebrationBanner";
import { MonthlyManuscriptCalendar } from "./MonthlyManuscriptCalendar";
import { WeeklyRitualTracker } from "./WeeklyRitualTracker";

interface EnchantedStreakWidgetProps {
  /** Use light backdrop contrast styling inside light reader themes. */
  isLightBackdrop?: boolean;
  /** Compact variant for narrow floating headers like BookPlayerView. */
  compact?: boolean;
  className?: string;
}

function getEditorialSubtitleMessage(summary: EnchantedStreakSummary | null): string {
  if (!summary) return "Every great reader begins with a single chapter.";
  if (summary.today.goalCompleted && summary.currentStreak === 7) {
    return "Seven consecutive days of reading completed.";
  }
  if (summary.today.goalCompleted) {
    return "Today's reading goal is complete.";
  }
  if (summary.protection.canProtectYesterday && summary.currentStreak === 0) {
    return "You missed yesterday, but a Streak Freeze can protect your streak.";
  }
  if (summary.currentStreak > 0 && !summary.today.goalCompleted) {
    return "Your next chapter awaits. Read today to keep your streak.";
  }
  if (summary.totalReadingDays > 0 && summary.currentStreak === 0) {
    return "Start a new chapter today to begin a fresh streak.";
  }
  return "Every great reader begins with a single chapter.";
}

function AnimatedStatValue({
  value,
  suffix = "",
  className,
}: {
  value: number;
  suffix?: string;
  className?: string;
}) {
  return (
    <motion.span
      key={value}
      initial={{ opacity: 0.45, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={cn("inline-block tabular-nums", className)}
    >
      {value}
      {suffix}
    </motion.span>
  );
}

export function EnchantedStreakWidget({
  isLightBackdrop,
  compact = false,
  className,
}: EnchantedStreakWidgetProps) {
  const reducedMotion = useReducedMotion();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const {
    summary,
    isLoading,
    pendingBatch,
    justCompletedGoalAt,
    fetchSummary,
    flushPendingActivity,
    updateGoal,
    protectYesterday,
    dismissMilestone,
    clearJustCompletedGoal,
  } = useStreakStore();

  const [open, setOpen] = useState(false);
  const [updatingGoal, setUpdatingGoal] = useState(false);
  const [protecting, setProtecting] = useState(false);
  const [dismissingMilestone, setDismissingMilestone] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (isAuthenticated && !summary && !isLoading) {
      void fetchSummary();
    }
  }, [isAuthenticated, summary, isLoading, fetchSummary]);

  useEffect(() => {
    if (!open || !isAuthenticated) return;
    void flushPendingActivity().then(() => fetchSummary());
  }, [open, isAuthenticated, flushPendingActivity, fetchSummary]);

  useEffect(() => {
    if (!justCompletedGoalAt) return;
    const timer = window.setTimeout(() => clearJustCompletedGoal(), 2800);
    return () => window.clearTimeout(timer);
  }, [justCompletedGoalAt, clearJustCompletedGoal]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (!containerRef.current) return;
      if (e.target instanceof Node && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open]);

  const liveTodaySeconds = useMemo(() => {
    const base = summary?.today.totalSeconds ?? 0;
    const pending = pendingBatch?.seconds ?? 0;
    return base + pending;
  }, [summary?.today.totalSeconds, pendingBatch?.seconds]);

  const liveTodayReading =
    (summary?.today.readingSeconds ?? 0) +
    (pendingBatch?.mode === "reading" ? pendingBatch.seconds : 0);
  const liveTodayListening =
    (summary?.today.listeningSeconds ?? 0) +
    (pendingBatch?.mode === "listening" ? pendingBatch.seconds : 0);

  const currentStreak = summary?.currentStreak ?? 0;
  const longestStreak = summary?.longestStreak ?? 0;
  const totalReadingDays = summary?.totalReadingDays ?? 0;
  const isNewReader = currentStreak === 0 && totalReadingDays === 0;
  const hasMilestone = Boolean(summary?.pendingMilestone);
  const hasActiveFlame = currentStreak > 0 || Boolean(summary?.today.goalCompleted);
  const sparkActive = Boolean(justCompletedGoalAt);

  const handleGoalChange = async (minutes: DailyGoalMinutes) => {
    setUpdatingGoal(true);
    try {
      await updateGoal({ dailyGoalMinutes: minutes });
    } finally {
      setUpdatingGoal(false);
    }
  };

  const handleToggleSound = async () => {
    if (!summary) return;
    await updateGoal({ soundEnabled: !summary.soundEnabled });
  };

  const handleProtectYesterday = async () => {
    setProtecting(true);
    try {
      await protectYesterday();
    } finally {
      setProtecting(false);
    }
  };

  const handleDismissMilestone = async (days: number) => {
    setDismissingMilestone(true);
    try {
      await dismissMilestone(days);
    } finally {
      setDismissingMilestone(false);
    }
  };

  const triggerColors =
    isLightBackdrop !== undefined
      ? isLightBackdrop
        ? "border-black/15 bg-black/8 text-[#1f191d] hover:bg-black/15"
        : "border-white/15 bg-white/10 text-[#f7efe6] hover:bg-white/18"
      : "border-border/70 bg-card/75 text-foreground/85 hover:bg-card hover:text-foreground";

  const statusMessage = getEditorialSubtitleMessage(summary);

  return (
    <TooltipProvider delay={150}>
      <div ref={containerRef} className={cn("relative inline-flex items-center", className)}>
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                ref={triggerRef}
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                aria-label={
                  isNewReader
                    ? "Reading Time & Streak — Start your reading time and streak"
                    : `Reading Time & Streak — ${currentStreak} day streak`
                }
                aria-expanded={open}
                aria-haspopup="dialog"
                data-testid="enchanted-streak-trigger"
                className={cn(
                  "group relative inline-flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold backdrop-blur-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  compact ? "h-8 px-2.5 sm:h-9" : "px-3",
                  triggerColors
                )}
              />
            }
          >
            <EnchantedNavFlameBookIcon
              hasActiveFlame={hasActiveFlame}
              className="relative h-[16px] w-[16px] shrink-0 transition-transform duration-200 group-hover:scale-105"
            />

            {currentStreak > 0 ? (
              <span className="relative tabular-nums text-[12px] font-semibold tracking-tight">
                {currentStreak}
              </span>
            ) : liveTodaySeconds > 0 ? (
              <span className="relative hidden text-[11px] font-medium tabular-nums sm:inline">
                {Math.floor(liveTodaySeconds / 60)}m
              </span>
            ) : null}

            {hasMilestone && (
              <span
                aria-label="New milestone reached"
                className="relative h-2 w-2 rounded-full bg-primary"
              />
            )}
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            Reading Time &amp; Streak
          </TooltipContent>
        </Tooltip>

        {/* Floating Popover themed with native Reamora tokens */}
        <AnimatePresence>
          {open && (
            <motion.div
              role="dialog"
              aria-modal="false"
              aria-label="Reading Time & Streak"
              data-testid="enchanted-streak-dropdown"
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 8, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.985 }}
              transition={{ duration: reducedMotion ? 0.05 : 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-x-2 top-15 z-50 mx-auto max-h-[min(82dvh,740px)] w-[calc(100vw-1rem)] max-w-[424px] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover text-popover-foreground shadow-[0_22px_56px_rgba(32,16,46,0.2)] dark:shadow-[0_24px_60px_rgba(8,4,14,0.72)] sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mx-0 sm:mt-2.5 sm:w-[412px]"
            >
              {/* Soft top accent wash matching HeroSanctuary */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-primary/10 via-primary/4 to-transparent"
              />

              <div className="relative z-10 space-y-3.5 p-4 sm:p-5">
                {/* Top Utility Controls: Sound Toggle & Close */}
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleSound()}
                    aria-label={
                      summary?.soundEnabled
                        ? "Mute goal completion sound"
                        : "Enable goal completion sound"
                    }
                    title={
                      summary?.soundEnabled
                        ? "Completion sound enabled (click to mute)"
                        : "Sound effects muted (click to enable)"
                    }
                    className="inline-flex h-7 items-center gap-1 rounded-full border border-border/80 bg-background/70 px-2.5 text-[10.5px] font-medium text-muted-foreground transition-colors hover:border-primary/45 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {summary?.soundEnabled ? (
                      <Volume2 className="h-3 w-3 text-primary" />
                    ) : (
                      <VolumeX className="h-3 w-3" />
                    )}
                    <span>{summary?.soundEnabled ? "Sound On" : "Muted"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      triggerRef.current?.focus();
                    }}
                    aria-label="Close Reading Time & Streak"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border/80 bg-background/70 text-muted-foreground transition-colors hover:border-primary/45 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Header */}
                <header className="text-center">
                  <EnchantedChamberCrest
                    activeStreak={hasActiveFlame}
                    reducedMotion={reducedMotion}
                    className="mx-auto h-11 w-11"
                  />
                  <h2 className="mt-2 font-serif text-xl font-medium tracking-tight text-foreground">
                    Reading Time &amp; Streak
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Every chapter builds a lasting habit.
                  </p>
                </header>

                {/* Milestone Celebration (if reached and not dismissed) */}
                {summary?.pendingMilestone && (
                  <MilestoneCelebrationBanner
                    milestone={summary.pendingMilestone}
                    onDismiss={handleDismissMilestone}
                    isDismissing={dismissingMilestone}
                    reducedMotion={reducedMotion}
                  />
                )}

                {/* Hero Streak Overview */}
                <section
                  aria-label="Current reading streak overview"
                  className="rounded-xl border border-border/80 bg-background/65 px-4 py-3.5 text-center"
                >
                  {isNewReader ? (
                    <>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
                        START YOUR HABIT
                      </p>
                      <p className="mt-1 font-serif text-2xl font-medium text-foreground">
                        Begin Reading Today
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {statusMessage}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
                        CURRENT READING STREAK
                      </p>
                      <p className="mt-1 font-serif text-3xl font-semibold tracking-tight text-foreground">
                        <AnimatedStatValue
                          value={currentStreak}
                          suffix={currentStreak === 1 ? " DAY" : " DAYS"}
                        />
                      </p>
                      <p className="mt-1 text-xs font-medium text-primary">
                        {statusMessage}
                      </p>
                    </>
                  )}

                  <div className="mt-3 grid grid-cols-3 divide-x divide-border border-t border-border/75 pt-2.5">
                    <div className="px-1">
                      <p className="text-[9.5px] uppercase tracking-wider text-muted-foreground">
                        Current
                      </p>
                      <p className="mt-0.5 font-serif text-base font-medium text-foreground">
                        <AnimatedStatValue value={currentStreak} suffix="d" />
                      </p>
                    </div>
                    <div className="px-1">
                      <p className="text-[9.5px] uppercase tracking-wider text-muted-foreground">
                        Longest
                      </p>
                      <p className="mt-0.5 font-serif text-base font-medium text-primary">
                        <AnimatedStatValue value={longestStreak} suffix="d" />
                      </p>
                    </div>
                    <div className="px-1">
                      <p className="text-[9.5px] uppercase tracking-wider text-muted-foreground">
                        Total Days
                      </p>
                      <p className="mt-0.5 font-serif text-base font-medium text-foreground">
                        <AnimatedStatValue value={totalReadingDays} />
                      </p>
                    </div>
                  </div>
                </section>

                {/* Circular Daily Goal Indicator + Selector */}
                <ChamberGoalRing
                  totalSecondsToday={liveTodaySeconds}
                  readingSecondsToday={liveTodayReading}
                  listeningSecondsToday={liveTodayListening}
                  dailyGoalMinutes={summary?.dailyGoalMinutes ?? 10}
                  goalCompleted={Boolean(summary?.today.goalCompleted)}
                  onSelectGoal={(mins) => void handleGoalChange(mins)}
                  isUpdatingGoal={updatingGoal}
                  reducedMotion={reducedMotion}
                />

                {/* Weekly Streak Tracker */}
                {summary?.weeklyTracker && (
                  <WeeklyRitualTracker
                    days={summary.weeklyTracker}
                    sparkActive={sparkActive}
                    reducedMotion={reducedMotion}
                  />
                )}

                {/* Monthly Reading Calendar */}
                {summary?.calendar && (
                  <MonthlyManuscriptCalendar
                    month={summary.calendar.month}
                    monthLabel={summary.calendar.monthLabel}
                    firstDayOffset={summary.calendar.firstDayOffset}
                    days={summary.calendar.days}
                    onNavigateMonth={(targetMonth) => void fetchSummary(targetMonth)}
                    isLoading={isLoading}
                  />
                )}

                {/* Milestones + Streak Protection + Recent Sessions */}
                {summary && (
                  <EnchantedAchievementsAndProtection
                    achievements={summary.achievements}
                    nextAchievement={summary.nextAchievement}
                    protection={summary.protection}
                    history={summary.history}
                    onProtectYesterday={handleProtectYesterday}
                    isProtecting={protecting}
                  />
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </TooltipProvider>
  );
}
