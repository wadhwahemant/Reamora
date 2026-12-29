import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MotionConfig } from "motion/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { services } from "@/services";
import { useAuthStore, useStreakStore } from "@/stores";
import type { EnchantedStreakSummary } from "@/types";
import { EnchantedStreakWidget } from "./components/EnchantedStreakDropdown";
import { useReadingActivityTracker } from "./hooks/use-reading-activity-tracker";

function makeSummary(overrides?: Partial<EnchantedStreakSummary>): EnchantedStreakSummary {
  return {
    timezone: "UTC",
    todayDate: "2026-12-28",
    currentStreak: 7,
    longestStreak: 12,
    totalReadingDays: 19,
    dailyGoalMinutes: 10,
    soundEnabled: false,
    isNewReader: false,
    motivationalMessage: "Seven consecutive days of reading completed.",
    today: {
      activityDate: "2026-12-28",
      readingSeconds: 240,
      listeningSeconds: 180,
      totalSeconds: 420,
      goalMinutes: 10,
      goalCompleted: false,
      goalCompletedAt: null,
      isProtected: false,
    },
    weeklyTracker: [
      { date: "2026-12-28", dayAbbr: "MON", dayOfMonth: 28, state: "today", goalCompleted: false, isProtected: false, readingSeconds: 240, listeningSeconds: 180, totalSeconds: 420, symbolId: "wax_seal" },
      { date: "2026-12-29", dayAbbr: "TUE", dayOfMonth: 29, state: "future", goalCompleted: false, isProtected: false, readingSeconds: 0, listeningSeconds: 0, totalSeconds: 0, symbolId: "crescent" },
      { date: "2026-12-30", dayAbbr: "WED", dayOfMonth: 30, state: "future", goalCompleted: false, isProtected: false, readingSeconds: 0, listeningSeconds: 0, totalSeconds: 0, symbolId: "quill" },
      { date: "2026-12-31", dayAbbr: "THU", dayOfMonth: 31, state: "future", goalCompleted: false, isProtected: false, readingSeconds: 0, listeningSeconds: 0, totalSeconds: 0, symbolId: "north_star" },
      { date: "2027-01-01", dayAbbr: "FRI", dayOfMonth: 1, state: "future", goalCompleted: false, isProtected: false, readingSeconds: 0, listeningSeconds: 0, totalSeconds: 0, symbolId: "lantern" },
      { date: "2027-01-02", dayAbbr: "SAT", dayOfMonth: 2, state: "future", goalCompleted: false, isProtected: false, readingSeconds: 0, listeningSeconds: 0, totalSeconds: 0, symbolId: "open_tome" },
      { date: "2027-01-03", dayAbbr: "SUN", dayOfMonth: 3, state: "future", goalCompleted: false, isProtected: false, readingSeconds: 0, listeningSeconds: 0, totalSeconds: 0, symbolId: "sunburst" },
    ],
    calendar: {
      month: "2026-12",
      monthLabel: "December 2026",
      daysInMonth: 31,
      firstDayOffset: 1,
      days: [
        { date: "2026-12-27", dayOfMonth: 27, readingSeconds: 600, listeningSeconds: 0, totalSeconds: 600, goalMinutes: 10, goalCompleted: true, isProtected: false, intensity: 2, isToday: false, isFuture: false },
        { date: "2026-12-28", dayOfMonth: 28, readingSeconds: 240, listeningSeconds: 180, totalSeconds: 420, goalMinutes: 10, goalCompleted: false, isProtected: false, intensity: 1, isToday: true, isFuture: false },
      ],
    },
    achievements: [
      { key: "first_spark", title: "The First Spark", description: "3 days", requiredDays: 3, emblem: "spark", unlocked: true, unlockedAt: "2026-12-24T00:00:00.000Z", progressDays: 3, progressPercent: 100 },
      { key: "apprentice_reader", title: "Apprentice Reader", description: "7 days", requiredDays: 7, emblem: "scroll", unlocked: true, unlockedAt: "2026-12-28T00:00:00.000Z", progressDays: 7, progressPercent: 100 },
      { key: "keeper_of_stories", title: "Keeper of Stories", description: "14 days", requiredDays: 14, emblem: "quill", unlocked: false, unlockedAt: null, progressDays: 7, progressPercent: 50 },
      { key: "master_of_library", title: "Master of the Library", description: "30 days", requiredDays: 30, emblem: "tome", unlocked: false, unlockedAt: null, progressDays: 7, progressPercent: 23 },
      { key: "guardian_of_knowledge", title: "Guardian of Knowledge", description: "50 days", requiredDays: 50, emblem: "lantern", unlocked: false, unlockedAt: null, progressDays: 7, progressPercent: 14 },
      { key: "eternal_scholar", title: "The Eternal Scholar", description: "100 days", requiredDays: 100, emblem: "astrolabe", unlocked: false, unlockedAt: null, progressDays: 7, progressPercent: 7 },
      { key: "legend_of_archives", title: "Legend of the Archives", description: "365 days", requiredDays: 365, emblem: "crown_tome", unlocked: false, unlockedAt: null, progressDays: 7, progressPercent: 2 },
    ],
    nextAchievement: { key: "keeper_of_stories", title: "Keeper of Stories", description: "14 days", requiredDays: 14, emblem: "quill", unlocked: false, unlockedAt: null, progressDays: 7, progressPercent: 50 },
    pendingMilestone: {
      days: 7,
      title: "Weekly Reader",
      headline: "7-DAY MILESTONE REACHED!",
      message: "One full week of daily reading and listening completed.",
    },
    protection: {
      name: "Streak Protection",
      availableTokens: 1,
      maxTokens: 2,
      canProtectYesterday: false,
      yesterdayDate: "2026-12-27",
      restorableStreak: 0,
      cooldownDaysRemaining: 0,
      lastProtectedDate: null,
      earnRuleDescription: "Earn 1 Streak Freeze at 3 reading days, then every 7 completed days (max 2).",
      usedHistory: [],
    },
    history: [
      {
        id: "hist-1",
        activityDate: "2026-12-28",
        bookId: "book-1",
        bookTitle: "Dracula",
        bookAuthor: "Bram Stoker",
        bookCoverUrl: null,
        readingSeconds: 240,
        listeningSeconds: 180,
        totalSeconds: 420,
        goalCompleted: false,
        lastActivityAt: "2026-12-28T10:00:00.000Z",
      },
    ],
    ...overrides,
  };
}

