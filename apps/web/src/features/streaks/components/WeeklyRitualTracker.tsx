"use client";

import { useState } from "react";
import type { WeeklyTrackerDay } from "@/types";
import { cn } from "@/lib/utils";
import { WeeklySealSymbol } from "./EnchantedEmblems";

interface WeeklyRitualTrackerProps {
  days: WeeklyTrackerDay[];
  sparkActive?: boolean;
  reducedMotion?: boolean;
}

function formatShortSeconds(seconds: number): string {
  if (seconds <= 0) return "0m";
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  if (mins === 0) return `${rem}s`;
  return rem > 0 && mins < 10 ? `${mins}m ${rem}s` : `${mins}m`;
}

export function WeeklyRitualTracker({
  days,
  sparkActive = false,
  reducedMotion = false,
}: WeeklyRitualTrackerProps) {
  const todayDay = days.find((d) => d.state === "today") ?? days[0];
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const inspectedDay = days.find((d) => d.date === selectedDate) ?? todayDay ?? null;

  return (
    <section
      aria-label="Weekly reading streak tracker"
      className="rounded-xl border border-border/80 bg-card/85 p-3.5"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
          THIS WEEK&apos;S ACTIVITY
        </h3>
        {inspectedDay && (
          <span className="text-[10.5px] text-muted-foreground tabular-nums">
            {inspectedDay.date} ·{" "}
            {inspectedDay.goalCompleted
              ? `${formatShortSeconds(inspectedDay.totalSeconds)} completed`
              : inspectedDay.isProtected
                ? "Protected day"
                : inspectedDay.state === "future"
                  ? "Upcoming"
                  : inspectedDay.totalSeconds > 0
                    ? `${formatShortSeconds(inspectedDay.totalSeconds)} logged`
                    : "No activity"}
          </span>
        )}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {days.map((day) => {
          const isToday = day.state === "today";
          const isCompletedSeal = day.state === "completed" || (isToday && day.goalCompleted);
          const isProtectedSeal = day.state === "protected" || (isToday && day.isProtected);
          const isMissed = day.state === "missed";
          const isFuture = day.state === "future";
          const isInspected = inspectedDay?.date === day.date;

          return (
            <button
              key={day.date}
              type="button"
              onClick={() => setSelectedDate(day.date)}
              aria-label={`${day.dayAbbr} ${day.date}: ${
                isCompletedSeal
                  ? "Goal completed"
                  : isProtectedSeal
                    ? "Protected streak day"
                    : isToday
                      ? "Today in progress"
                      : isMissed
                        ? "Missed reading day"
                        : "Upcoming day"
              }`}
              aria-pressed={isInspected}
              className={cn(
                "group relative flex flex-col items-center rounded-lg border px-1 py-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isInspected
                  ? "border-primary/45 bg-secondary/75"
                  : "border-transparent hover:border-border hover:bg-muted/50"
              )}
            >
              <span
                className={cn(
                  "text-[9.5px] font-semibold tracking-wider",
                  isToday ? "text-primary" : "text-muted-foreground"
                )}
              >
                {day.dayAbbr}
              </span>

              <div className="relative my-1.5 flex h-8 w-8 items-center justify-center">
                {(isToday || (isCompletedSeal && sparkActive)) && !reducedMotion && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none absolute inset-0 rounded-full",
                      isToday && "animate-ping bg-primary/20 [animation-duration:2.6s]"
                    )}
                  />
                )}

                {isToday && sparkActive && !reducedMotion && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-1.5 rounded-full border border-primary/70 animate-ping [animation-duration:1.1s]"
                  />
                )}

                <span
                  className={cn(
                    "relative flex h-8 w-8 items-center justify-center rounded-full border transition-all duration-300",
                    isCompletedSeal &&
                      "border-primary bg-primary text-primary-foreground shadow-sm",
                    !isCompletedSeal &&
                      isProtectedSeal &&
                      "border-emerald-600/45 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/45 dark:bg-emerald-400/15 dark:text-emerald-300",
                    !isCompletedSeal &&
                      !isProtectedSeal &&
                      isToday &&
                      "border-2 border-primary bg-primary/10 text-primary",
                    isMissed &&
                      "border-border bg-muted/70 text-muted-foreground/65",
                    isFuture &&
                      "border-dashed border-border/80 bg-transparent text-muted-foreground/60"
                  )}
                >
                  <WeeklySealSymbol symbolId={day.symbolId} className="h-3.5 w-3.5" />
                </span>
              </div>

              <span
                className={cn(
                  "text-[10px] tabular-nums",
                  isCompletedSeal || isToday
                    ? "font-semibold text-foreground"
                    : "text-muted-foreground/85"
                )}
              >
                {day.dayOfMonth}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
