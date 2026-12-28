"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { CalendarDayRecord } from "@/types";
import { cn } from "@/lib/utils";

interface MonthlyManuscriptCalendarProps {
  month: string;
  monthLabel: string;
  firstDayOffset: number;
  days: CalendarDayRecord[];
  onNavigateMonth: (targetMonth: string) => void;
  isLoading?: boolean;
}

const WEEK_HEADERS = ["M", "T", "W", "T", "F", "S", "S"] as const;

function shiftMonth(monthStr: string, delta: number): string {
  const [year, month] = monthStr.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1 + delta, 1, 12));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function formatDurationHuman(seconds: number): string {
  if (seconds <= 0) return "0 min";
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  if (mins === 0) return `${rem}s`;
  if (rem === 0) return `${mins} min`;
  return `${mins}m ${rem}s`;
}

const INTENSITY_CLASSES: Record<CalendarDayRecord["intensity"], string> = {
  0: "border-border/60 bg-muted/45 text-muted-foreground",
  1: "border-primary/25 bg-primary/15 text-foreground",
  2: "border-primary/45 bg-primary/35 text-foreground font-medium",
  3: "border-primary/70 bg-primary/70 text-primary-foreground font-semibold",
  4: "border-primary bg-primary text-primary-foreground font-semibold shadow-sm",
};

export function MonthlyManuscriptCalendar({
  month,
  monthLabel,
  firstDayOffset,
  days,
  onNavigateMonth,
  isLoading = false,
}: MonthlyManuscriptCalendarProps) {
  const todayDay = days.find((d) => d.isToday) ?? null;
  const [inspectedDate, setInspectedDate] = useState<string | null>(null);
  const activeInspect = days.find((d) => d.date === inspectedDate) ?? todayDay ?? null;

  const emptyCells = Array.from({ length: Math.max(0, Math.min(6, firstDayOffset)) });

  return (
    <section
      aria-label="Monthly reading calendar"
      className="rounded-xl border border-border/80 bg-card/85 p-3.5"
    >
      {/* Calendar Header */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
            MONTHLY READING LOG
          </p>
          <h3 className="font-serif text-base font-medium text-foreground">{monthLabel}</h3>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onNavigateMonth(shiftMonth(month, -1))}
            aria-label="Previous month"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border/80 bg-background/70 text-muted-foreground transition-colors hover:border-primary/45 hover:text-foreground disabled:opacity-50"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onNavigateMonth(shiftMonth(month, 1))}
            aria-label="Next month"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border/80 bg-background/70 text-muted-foreground transition-colors hover:border-primary/45 hover:text-foreground disabled:opacity-50"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Day of Week Row */}
      <div className="mb-1 grid grid-cols-7 gap-1 text-center">
        {WEEK_HEADERS.map((h, i) => (
          <span key={i} className="text-[9.5px] font-medium tracking-wider text-muted-foreground">
            {h}
          </span>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-1">
        {emptyCells.map((_, idx) => (
          <div key={`empty-${idx}`} aria-hidden="true" className="h-7" />
        ))}

        {days.map((day) => {
          const isSelected = activeInspect?.date === day.date;
          return (
            <button
              key={day.date}
              type="button"
              onMouseEnter={() => setInspectedDate(day.date)}
              onFocus={() => setInspectedDate(day.date)}
              onClick={() => setInspectedDate(day.date)}
              aria-label={`${day.date}: ${formatDurationHuman(day.totalSeconds)}${
                day.goalCompleted
                  ? ", daily goal complete"
                  : day.isProtected
                    ? ", streak protected"
                    : ""
              }`}
              aria-pressed={isSelected}
              className={cn(
                "relative flex h-7 w-full items-center justify-center rounded-md border text-[11px] tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                day.isFuture
                  ? "border-dashed border-border/55 bg-transparent text-muted-foreground/50"
                  : day.isProtected && day.totalSeconds === 0
                    ? "border-emerald-600/45 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/45 dark:bg-emerald-400/15 dark:text-emerald-300"
                    : INTENSITY_CLASSES[day.intensity],
                day.isToday && "ring-1 ring-primary ring-offset-1 ring-offset-card",
                isSelected && "scale-[1.04] border-foreground/60"
              )}
            >
              <span>{day.dayOfMonth}</span>
              {day.isProtected && (
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-300"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Interactive Date Inspection Strip */}
      {activeInspect && (
        <div
          role="status"
          aria-live="polite"
          className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/75 bg-background/70 px-2.5 py-1.5 text-[11px]"
        >
          <span className="font-medium text-foreground tabular-nums">
            {activeInspect.date}
          </span>
          {activeInspect.isFuture ? (
            <span className="text-muted-foreground">Upcoming day</span>
          ) : activeInspect.totalSeconds > 0 ? (
            <span className="text-primary tabular-nums font-medium">
              {formatDurationHuman(activeInspect.totalSeconds)}
              {activeInspect.readingSeconds > 0 && activeInspect.listeningSeconds > 0
                ? ` (${formatDurationHuman(activeInspect.readingSeconds)} read · ${formatDurationHuman(activeInspect.listeningSeconds)} listen)`
                : ""}
              {activeInspect.goalCompleted ? " · Complete" : ""}
            </span>
          ) : activeInspect.isProtected ? (
            <span className="text-emerald-700 dark:text-emerald-300">
              Protected by Streak Freeze
            </span>
          ) : (
            <span className="text-muted-foreground">No qualifying activity recorded</span>
          )}
        </div>
      )}

      {/* Legend */}
      <div className="mt-2.5 flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <span>Less</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => (
            <span
              key={lvl}
              aria-hidden="true"
              className={cn("h-2.5 w-2.5 rounded-[3px] border", INTENSITY_CLASSES[lvl])}
            />
          ))}
          <span>More</span>
        </div>
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          <span className="h-2 w-2 rounded-full bg-emerald-500/80 dark:bg-emerald-300" />
          <span>Protected</span>
        </span>
      </div>
    </section>
  );
}
