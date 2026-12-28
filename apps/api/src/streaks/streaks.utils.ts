import {
  ALLOWED_DAILY_GOAL_MINUTES,
  type DailyGoalMinutes,
  ENCHANTED_ACHIEVEMENTS,
  MAX_PROTECTION_TOKENS,
  PROTECTION_COOLDOWN_DAYS,
  STREAK_MILESTONES,
  type CalendarDayDto,
  type StreakAchievementDto,
  type UnlockedAchievementRecord,
  type WeeklyDayState,
  type WeeklySymbolId,
  type WeeklyTrackerDayDto,
} from './streaks.schemas.js';

const WEEKDAY_ABBRS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;
const WEEKLY_SYMBOLS: readonly WeeklySymbolId[] = [
  'wax_seal',
  'crescent',
  'quill',
  'north_star',
  'lantern',
  'open_tome',
  'sunburst',
] as const;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function normalizeDailyGoalMinutes(raw: number | null | undefined): DailyGoalMinutes {
  if (raw && (ALLOWED_DAILY_GOAL_MINUTES as readonly number[]).includes(raw)) {
    return raw as DailyGoalMinutes;
  }
  return 10;
}

export function resolveValidTimeZone(raw?: string | null): string {
  const trimmed = raw?.trim();
  if (!trimmed) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: trimmed });
    return trimmed;
  } catch {
    return 'UTC';
  }
}

export function getLocalDateString(now: Date, timeZone: string): string {
  const safeTz = resolveValidTimeZone(timeZone);
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', {
      timeZone: safeTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
      return formatted;
    }
  } catch {
    // Fall back to UTC below
  }
  return now.toISOString().slice(0, 10);
}

function parseDateUtcNoon(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map((n) => Number(n));
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0, 0));
}

export function shiftCalendarDate(dateStr: string, deltaDays: number): string {
  const dt = parseDateUtcNoon(dateStr);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export function daysBetweenCalendarDates(earlier: string, later: string): number {
  const a = parseDateUtcNoon(earlier).getTime();
  const b = parseDateUtcNoon(later).getTime();
  return Math.round((b - a) / 86_400_000);
}

/**
 * Returns 0 for Monday .. 6 for Sunday.
 */
export function getDayOfWeekMonFirst(dateStr: string): number {
  const jsDay = parseDateUtcNoon(dateStr).getUTCDay(); // 0=Sun..6=Sat
  return (jsDay + 6) % 7;
}

export function getWeekDatesMonToSun(todayDate: string): string[] {
  const offsetFromMon = getDayOfWeekMonFirst(todayDate);
  const monday = shiftCalendarDate(todayDate, -offsetFromMon);
  return Array.from({ length: 7 }, (_, i) => shiftCalendarDate(monday, i));
}

export function parseMonthOrFallback(monthParam: string | undefined, todayDate: string) {
  const baseMonth =
    monthParam && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam)
      ? monthParam
      : todayDate.slice(0, 7);
  const [yearStr, monthStr] = baseMonth.split('-');
  const year = Number(yearStr);
  const monthNumber = Number(monthStr); // 1..12
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0, 12)).getUTCDate();
  const firstDate = `${yearStr}-${monthStr}-01`;
  const firstDayOffset = getDayOfWeekMonFirst(firstDate);
  const monthLabel = `${MONTH_NAMES[monthNumber - 1] ?? ''} ${year}`;

  const dates = Array.from({ length: daysInMonth }, (_, idx) => {
    const day = String(idx + 1).padStart(2, '0');
    return `${yearStr}-${monthStr}-${day}`;
  });

  return {
    month: baseMonth,
    monthLabel,
    daysInMonth,
    firstDayOffset,
    dates,
  };
}

export interface ActivityDayRecord {
  activityDate: string;
  readingSeconds: number;
  listeningSeconds: number;
  dailyGoalMinutes: number;
  goalCompleted: boolean;
  goalCompletedAt: Date | null;
  isProtected: boolean;
}

