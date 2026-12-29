import { create } from "zustand";
import { playEnchantedChime } from "@/features/streaks/utils/streak-sound";
import { services } from "@/services";
import { getBrowserTimeZone } from "@/services/rest/streak.rest";
import type { DailyGoalMinutes, EnchantedStreakSummary } from "@/types";

let lastClaimedWallSecond = 0;

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `act-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

interface PendingBatch {
  mode: "reading" | "listening";
  bookId: string | null;
  seconds: number;
}

interface StreakStoreState {
  summary: EnchantedStreakSummary | null;
  isLoading: boolean;
  error: string | null;
  activeMonth: string | null;
  pendingBatch: PendingBatch | null;
  justCompletedGoalAt: number | null;
  sparkSequence: number;
  fetchSummary: (month?: string) => Promise<void>;
  recordActiveSecond: (mode: "reading" | "listening", bookId?: string | null) => void;
  flushPendingActivity: () => Promise<void>;
  updateGoal: (input: {
    dailyGoalMinutes?: DailyGoalMinutes;
    soundEnabled?: boolean;
  }) => Promise<void>;
  protectYesterday: () => Promise<EnchantedStreakSummary | null>;
  dismissMilestone: (days: number) => Promise<void>;
  clearJustCompletedGoal: () => void;
  resetStreak: () => void;
}

export const useStreakStore = create<StreakStoreState>((set, get) => ({
  summary: null,
  isLoading: false,
  error: null,
  activeMonth: null,
  pendingBatch: null,
  justCompletedGoalAt: null,
  sparkSequence: 0,

  fetchSummary: async (month) => {
    const targetMonth = month ?? get().activeMonth ?? undefined;
    set({
      isLoading: true,
      error: null,
      ...(month !== undefined ? { activeMonth: month } : {}),
    });
    try {
      const summary = await services.streak.getSummary({
        timezone: getBrowserTimeZone(),
        month: targetMonth,
      });
      set({
        summary,
        isLoading: false,
        error: null,
        activeMonth: summary.calendar.month,
      });
    } catch (err) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : "Could not load reading time and streak.",
      });
    }
  },

  recordActiveSecond: (mode, bookId = null) => {
    const epochSec = Math.floor(Date.now() / 1000);
    if (epochSec === lastClaimedWallSecond) {
      // Strictly prevent double-counting when audio & reader coexist within the same second
      return;
    }
    lastClaimedWallSecond = epochSec;

    const current = get();
    const prevBatch = current.pendingBatch;
    const normalizedBookId = bookId ?? null;

    // If book or mode switched mid-batch, flush previous batch first so per-book history stays exact
    if (
      prevBatch &&
      prevBatch.seconds > 0 &&
      (prevBatch.mode !== mode || prevBatch.bookId !== normalizedBookId)
    ) {
      void get().flushPendingActivity().then(() => {
        set((state) => ({
          pendingBatch: {
            mode,
            bookId: normalizedBookId,
            seconds: (state.pendingBatch?.seconds ?? 0) + 1,
          },
        }));
      });
      return;
    }

    const nextSeconds = Math.min(120, (prevBatch?.seconds ?? 0) + 1);
    set({
      pendingBatch: {
        mode,
        bookId: normalizedBookId,
        seconds: nextSeconds,
      },
    });

    const summary = current.summary;
    const todayGoalSec = (summary?.dailyGoalMinutes ?? 10) * 60;
    const wouldCompleteGoal =
      summary &&
      !summary.today.goalCompleted &&
      summary.today.totalSeconds + nextSeconds >= todayGoalSec;

    if (nextSeconds >= 15 || wouldCompleteGoal) {
      void get().flushPendingActivity();
    }
  },

  flushPendingActivity: async () => {
    const batch = get().pendingBatch;
    if (!batch || batch.seconds <= 0) return;

    set({ pendingBatch: null });
    const chunks = Math.min(120, Math.max(1, Math.round(batch.seconds)));

    try {
      const summary = await services.streak.recordActivity({
        bookId: batch.bookId,
        mode: batch.mode,
        seconds: chunks,
        timezone: getBrowserTimeZone(),
        idempotencyKey: generateIdempotencyKey(),
      });

      const currentMonth = get().activeMonth;
      let finalSummary = summary;
      if (currentMonth && currentMonth !== summary.calendar.month) {
        finalSummary = await services.streak.getSummary({
          timezone: getBrowserTimeZone(),
          month: currentMonth,
        });
      }

      set((state) => {
        const goalNewlyCompleted = Boolean(summary.newlyCompletedGoalToday);
        if (goalNewlyCompleted) {
          playEnchantedChime(
            summary.pendingMilestone ? "milestone" : "goal",
            finalSummary.soundEnabled
          );
        }
        return {
          summary: finalSummary,
          error: null,
          justCompletedGoalAt: goalNewlyCompleted ? Date.now() : state.justCompletedGoalAt,
          sparkSequence: goalNewlyCompleted ? state.sparkSequence + 1 : state.sparkSequence,
        };
      });
    } catch {
      // Non-blocking: avoid disrupting book reading/audio playback on transient network errors
    }
  },

  updateGoal: async (input) => {
    const summary = await services.streak.updateGoal({
      ...input,
      timezone: getBrowserTimeZone(),
    });
    const activeMonth = get().activeMonth;
    const finalSummary =
      activeMonth && activeMonth !== summary.calendar.month
        ? await services.streak.getSummary({
            timezone: getBrowserTimeZone(),
            month: activeMonth,
          })
        : summary;

    set((state) => {
      if (summary.newlyCompletedGoalToday) {
        playEnchantedChime("goal", finalSummary.soundEnabled);
      }
      return {
        summary: finalSummary,
        error: null,
        justCompletedGoalAt: summary.newlyCompletedGoalToday
          ? Date.now()
          : state.justCompletedGoalAt,
        sparkSequence: summary.newlyCompletedGoalToday
          ? state.sparkSequence + 1
          : state.sparkSequence,
      };
    });
  },

  protectYesterday: async () => {
    const current = get().summary;
    const targetDate = current?.protection.yesterdayDate;
    const summary = await services.streak.protectMissedDay({
      targetDate,
      timezone: getBrowserTimeZone(),
    });
    const activeMonth = get().activeMonth;
    const finalSummary =
      activeMonth && activeMonth !== summary.calendar.month
        ? await services.streak.getSummary({
            timezone: getBrowserTimeZone(),
            month: activeMonth,
          })
        : summary;

    playEnchantedChime("protect", finalSummary.soundEnabled);
    set({ summary: finalSummary, error: null });
    return finalSummary;
  },

  dismissMilestone: async (days) => {
    const summary = await services.streak.dismissMilestone(days, getBrowserTimeZone());
    set({ summary, error: null });
  },

  clearJustCompletedGoal: () => set({ justCompletedGoalAt: null }),

  resetStreak: () =>
    set({
      summary: null,
      isLoading: false,
      error: null,
      activeMonth: null,
      pendingBatch: null,
      justCompletedGoalAt: null,
    }),
}));
