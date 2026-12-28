import { apiFetch } from "@/lib/api/client";
import { isDevPreviewSession } from "@/lib/dev-preview-session";
import { useLibraryStore } from "@/stores/library.store";
import type {
  DailyGoalMinutes,
  EnchantedStreakSummary,
  StreakAchievement,
  WeeklySymbolId,
} from "@/types";

export interface GetStreakSummaryParams {
  timezone?: string;
  month?: string;
}

export interface RecordReadingActivityInput {
  bookId?: string | null;
  mode: "reading" | "listening";
  seconds: number;
  timezone?: string;
  idempotencyKey: string;
}

export interface UpdateReadingGoalInput {
  dailyGoalMinutes?: DailyGoalMinutes;
  soundEnabled?: boolean;
  timezone?: string;
}

export interface ProtectStreakInput {
  targetDate?: string;
  timezone?: string;
}

export function getBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

const DEV_PREVIEW_STREAK_STORAGE_KEY = "reamora-dev-preview-streak-v1";
const WEEKLY_ABBRS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;
const WEEKLY_SYMBOLS: readonly WeeklySymbolId[] = [
  "wax_seal",
  "crescent",
  "quill",
  "north_star",
  "lantern",
  "open_tome",
  "sunburst",
] as const;

const DEV_ACHIEVEMENT_DEFS = [
  { key: "first_spark", title: "The First Spark", description: "Complete three consecutive days of qualifying reading magic.", requiredDays: 3, emblem: "spark" as const },
  { key: "apprentice_reader", title: "Apprentice Reader", description: "Maintain an unbroken reading streak across seven consecutive days.", requiredDays: 7, emblem: "scroll" as const },
  { key: "keeper_of_stories", title: "Keeper of Stories", description: "Preserve your reading flame for fourteen consecutive days.", requiredDays: 14, emblem: "quill" as const },
  { key: "master_of_library", title: "Master of the Library", description: "Read or listen every day through an entire thirty-day lunar cycle.", requiredDays: 30, emblem: "tome" as const },
  { key: "guardian_of_knowledge", title: "Guardian of Knowledge", description: "Keep the chamber lantern lit for fifty consecutive days.", requiredDays: 50, emblem: "lantern" as const },
  { key: "eternal_scholar", title: "The Eternal Scholar", description: "Walk a hundred consecutive days through worlds bound in ink.", requiredDays: 100, emblem: "astrolabe" as const },
  { key: "legend_of_archives", title: "Legend of the Archives", description: "Complete 365 consecutive days of living inside stories.", requiredDays: 365, emblem: "crown_tome" as const },
];

interface DevPreviewDayLog {
  readingSeconds: number;
  listeningSeconds: number;
  goalCompleted: boolean;
  isProtected: boolean;
}

interface DevPreviewStreakDoc {
  dailyGoalMinutes: DailyGoalMinutes;
  soundEnabled: boolean;
  days: Record<string, DevPreviewDayLog>;
  history: EnchantedStreakSummary["history"];
  celebratedMilestones: number[];
  protectionTokens: number;
  protectedDates: string[];
  receipts: string[];
}

function getLocalDateIso(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function shiftIsoDate(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

function loadDevPreviewDoc(): DevPreviewStreakDoc {
  const fallback: DevPreviewStreakDoc = {
    dailyGoalMinutes: 10,
    soundEnabled: false,
    days: {},
    history: [],
    celebratedMilestones: [],
    protectionTokens: 0,
    protectedDates: [],
    receipts: [],
  };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(DEV_PREVIEW_STREAK_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<DevPreviewStreakDoc>;
    return { ...fallback, ...parsed };
  } catch {
    return fallback;
  }
}

function saveDevPreviewDoc(doc: DevPreviewStreakDoc): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEV_PREVIEW_STREAK_STORAGE_KEY, JSON.stringify(doc));
  } catch {
    // Ignore storage failures cleanly
  }
}