export function countChainEndingAt(
  anchorDate: string,
  dayMap: ReadonlyMap<string, ActivityDayRecord>,
): { completedDaysCount: number; chainSpanDays: number } {
  let cursor = anchorDate;
  let completedDaysCount = 0;
  let chainSpanDays = 0;

  while (true) {
    const rec = dayMap.get(cursor);
    if (!rec || (!rec.goalCompleted && !rec.isProtected)) {
      break;
    }
    chainSpanDays += 1;
    if (rec.goalCompleted) {
      completedDaysCount += 1;
    }
    cursor = shiftCalendarDate(cursor, -1);
  }

  return { completedDaysCount, chainSpanDays };
}

export function computeHistoricalLongestStreak(
  dayMap: ReadonlyMap<string, ActivityDayRecord>,
): number {
  let maxCompleted = 0;
  for (const [dateStr, rec] of dayMap.entries()) {
    if (!rec.goalCompleted && !rec.isProtected) continue;
    const nextDate = shiftCalendarDate(dateStr, 1);
    const nextRec = dayMap.get(nextDate);
    // Only walk backwards from chain tails for O(N) performance
    if (nextRec && (nextRec.goalCompleted || nextRec.isProtected)) {
      continue;
    }
    const { completedDaysCount } = countChainEndingAt(dateStr, dayMap);
    if (completedDaysCount > maxCompleted) {
      maxCompleted = completedDaysCount;
    }
  }
  return maxCompleted;
}

/**
 * Deterministic token earning schedule based strictly on lifetime completed reading days:
 * - First Hourglass charge earned upon completing 3 reading days (The First Spark).
 * - Additional Hourglass charges earned at 7, 14, 21, 28, ... completed reading days,
 *   capped at MAX_PROTECTION_TOKENS (2) held at once.
 * Uses `lastTokenAwardedAtTotalDays` monotonically so losing a streak never resets thresholds.
 */
export function evaluateEarnedTokens(params: {
  totalReadingDays: number;
  currentTokens: number;
  lastAwardedAtTotalDays: number;
}): { nextTokens: number; nextLastAwardedAtTotalDays: number } {
  let tokens = Math.min(MAX_PROTECTION_TOKENS, Math.max(0, params.currentTokens));
  let watermark = Math.max(0, params.lastAwardedAtTotalDays);

  const milestones: number[] = [];
  if (watermark < 3 && params.totalReadingDays >= 3) {
    milestones.push(3);
  }
  const firstSeven = Math.max(7, Math.floor(watermark / 7) * 7 + 7);
  for (let m = firstSeven; m <= params.totalReadingDays; m += 7) {
    if (m > watermark) {
      milestones.push(m);
    }
  }

  for (const threshold of milestones) {
    if (tokens < MAX_PROTECTION_TOKENS) {
      tokens += 1;
    }
    watermark = threshold;
  }

  return {
    nextTokens: tokens,
    nextLastAwardedAtTotalDays: watermark,
  };
}

export function buildUnlockedAchievementsList(params: {
  existingJson: unknown;
  effectivePeakStreak: number;
  nowIso: string;
}): {
  records: UnlockedAchievementRecord[];
  newlyUnlockedKeys: string[];
  dtoList: StreakAchievementDto[];
  nextAchievement: StreakAchievementDto | null;
} {
  const rawArr = Array.isArray(params.existingJson) ? params.existingJson : [];
  const byKey = new Map<string, UnlockedAchievementRecord>();

  for (const entry of rawArr) {
    if (
      entry &&
      typeof entry === 'object' &&
      typeof (entry as UnlockedAchievementRecord).key === 'string' &&
      typeof (entry as UnlockedAchievementRecord).unlockedAt === 'string'
    ) {
      const typed = entry as UnlockedAchievementRecord;
      byKey.set(typed.key, typed);
    }
  }

  const newlyUnlockedKeys: string[] = [];

  for (const def of ENCHANTED_ACHIEVEMENTS) {
    if (!byKey.has(def.key) && params.effectivePeakStreak >= def.requiredDays) {
      byKey.set(def.key, {
        key: def.key,
        unlockedAt: params.nowIso,
        streakAtUnlock: params.effectivePeakStreak,
      });
      newlyUnlockedKeys.push(def.key);
    }
  }

  const records = ENCHANTED_ACHIEVEMENTS.map((def) => byKey.get(def.key)).filter(
    (v): v is UnlockedAchievementRecord => Boolean(v),
  );

  const dtoList: StreakAchievementDto[] = ENCHANTED_ACHIEVEMENTS.map((def) => {
    const unlockedRecord = byKey.get(def.key);
    const unlocked = Boolean(unlockedRecord);
    const progressDays = unlocked
      ? def.requiredDays
      : Math.min(def.requiredDays, Math.max(0, params.effectivePeakStreak));
    const progressPercent = Math.min(
      100,
      Math.round((progressDays / def.requiredDays) * 100),
    );
    return {
      key: def.key,
      title: def.title,
      description: def.description,
      requiredDays: def.requiredDays,
      emblem: def.emblem,
      unlocked,
      unlockedAt: unlockedRecord?.unlockedAt ?? null,
      progressDays,
      progressPercent,
    };
  });

  const nextAchievement = dtoList.find((a) => !a.unlocked) ?? null;

  return {
    records,
    newlyUnlockedKeys,
    dtoList,
    nextAchievement,
  };
}

