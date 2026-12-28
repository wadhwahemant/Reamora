export type DailyGoalMinutes = 10 | 15 | 20 | 30 | 45 | 60;

export const DAILY_GOAL_OPTIONS: readonly DailyGoalMinutes[] = [10, 15, 20, 30, 45, 60] as const;

export type AchievementEmblemId =
  | "spark"
  | "scroll"
  | "quill"
  | "tome"
  | "lantern"
  | "astrolabe"
  | "crown_tome";

export type WeeklyDayState = "completed" | "protected" | "today" | "missed" | "future";

export type WeeklySymbolId =
  | "wax_seal"
  | "crescent"
  | "quill"
  | "north_star"
  | "lantern"
  | "open_tome"
  | "sunburst";

export interface WeeklyTrackerDay {
  date: string;
  dayAbbr: string;
  dayOfMonth: number;
  state: WeeklyDayState;
  goalCompleted: boolean;
  isProtected: boolean;
  readingSeconds: number;
  listeningSeconds: number;
  totalSeconds: number;
  symbolId: WeeklySymbolId;
}

export interface CalendarDayRecord {
  date: string;
  dayOfMonth: number;
  readingSeconds: number;
  listeningSeconds: number;
  totalSeconds: number;
  goalMinutes: number;
  goalCompleted: boolean;
  isProtected: boolean;
  intensity: 0 | 1 | 2 | 3 | 4;
  isToday: boolean;
  isFuture: boolean;
}

export interface StreakAchievement {
  key: string;
  title: string;
  description: string;
  requiredDays: number;
  emblem: AchievementEmblemId;
  unlocked: boolean;
  unlockedAt: string | null;
  progressDays: number;
  progressPercent: number;
}

export interface StreakProtectionState {
  name: string;
  availableTokens: number;
  maxTokens: number;
  canProtectYesterday: boolean;
  yesterdayDate: string;
  restorableStreak: number;
  cooldownDaysRemaining: number;
  lastProtectedDate: string | null;
  earnRuleDescription: string;
  usedHistory: Array<{
    protectedDate: string;
    streakPreserved: number;
    usedAt: string;
  }>;
}

export interface ReadingHistoryEntry {
  id: string;
  activityDate: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string | null;
  bookCoverUrl: string | null;
  readingSeconds: number;
  listeningSeconds: number;
  totalSeconds: number;
  goalCompleted: boolean;
  lastActivityAt: string;
}

export interface PendingMilestoneCelebration {
  days: number;
  headline: string;
  message: string;
  title: string;
}

export interface EnchantedStreakSummary {
  timezone: string;
  todayDate: string;
  currentStreak: number;
  longestStreak: number;
  totalReadingDays: number;
  dailyGoalMinutes: DailyGoalMinutes;
  soundEnabled: boolean;
  isNewReader: boolean;
  motivationalMessage: string;
  today: {
    activityDate: string;
    readingSeconds: number;
    listeningSeconds: number;
    totalSeconds: number;
    goalMinutes: DailyGoalMinutes;
    goalCompleted: boolean;
    goalCompletedAt: string | null;
    isProtected: boolean;
  };
  weeklyTracker: WeeklyTrackerDay[];
  calendar: {
    month: string;
    monthLabel: string;
    daysInMonth: number;
    firstDayOffset: number;
    days: CalendarDayRecord[];
  };
  achievements: StreakAchievement[];
  nextAchievement: StreakAchievement | null;
  pendingMilestone: PendingMilestoneCelebration | null;
  protection: StreakProtectionState;
  history: ReadingHistoryEntry[];
  newlyCompletedGoalToday?: boolean;
  newlyUnlockedAchievements?: string[];
}
