import { z } from 'zod';

export const ALLOWED_DAILY_GOAL_MINUTES = [10, 15, 20, 30, 45, 60] as const;
export type DailyGoalMinutes = (typeof ALLOWED_DAILY_GOAL_MINUTES)[number];

export const STREAK_MILESTONES = [3, 7, 14, 30, 50, 100, 365] as const;
export type StreakMilestoneDays = (typeof STREAK_MILESTONES)[number];

export type AchievementEmblemId =
  | 'spark'
  | 'scroll'
  | 'quill'
  | 'tome'
  | 'lantern'
  | 'astrolabe'
  | 'crown_tome';

export interface EnchantedAchievementDefinition {
  key: string;
  title: string;
  description: string;
  requiredDays: number;
  emblem: AchievementEmblemId;
  milestoneHeadline: string;
  milestoneMessage: string;
}

export const ENCHANTED_ACHIEVEMENTS: readonly EnchantedAchievementDefinition[] = [
  {
    key: 'first_spark',
    title: 'The First Spark',
    description: 'Complete three consecutive days of qualifying reading magic.',
    requiredDays: 3,
    emblem: 'spark',
    milestoneHeadline: 'THE FIRST SPARK IGNITES!',
    milestoneMessage: 'Three days of devotion. A steady golden ember now burns within the chamber.',
  },
  {
    key: 'apprentice_reader',
    title: 'Apprentice Reader',
    description: 'Maintain an unbroken reading streak across seven consecutive days.',
    requiredDays: 7,
    emblem: 'scroll',
    milestoneHeadline: 'ANOTHER CHAPTER IN YOUR LEGEND!',
    milestoneMessage: 'Seven days of magic. Your story is becoming legendary.',
  },
  {
    key: 'keeper_of_stories',
    title: 'Keeper of Stories',
    description: 'Preserve your reading flame for fourteen consecutive days.',
    requiredDays: 14,
    emblem: 'quill',
    milestoneHeadline: 'CHRONICLE OF FORTNIGHT SEALED!',
    milestoneMessage: 'Fourteen enchanted nights. The library now remembers your footsteps.',
  },
  {
    key: 'master_of_library',
    title: 'Master of the Library',
    description: 'Read or listen every day through an entire thirty-day lunar cycle.',
    requiredDays: 30,
    emblem: 'tome',
    milestoneHeadline: 'MASTER OF THE ARCHIVE CHAMBERS!',
    milestoneMessage: 'Thirty consecutive days of illuminated pages. True mastery takes root.',
  },
  {
    key: 'guardian_of_knowledge',
    title: 'Guardian of Knowledge',
    description: 'Keep the chamber lantern lit for fifty consecutive days.',
    requiredDays: 50,
    emblem: 'lantern',
    milestoneHeadline: 'GUARDIAN OF THE GOLDEN LANTERN!',
    milestoneMessage: 'Fifty unbroken days. Few wanderers guard the ink with such discipline.',
  },
  {
    key: 'eternal_scholar',
    title: 'The Eternal Scholar',
    description: 'Walk a hundred consecutive days through worlds bound in ink.',
    requiredDays: 100,
    emblem: 'astrolabe',
    milestoneHeadline: 'ONE HUNDRED CHAPTERS OF LIGHT!',
    milestoneMessage: 'A century of reading days woven into a single unbroken spell.',
  },
  {
    key: 'legend_of_archives',
    title: 'Legend of the Archives',
    description: 'Complete 365 consecutive days of living inside stories.',
    requiredDays: 365,
    emblem: 'crown_tome',
    milestoneHeadline: 'LEGEND OF THE ANCIENT ARCHIVES!',
    milestoneMessage: 'Three hundred sixty-five days. Your name is inscribed into timeless parchment.',
  },
] as const;

export const MAX_PROTECTION_TOKENS = 2;
export const PROTECTION_COOLDOWN_DAYS = 14;
export const MAX_ACTIVITY_CHUNK_SECONDS = 120;

export const getStreaksQuerySchema = z.object({
  timezone: z.string().trim().min(1).max(64).optional(),
  month: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must follow YYYY-MM format.')
    .optional(),
});

export type GetStreaksQueryInput = z.infer<typeof getStreaksQuerySchema>;

export const recordActivitySchema = z.object({
  bookId: z.uuid().nullable().optional(),
  mode: z.enum(['reading', 'listening']),
  seconds: z.number().int().min(1).max(MAX_ACTIVITY_CHUNK_SECONDS),
  timezone: z.string().trim().min(1).max(64).optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
});

export type RecordActivityInput = z.infer<typeof recordActivitySchema>;

export const updateGoalSchema = z
  .object({
    dailyGoalMinutes: z
      .number()
      .int()
      .refine((v) => (ALLOWED_DAILY_GOAL_MINUTES as readonly number[]).includes(v), {
        message: 'Daily goal must be one of 10, 15, 20, 30, 45, or 60 minutes.',
      })
      .optional(),
    soundEnabled: z.boolean().optional(),
    timezone: z.string().trim().min(1).max(64).optional(),
  })
  .refine(
    (v) => v.dailyGoalMinutes !== undefined || v.soundEnabled !== undefined,
    'At least dailyGoalMinutes or soundEnabled must be provided.',
  );

export type UpdateGoalInput = z.infer<typeof updateGoalSchema>;

export const protectStreakSchema = z.object({
  targetDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
});

export type ProtectStreakInput = z.infer<typeof protectStreakSchema>;

export const milestoneParamSchema = z
  .string()
  .regex(/^\d+$/)
  .transform((v) => Number(v))
  .refine((v) => (STREAK_MILESTONES as readonly number[]).includes(v), {
    message: 'Unknown milestone threshold.',
  });

export type WeeklyDayState = 'completed' | 'protected' | 'today' | 'missed' | 'future';

export type WeeklySymbolId =
  | 'wax_seal'
  | 'crescent'
  | 'quill'
  | 'north_star'
  | 'lantern'
  | 'open_tome'
  | 'sunburst';

export interface WeeklyTrackerDayDto {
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

export interface CalendarDayDto {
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

export interface StreakAchievementDto {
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

export interface StreakProtectionDto {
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

export interface ReadingHistoryEntryDto {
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

export interface UnlockedAchievementRecord {
  key: string;
  unlockedAt: string;
  streakAtUnlock: number;
}

export interface EnchantedStreakSummaryResponse {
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
  weeklyTracker: WeeklyTrackerDayDto[];
  calendar: {
    month: string;
    monthLabel: string;
    daysInMonth: number;
    firstDayOffset: number;
    days: CalendarDayDto[];
  };
  achievements: StreakAchievementDto[];
  nextAchievement: StreakAchievementDto | null;
  pendingMilestone: {
    days: number;
    headline: string;
    message: string;
    title: string;
  } | null;
  protection: StreakProtectionDto;
  history: ReadingHistoryEntryDto[];
  newlyCompletedGoalToday?: boolean;
  newlyUnlockedAchievements?: string[];
}