export function buildWeeklyTracker(
  todayDate: string,
  dayMap: ReadonlyMap<string, ActivityDayRecord>,
): WeeklyTrackerDayDto[] {
  const weekDates = getWeekDatesMonToSun(todayDate);

  return weekDates.map((dateStr, idx) => {
    const rec = dayMap.get(dateStr);
    const dayOfMonth = Number(dateStr.slice(8, 10));
    const readingSeconds = rec?.readingSeconds ?? 0;
    const listeningSeconds = rec?.listeningSeconds ?? 0;
    const totalSeconds = readingSeconds + listeningSeconds;
    const goalCompleted = Boolean(rec?.goalCompleted);
    const isProtected = Boolean(rec?.isProtected);

    let state: WeeklyDayState;
    if (dateStr === todayDate) {
      state = 'today';
    } else if (dateStr > todayDate) {
      state = 'future';
    } else if (goalCompleted) {
      state = 'completed';
    } else if (isProtected) {
      state = 'protected';
    } else {
      state = 'missed';
    }

    return {
      date: dateStr,
      dayAbbr: WEEKDAY_ABBRS[idx] ?? 'DAY',
      dayOfMonth,
      state,
      goalCompleted,
      isProtected,
      readingSeconds,
      listeningSeconds,
      totalSeconds,
      symbolId: WEEKLY_SYMBOLS[idx] ?? 'wax_seal',
    };
  });
}

export function computeCalendarIntensity(
  totalSeconds: number,
  goalCompleted: boolean,
  dailyGoalMinutes: number,
): 0 | 1 | 2 | 3 | 4 {
  if (totalSeconds <= 0) return 0;
  const goalSeconds = Math.max(60, dailyGoalMinutes * 60);
  if (!goalCompleted && totalSeconds < goalSeconds) return 1;
  if (totalSeconds < goalSeconds * 1.5) return 2;
  if (totalSeconds < goalSeconds * 2.5) return 3;
  return 4;
}

export function buildCalendarDays(params: {
  dates: string[];
  todayDate: string;
  activeGoalMinutes: number;
  dayMap: ReadonlyMap<string, ActivityDayRecord>;
}): CalendarDayDto[] {
  return params.dates.map((dateStr) => {
    const rec = params.dayMap.get(dateStr);
    const readingSeconds = rec?.readingSeconds ?? 0;
    const listeningSeconds = rec?.listeningSeconds ?? 0;
    const totalSeconds = readingSeconds + listeningSeconds;
    const goalMinutes = rec?.dailyGoalMinutes ?? params.activeGoalMinutes;
    const goalCompleted = Boolean(rec?.goalCompleted);
    const isProtected = Boolean(rec?.isProtected);

    return {
      date: dateStr,
      dayOfMonth: Number(dateStr.slice(8, 10)),
      readingSeconds,
      listeningSeconds,
      totalSeconds,
      goalMinutes,
      goalCompleted,
      isProtected,
      intensity: computeCalendarIntensity(totalSeconds, goalCompleted, goalMinutes),
      isToday: dateStr === params.todayDate,
      isFuture: dateStr > params.todayDate,
    };
  });
}