function buildDevPreviewSummary(
  doc: DevPreviewStreakDoc,
  timeZone: string,
  month?: string,
  newlyCompletedGoalToday?: boolean
): EnchantedStreakSummary {
  const todayDate = getLocalDateIso(timeZone);
  const yesterdayDate = shiftIsoDate(todayDate, -1);
  const todayLog = doc.days[todayDate] ?? {
    readingSeconds: 0,
    listeningSeconds: 0,
    goalCompleted: false,
    isProtected: false,
  };

  let streak = 0;
  const anchor =
    doc.days[todayDate]?.goalCompleted || doc.days[todayDate]?.isProtected
      ? todayDate
      : doc.days[yesterdayDate]?.goalCompleted || doc.days[yesterdayDate]?.isProtected
        ? yesterdayDate
        : null;
  if (anchor) {
    let cursor = anchor;
    while (doc.days[cursor]?.goalCompleted || doc.days[cursor]?.isProtected) {
      if (doc.days[cursor]?.goalCompleted) streak += 1;
      cursor = shiftIsoDate(cursor, -1);
    }
  }

  const totalReadingDays = Object.values(doc.days).filter((d) => d.goalCompleted).length;
  const longestStreak = Math.max(streak, totalReadingDays);

  const [y, m, d] = todayDate.split("-").map(Number);
  const jsDay = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
  const offsetFromMon = (jsDay + 6) % 7;
  const monday = shiftIsoDate(todayDate, -offsetFromMon);
  const weeklyTracker = Array.from({ length: 7 }, (_, i) => {
    const dt = shiftIsoDate(monday, i);
    const log = doc.days[dt];
    const readingSeconds = log?.readingSeconds ?? 0;
    const listeningSeconds = log?.listeningSeconds ?? 0;
    const goalCompleted = Boolean(log?.goalCompleted);
    const isProtected = Boolean(log?.isProtected);
    const state =
      dt === todayDate
        ? ("today" as const)
        : dt > todayDate
          ? ("future" as const)
          : goalCompleted
            ? ("completed" as const)
            : isProtected
              ? ("protected" as const)
              : ("missed" as const);
    return {
      date: dt,
      dayAbbr: WEEKLY_ABBRS[i],
      dayOfMonth: Number(dt.slice(8, 10)),
      state,
      goalCompleted,
      isProtected,
      readingSeconds,
      listeningSeconds,
      totalSeconds: readingSeconds + listeningSeconds,
      symbolId: WEEKLY_SYMBOLS[i],
    };
  });

  const activeMonth = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : todayDate.slice(0, 7);
  const [my, mm] = activeMonth.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(my, mm, 0, 12)).getUTCDate();
  const firstOffset = (new Date(Date.UTC(my, mm - 1, 1, 12)).getUTCDay() + 6) % 7;
  const monthLabel = new Date(Date.UTC(my, mm - 1, 1, 12)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const days = Array.from({ length: daysInMonth }, (_, idx) => {
    const dateStr = `${activeMonth}-${String(idx + 1).padStart(2, "0")}`;
    const log = doc.days[dateStr];
    const totalSeconds = (log?.readingSeconds ?? 0) + (log?.listeningSeconds ?? 0);
    const goalSec = doc.dailyGoalMinutes * 60;
    const goalCompleted = Boolean(log?.goalCompleted);
    const intensity: 0 | 1 | 2 | 3 | 4 =
      totalSeconds <= 0
        ? 0
        : !goalCompleted && totalSeconds < goalSec
          ? 1
          : totalSeconds < goalSec * 1.5
            ? 2
            : totalSeconds < goalSec * 2.5
              ? 3
              : 4;
    return {
      date: dateStr,
      dayOfMonth: idx + 1,
      readingSeconds: log?.readingSeconds ?? 0,
      listeningSeconds: log?.listeningSeconds ?? 0,
      totalSeconds,
      goalMinutes: doc.dailyGoalMinutes,
      goalCompleted,
      isProtected: Boolean(log?.isProtected),
      intensity,
      isToday: dateStr === todayDate,
      isFuture: dateStr > todayDate,
    };
  });

  const achievements: StreakAchievement[] = DEV_ACHIEVEMENT_DEFS.map((def) => {
    const unlocked = longestStreak >= def.requiredDays;
    return {
      ...def,
      unlocked,
      unlockedAt: unlocked ? new Date().toISOString() : null,
      progressDays: Math.min(def.requiredDays, longestStreak),
      progressPercent: Math.min(100, Math.round((longestStreak / def.requiredDays) * 100)),
    };
  });

  return {
    timezone: timeZone,
    todayDate,
    currentStreak: streak,
    longestStreak,
    totalReadingDays,
    dailyGoalMinutes: doc.dailyGoalMinutes,
    soundEnabled: doc.soundEnabled,
    isNewReader: streak === 0 && totalReadingDays === 0 && todayLog.readingSeconds + todayLog.listeningSeconds === 0,
    motivationalMessage: todayLog.goalCompleted
      ? streak === 7
        ? "Seven consecutive days of reading completed."
        : "Today's reading goal is complete."
      : streak > 0
        ? "Your next chapter awaits. Read today to keep your streak."
        : "Every great reader begins with a single chapter.",
    today: {
      activityDate: todayDate,
      readingSeconds: todayLog.readingSeconds,
      listeningSeconds: todayLog.listeningSeconds,
      totalSeconds: todayLog.readingSeconds + todayLog.listeningSeconds,
      goalMinutes: doc.dailyGoalMinutes,
      goalCompleted: todayLog.goalCompleted,
      goalCompletedAt: todayLog.goalCompleted ? new Date().toISOString() : null,
      isProtected: todayLog.isProtected,
    },
    weeklyTracker,
    calendar: {
      month: activeMonth,
      monthLabel,
      daysInMonth,
      firstDayOffset: firstOffset,
      days,
    },
    achievements,
    nextAchievement: achievements.find((a) => !a.unlocked) ?? null,
    pendingMilestone: null,
    protection: {
      name: "The Timeless Hourglass",
      availableTokens: doc.protectionTokens,
      maxTokens: 2,
      canProtectYesterday: false,
      yesterdayDate,
      restorableStreak: 0,
      cooldownDaysRemaining: 0,
      lastProtectedDate: doc.protectedDates[0] ?? null,
      earnRuleDescription:
        "Earn 1 Hourglass charge at 3 reading days, then every 7 completed days (max 2). Shields 1 missed day from yesterday with a 14-day recharge.",
      usedHistory: [],
    },
    history: doc.history,
    newlyCompletedGoalToday,
  };
}

