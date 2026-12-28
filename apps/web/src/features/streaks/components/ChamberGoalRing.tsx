"use client";

import { Check, CheckCircle2 } from "lucide-react";
import { DAILY_GOAL_OPTIONS, type DailyGoalMinutes } from "@/types";
import { cn } from "@/lib/utils";

interface ChamberGoalRingProps {
  totalSecondsToday: number;
  readingSecondsToday: number;
  listeningSecondsToday: number;
  dailyGoalMinutes: DailyGoalMinutes;
  goalCompleted: boolean;
  onSelectGoal: (minutes: DailyGoalMinutes) => void;
  isUpdatingGoal?: boolean;
  reducedMotion?: boolean;
}

function formatGoalElapsed(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0 && secs > 0) {
    return `${secs}s`;
  }
  if (mins < 10 && secs > 0) {
    return `${mins}m ${String(secs).padStart(2, "0")}s`;
  }
  return `${mins}`;
}

export function ChamberGoalRing({
  totalSecondsToday,
  readingSecondsToday,
  listeningSecondsToday,
  dailyGoalMinutes,
  goalCompleted,
  onSelectGoal,
  isUpdatingGoal = false,
  reducedMotion = false,
}: ChamberGoalRingProps) {
  const goalSeconds = Math.max(60, dailyGoalMinutes * 60);
  const rawProgress = totalSecondsToday / goalSeconds;
  const clampedRatio = Math.min(1, Math.max(0, rawProgress));
  const completedNow = goalCompleted || totalSecondsToday >= goalSeconds;
  const minutesDisplay = formatGoalElapsed(totalSecondsToday);
  const hasMinutesOnlyLabel = !minutesDisplay.includes("s");

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clampedRatio);

  const readMins = Math.floor(readingSecondsToday / 60);
  const listenMins = Math.floor(listeningSecondsToday / 60);

  return (
    <section
      aria-label="Daily reading goal"
      className="rounded-xl border border-border/80 bg-card/85 p-3.5"
    >
      <div className="flex items-center gap-3.5">
        {/* Circular Progress Ring */}
        <div className="relative flex h-[88px] w-[88px] shrink-0 items-center justify-center">
          <svg viewBox="0 0 92 92" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle
              cx="46"
              cy="46"
              r={radius}
              fill="none"
              className="stroke-muted"
              strokeWidth="6.5"
            />
            <circle
              cx="46"
              cy="46"
              r={radius}
              fill="none"
              className="stroke-primary"
              strokeWidth="6.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              style={{
                transition: reducedMotion
                  ? "none"
                  : "stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            {completedNow ? (
              <>
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/15 text-primary ring-1 ring-primary/40">
                  <Check className="h-3 w-3" strokeWidth={2.5} />
                </span>
                <span className="mt-1 text-[11px] font-semibold tabular-nums text-foreground">
                  {Math.floor(totalSecondsToday / 60)}/{dailyGoalMinutes}m
                </span>
              </>
            ) : (
              <>
                <span className="font-serif text-lg leading-none text-foreground tabular-nums">
                  {Math.round(clampedRatio * 100)}%
                </span>
                <span className="mt-0.5 text-[10px] text-muted-foreground tabular-nums">
                  {minutesDisplay}
                  {hasMinutesOnlyLabel ? "m" : ""} / {dailyGoalMinutes}m
                </span>
              </>
            )}
          </div>
        </div>

        {/* Status & Goal Metrics */}
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
            TODAY&apos;S READING GOAL
          </p>
          <p className="mt-0.5 font-serif text-lg leading-snug text-foreground tabular-nums">
            {hasMinutesOnlyLabel
              ? `${minutesDisplay} / ${dailyGoalMinutes} minutes`
              : `${minutesDisplay} / ${dailyGoalMinutes} min`}
          </p>
          {completedNow ? (
            <p className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/12 px-2.5 py-0.5 text-[11px] font-medium text-primary">
              <CheckCircle2 className="h-3 w-3 shrink-0" />
              <span>Daily reading goal reached!</span>
            </p>
          ) : (
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
              Active reading and listening count toward today&apos;s goal.
            </p>
          )}
          {(readMins > 0 || listenMins > 0) && (
            <p className="mt-1 text-[10.5px] text-muted-foreground tabular-nums">
              {readMins > 0 ? `${readMins}m read` : ""}
              {readMins > 0 && listenMins > 0 ? " · " : ""}
              {listenMins > 0 ? `${listenMins}m listened` : ""}
            </p>
          )}
        </div>
      </div>

      {/* Configurable Daily Goal Selector */}
      <div className="mt-3 border-t border-border/70 pt-2.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Daily Target
          </span>
          <span className="text-[10px] text-primary">Default 10 min</span>
        </div>
        <div
          role="group"
          aria-label="Choose daily reading goal"
          className="grid grid-cols-6 gap-1.5"
        >
          {DAILY_GOAL_OPTIONS.map((mins) => {
            const active = mins === dailyGoalMinutes;
            return (
              <button
                key={mins}
                type="button"
                disabled={isUpdatingGoal}
                onClick={() => onSelectGoal(mins)}
                aria-pressed={active}
                className={cn(
                  "h-7 rounded-lg border text-[11px] font-medium tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "border-border/80 bg-background/60 text-muted-foreground hover:border-primary/45 hover:text-foreground"
                )}
              >
                {mins}m
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