export function resolvePendingMilestone(params: {
  currentStreak: number;
  celebratedJson: unknown;
}) {
  const celebratedSet = new Set<number>(
    Array.isArray(params.celebratedJson)
      ? params.celebratedJson.filter((v): v is number => typeof v === 'number')
      : [],
  );

  let highestPending: number | null = null;
  for (const milestone of STREAK_MILESTONES) {
    if (params.currentStreak >= milestone && !celebratedSet.has(milestone)) {
      highestPending = milestone;
    }
  }

  if (highestPending === null) return null;

  const achievement = ENCHANTED_ACHIEVEMENTS.find((a) => a.requiredDays === highestPending);
  return {
    days: highestPending,
    headline: achievement?.milestoneHeadline ?? 'ANOTHER CHAPTER IN YOUR LEGEND!',
    message:
      achievement?.milestoneMessage ??
      `${highestPending} days of magic. Your story is becoming legendary.`,
    title: achievement?.title ?? `${highestPending}-Day Milestone`,
  };
}

export function selectContextualMessage(params: {
  currentStreak: number;
  totalReadingDays: number;
  todayCompleted: boolean;
  canProtectYesterday: boolean;
  yesterdayMissed: boolean;
}): string {
  if (params.todayCompleted && params.currentStreak === 7) {
    return 'Seven days. Seven chapters of your growing legend.';
  }
  if (params.todayCompleted) {
    return 'Your daily magic has been restored.';
  }
  if (params.yesterdayMissed && params.currentStreak === 0 && params.totalReadingDays > 0) {
    return params.canProtectYesterday
      ? 'The Timeless Hourglass stirs — one missed day may still be shielded.'
      : 'Every story has a new beginning. Start your next chapter today.';
  }
  if (params.currentStreak > 0 && !params.todayCompleted) {
    return 'Your next chapter awaits. Keep your reading magic alive.';
  }
  return 'Every great reader begins with a single chapter.';
}

export function computeProtectionEligibility(params: {
  todayDate: string;
  dayMap: ReadonlyMap<string, ActivityDayRecord>;
  availableTokens: number;
  lastProtectedDate: string | null;
}): {
  yesterdayDate: string;
  yesterdayMissed: boolean;
  canProtectYesterday: boolean;
  restorableStreak: number;
  cooldownDaysRemaining: number;
} {
  const yesterdayDate = shiftCalendarDate(params.todayDate, -1);
  const twoDaysAgoDate = shiftCalendarDate(params.todayDate, -2);

  const yesterdayRec = params.dayMap.get(yesterdayDate);
  const yesterdayCompleted = Boolean(yesterdayRec?.goalCompleted);
  const yesterdayProtected = Boolean(yesterdayRec?.isProtected);
  const yesterdayMissed = !yesterdayCompleted && !yesterdayProtected;

  const twoDaysAgoChain = countChainEndingAt(twoDaysAgoDate, params.dayMap);
  const todayRec = params.dayMap.get(params.todayDate);
  const todayCompletedBonus = todayRec?.goalCompleted ? 1 : 0;
  const restorableStreak = yesterdayMissed
    ? twoDaysAgoChain.completedDaysCount + (twoDaysAgoChain.completedDaysCount > 0 ? todayCompletedBonus : 0)
    : 0;

  let cooldownDaysRemaining = 0;
  if (params.lastProtectedDate) {
    const elapsed = daysBetweenCalendarDates(params.lastProtectedDate, params.todayDate);
    if (elapsed < PROTECTION_COOLDOWN_DAYS) {
      cooldownDaysRemaining = PROTECTION_COOLDOWN_DAYS - Math.max(0, elapsed);
    }
  }

  const canProtectYesterday =
    yesterdayMissed &&
    twoDaysAgoChain.completedDaysCount > 0 &&
    params.availableTokens > 0 &&
    cooldownDaysRemaining === 0;

  return {
    yesterdayDate,
    yesterdayMissed,
    canProtectYesterday,
    restorableStreak,
    cooldownDaysRemaining,
  };
}