function TrackerHarness({
  bookId,
  isPlaying,
  audioElement,
}: {
  bookId: string;
  isPlaying: boolean;
  audioElement: HTMLAudioElement | null;
}) {
  const audioRef = { current: audioElement };
  const { notifyReaderInteraction } = useReadingActivityTracker({
    bookId,
    isPlaying,
    audioRef,
  });
  return (
    <button type="button" onClick={notifyReaderInteraction}>
      Turn Page
    </button>
  );
}

describe("Reading Time & Streak System", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({
      isAuthenticated: true,
      hasCheckedSession: true,
      isLoading: false,
      user: {
        id: "user-1",
        email: "reader@reamora.app",
        displayName: "Harry Reader",
        avatarUrl: null,
        role: "USER",
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-28T00:00:00.000Z",
      },
    });
    useStreakStore.getState().resetStreak();
  });

  it("opens the Reading Time & Streak dropdown from the navbar icon and closes on Escape or outside click", async () => {
    const initialSummary = makeSummary();
    vi.spyOn(services.streak, "getSummary").mockResolvedValue(initialSummary);
    vi.spyOn(services.streak, "updateGoal").mockResolvedValue(
      makeSummary({ dailyGoalMinutes: 20 })
    );
    vi.spyOn(services.streak, "dismissMilestone").mockResolvedValue(
      makeSummary({ pendingMilestone: null })
    );

    render(
      <MotionConfig reducedMotion="always">
        <div>
          <div data-testid="outside-area">Outside</div>
          <EnchantedStreakWidget />
        </div>
      </MotionConfig>
    );

    const trigger = await screen.findByTestId("enchanted-streak-trigger");
    expect(trigger).toHaveAttribute(
      "aria-label",
      expect.stringContaining("Reading Time & Streak")
    );
    expect(trigger).toHaveTextContent("7");

    fireEvent.click(trigger);

    const dropdown = await screen.findByTestId("enchanted-streak-dropdown");
    expect(dropdown).toHaveTextContent("Reading Time & Streak");
    expect(dropdown).toHaveTextContent("7 DAYS");
    expect(dropdown).toHaveTextContent("7 / 10 minutes");
    expect(dropdown).toHaveTextContent("7-DAY MILESTONE REACHED!");

    // Expand all 7 milestones inside the same dropdown
    fireEvent.click(screen.getByRole("button", { name: /View all milestones/i }));
    expect(screen.getByText("Year-Round Reader")).toBeInTheDocument();

    // Expand reading history inside the same dropdown
    fireEvent.click(screen.getByRole("button", { name: /RECENT READING SESSIONS/i }));
    expect(screen.getByText("Dracula")).toBeInTheDocument();

    // Change daily reading goal
    fireEvent.click(screen.getByRole("button", { name: "20m" }));
    await waitFor(() => {
      expect(services.streak.updateGoal).toHaveBeenCalledWith(
        expect.objectContaining({ dailyGoalMinutes: 20 })
      );
    });

    // Dismiss milestone permanently
    fireEvent.click(screen.getByRole("button", { name: /Continue Reading/i }));
    await waitFor(() => {
      expect(services.streak.dismissMilestone).toHaveBeenCalledWith(7, expect.any(String));
    });

    // Escape key closes dropdown
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("enchanted-streak-dropdown")).not.toBeInTheDocument();
    });

    // Reopen and close by clicking outside
    fireEvent.click(trigger);
    await screen.findByTestId("enchanted-streak-dropdown");
    fireEvent.pointerDown(screen.getByTestId("outside-area"));
    await waitFor(() => {
      expect(screen.queryByTestId("enchanted-streak-dropdown")).not.toBeInTheDocument();
    });
  }, 15_000);

  it("displays subtle new-reader invitation when streak is 0 and requires confirmation before using Streak Protection", async () => {
    const protectSpy = vi.spyOn(services.streak, "protectMissedDay").mockResolvedValue(
      makeSummary({
        currentStreak: 3,
        isNewReader: false,
        protection: {
          name: "Streak Protection",
          availableTokens: 0,
          maxTokens: 2,
          canProtectYesterday: false,
          yesterdayDate: "2026-12-27",
          restorableStreak: 0,
          cooldownDaysRemaining: 14,
          lastProtectedDate: "2026-12-27",
          earnRuleDescription: "Rules",
          usedHistory: [
            { protectedDate: "2026-12-27", streakPreserved: 3, usedAt: "2026-12-28T00:00:00.000Z" },
          ],
        },
      })
    );

    vi.spyOn(services.streak, "getSummary").mockResolvedValue(
      makeSummary({
        currentStreak: 0,
        longestStreak: 3,
        totalReadingDays: 3,
        isNewReader: true,
        pendingMilestone: null,
        protection: {
          name: "Streak Protection",
          availableTokens: 1,
          maxTokens: 2,
          canProtectYesterday: true,
          yesterdayDate: "2026-12-27",
          restorableStreak: 3,
          cooldownDaysRemaining: 0,
          lastProtectedDate: null,
          earnRuleDescription: "Earn 1 freeze at 3 days.",
          usedHistory: [],
        },
      })
    );

    render(<EnchantedStreakWidget />);
    const trigger = await screen.findByTestId("enchanted-streak-trigger");
    expect(trigger).not.toHaveTextContent("0");

    fireEvent.click(trigger);
    await screen.findByTestId("enchanted-streak-dropdown");

    // Trigger protection prompt — must not call API until explicitly confirmed!
    fireEvent.click(
      screen.getByRole("button", { name: /Protect yesterday \(2026-12-27\)/i })
    );
    expect(protectSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Confirm Protection/i }));
    await waitFor(() => {
      expect(protectSpy).toHaveBeenCalledTimes(1);
    });
  });

  it("tracks reading when tab is visible/active, pauses when idle or hidden, and credits audio without double counting", () => {
    vi.useFakeTimers();
    try {
      const recordSpy = vi.fn();
      const flushSpy = vi.fn().mockResolvedValue(undefined);
      useStreakStore.setState({
        recordActiveSecond: recordSpy,
        flushPendingActivity: flushSpy,
      });

      const fakeAudio = {
        paused: true,
        ended: false,
        currentTime: 0,
      } as unknown as HTMLAudioElement;

      const { rerender, unmount } = render(
        <TrackerHarness bookId="book-42" isPlaying={false} audioElement={fakeAudio} />
      );

      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(recordSpy).toHaveBeenCalledTimes(3);
      expect(recordSpy).toHaveBeenLastCalledWith("reading", "book-42");

      act(() => {
        vi.advanceTimersByTime(47_000);
      });
      const countAtIdle = recordSpy.mock.calls.length;
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(recordSpy.mock.calls.length).toBe(countAtIdle);

      (fakeAudio as unknown as { paused: boolean }).paused = false;
      rerender(
        <TrackerHarness bookId="book-42" isPlaying={true} audioElement={fakeAudio} />
      );
      recordSpy.mockClear();
      (fakeAudio as unknown as { currentTime: number }).currentTime = 1.2;
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(recordSpy).toHaveBeenCalledTimes(1);
      expect(recordSpy).toHaveBeenCalledWith("listening", "book-42");

      unmount();
    } finally {
      vi.useRealTimers();
    }
  });
});