export class StreakRestService {
  async getSummary(params?: GetStreakSummaryParams): Promise<EnchantedStreakSummary> {
    const tz = params?.timezone || getBrowserTimeZone();
    if (isDevPreviewSession()) {
      return buildDevPreviewSummary(loadDevPreviewDoc(), tz, params?.month);
    }
    const qs = new URLSearchParams();
    qs.set("timezone", tz);
    if (params?.month) qs.set("month", params.month);
    return apiFetch<EnchantedStreakSummary>(`/streaks?${qs.toString()}`);
  }

  async recordActivity(input: RecordReadingActivityInput): Promise<EnchantedStreakSummary> {
    const tz = input.timezone || getBrowserTimeZone();
    if (isDevPreviewSession()) {
      const doc = loadDevPreviewDoc();
      if (doc.receipts.includes(input.idempotencyKey)) {
        return buildDevPreviewSummary(doc, tz);
      }
      doc.receipts = [...doc.receipts.slice(-99), input.idempotencyKey];
      const todayDate = getLocalDateIso(tz);
      const prev = doc.days[todayDate] ?? {
        readingSeconds: 0,
        listeningSeconds: 0,
        goalCompleted: false,
        isProtected: false,
      };
      const nextReading = prev.readingSeconds + (input.mode === "reading" ? input.seconds : 0);
      const nextListening = prev.listeningSeconds + (input.mode === "listening" ? input.seconds : 0);
      const wasDone = prev.goalCompleted;
      const doneNow = wasDone || nextReading + nextListening >= doc.dailyGoalMinutes * 60;
      doc.days[todayDate] = {
        ...prev,
        readingSeconds: nextReading,
        listeningSeconds: nextListening,
        goalCompleted: doneNow,
      };

      if (input.bookId) {
        const book = useLibraryStore.getState().books.find((b) => b.id === input.bookId);
        if (book) {
          const idx = doc.history.findIndex(
            (h) => h.activityDate === todayDate && h.bookId === book.id
          );
          const nextEntry = {
            id: `dev-hist-${todayDate}-${book.id}`,
            activityDate: todayDate,
            bookId: book.id,
            bookTitle: book.title,
            bookAuthor: book.author,
            bookCoverUrl: book.coverUrl,
            readingSeconds:
              (idx >= 0 ? doc.history[idx].readingSeconds : 0) +
              (input.mode === "reading" ? input.seconds : 0),
            listeningSeconds:
              (idx >= 0 ? doc.history[idx].listeningSeconds : 0) +
              (input.mode === "listening" ? input.seconds : 0),
            totalSeconds: 0,
            goalCompleted: doneNow,
            lastActivityAt: new Date().toISOString(),
          };
          nextEntry.totalSeconds = nextEntry.readingSeconds + nextEntry.listeningSeconds;
          if (idx >= 0) {
            doc.history[idx] = nextEntry;
          } else {
            doc.history = [nextEntry, ...doc.history].slice(0, 15);
          }
        }
      }

      saveDevPreviewDoc(doc);
      return buildDevPreviewSummary(doc, tz, undefined, !wasDone && doneNow);
    }

    const isUuid = Boolean(
      input.bookId &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.bookId)
    );
    return apiFetch<EnchantedStreakSummary>("/streaks/activity", {
      method: "POST",
      body: {
        bookId: isUuid ? input.bookId : null,
        mode: input.mode,
        seconds: Math.min(120, Math.max(1, Math.round(input.seconds))),
        timezone: tz,
        idempotencyKey: input.idempotencyKey,
      },
    });
  }

  async updateGoal(input: UpdateReadingGoalInput): Promise<EnchantedStreakSummary> {
    const tz = input.timezone || getBrowserTimeZone();
    if (isDevPreviewSession()) {
      const doc = loadDevPreviewDoc();
      if (input.dailyGoalMinutes !== undefined) {
        doc.dailyGoalMinutes = input.dailyGoalMinutes;
      }
      if (input.soundEnabled !== undefined) {
        doc.soundEnabled = input.soundEnabled;
      }
      const todayDate = getLocalDateIso(tz);
      if (doc.days[todayDate]) {
        const total =
          doc.days[todayDate].readingSeconds + doc.days[todayDate].listeningSeconds;
        doc.days[todayDate].goalCompleted = total >= doc.dailyGoalMinutes * 60;
      }
      saveDevPreviewDoc(doc);
      return buildDevPreviewSummary(doc, tz);
    }

    return apiFetch<EnchantedStreakSummary>("/streaks/goal", {
      method: "PATCH",
      body: {
        ...(input.dailyGoalMinutes !== undefined
          ? { dailyGoalMinutes: input.dailyGoalMinutes }
          : {}),
        ...(input.soundEnabled !== undefined ? { soundEnabled: input.soundEnabled } : {}),
        timezone: tz,
      },
    });
  }

  async protectMissedDay(input?: ProtectStreakInput): Promise<EnchantedStreakSummary> {
    const tz = input?.timezone || getBrowserTimeZone();
    if (isDevPreviewSession()) {
      return buildDevPreviewSummary(loadDevPreviewDoc(), tz);
    }
    return apiFetch<EnchantedStreakSummary>("/streaks/protect", {
      method: "POST",
      body: {
        ...(input?.targetDate ? { targetDate: input.targetDate } : {}),
        timezone: tz,
      },
    });
  }

  async dismissMilestone(days: number, timezone?: string): Promise<EnchantedStreakSummary> {
    const tz = timezone || getBrowserTimeZone();
    if (isDevPreviewSession()) {
      const doc = loadDevPreviewDoc();
      doc.celebratedMilestones = Array.from(new Set([...doc.celebratedMilestones, days]));
      saveDevPreviewDoc(doc);
      return buildDevPreviewSummary(doc, tz);
    }
    return apiFetch<EnchantedStreakSummary>(
      `/streaks/milestones/${encodeURIComponent(String(days))}/dismiss?timezone=${encodeURIComponent(tz)}`,
      { method: "POST" }
    );
  }
}
