import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';
import { StreaksService } from './streaks.service.js';
import {
  ALLOWED_DAILY_GOAL_MINUTES,
  recordActivitySchema,
  updateGoalSchema,
} from './streaks.schemas.js';
import {
  computeHistoricalLongestStreak,
  computeProtectionEligibility,
  evaluateEarnedTokens,
  getLocalDateString,
  shiftCalendarDate,
} from './streaks.utils.js';

interface MockActivityRow {
  id: string;
  userId: string;
  activityDate: string;
  readingSeconds: number;
  listeningSeconds: number;
  dailyGoalMinutes: number;
  goalCompleted: boolean;
  goalCompletedAt: Date | null;
  isProtected: boolean;
  timezone: string;
  lastActivityAt: Date;
}

interface MockBookActivityRow {
  id: string;
  userId: string;
  bookId: string;
  activityDate: string;
  readingSeconds: number;
  listeningSeconds: number;
  lastActivityAt: Date;
  book: {
    id: string;
    title: string;
    author: string | null;
    coverUrl: string | null;
    isDeleted: boolean;
  };
}

interface MockProtectionUsage {
  id: string;
  userId: string;
  protectedDate: string;
  streakPreserved: number;
  createdAt: Date;
}

function createInMemoryPrisma(options?: {
  todayDate?: string;
  initialGoalMinutes?: number;
  initialActivities?: Partial<MockActivityRow>[];
  initialBookActivities?: Partial<MockBookActivityRow>[];
  initialProtections?: Partial<MockProtectionUsage>[];
  initialStreakState?: Partial<{
    currentStreak: number;
    longestStreak: number;
    totalReadingDays: number;
    lastCompletedDate: string | null;
    timezone: string;
    protectionTokens: number;
    lastTokenAwardedAtTotalDays: number;
    unlockedAchievements: unknown;
    celebratedMilestones: unknown;
  }>;
}) {
  const userId = '11111111-1111-4111-8111-111111111111';
  const bookId = '22222222-2222-4222-8222-222222222222';
  const receipts = new Set<string>();
  const activities = new Map<string, MockActivityRow>();
  const bookActivities = new Map<string, MockBookActivityRow>();
  const protections: MockProtectionUsage[] = [];

  const prefs = {
    userId,
    dailyReadingGoalMinutes: options?.initialGoalMinutes ?? 10,
    streakSoundEnabled: false,
  };

  let streakState = options?.initialStreakState
    ? {
        id: 'state-1',
        userId,
        currentStreak: options.initialStreakState.currentStreak ?? 0,
        longestStreak: options.initialStreakState.longestStreak ?? 0,
        totalReadingDays: options.initialStreakState.totalReadingDays ?? 0,
        lastCompletedDate: options.initialStreakState.lastCompletedDate ?? null,
        timezone: options.initialStreakState.timezone ?? 'UTC',
        protectionTokens: options.initialStreakState.protectionTokens ?? 0,
        lastTokenAwardedAtTotalDays:
          options.initialStreakState.lastTokenAwardedAtTotalDays ?? 0,
        unlockedAchievements: options.initialStreakState.unlockedAchievements ?? [],
        celebratedMilestones: options.initialStreakState.celebratedMilestones ?? [],
      }
    : null;

  for (const row of options?.initialActivities ?? []) {
    const date = row.activityDate!;
    activities.set(date, {
      id: row.id ?? `act-${date}`,
      userId,
      activityDate: date,
      readingSeconds: row.readingSeconds ?? 0,
      listeningSeconds: row.listeningSeconds ?? 0,
      dailyGoalMinutes: row.dailyGoalMinutes ?? 10,
      goalCompleted: row.goalCompleted ?? false,
      goalCompletedAt: row.goalCompletedAt ?? (row.goalCompleted ? new Date() : null),
      isProtected: row.isProtected ?? false,
      timezone: row.timezone ?? 'UTC',
      lastActivityAt: row.lastActivityAt ?? new Date(),
    });
  }

  for (const row of options?.initialBookActivities ?? []) {
    const key = `${row.activityDate}:${row.bookId}`;
    bookActivities.set(key, {
      id: row.id ?? `ba-${key}`,
      userId,
      bookId: row.bookId ?? bookId,
      activityDate: row.activityDate!,
      readingSeconds: row.readingSeconds ?? 0,
      listeningSeconds: row.listeningSeconds ?? 0,
      lastActivityAt: row.lastActivityAt ?? new Date(),
      book: row.book ?? {
        id: row.bookId ?? bookId,
        title: 'The Whispering Archive',
        author: 'C. Eldrich',
        coverUrl: null,
        isDeleted: false,
      },
    });
  }

  for (const p of options?.initialProtections ?? []) {
    protections.push({
      id: p.id ?? `prot-${p.protectedDate}`,
      userId,
      protectedDate: p.protectedDate!,
      streakPreserved: p.streakPreserved ?? 1,
      createdAt: p.createdAt ?? new Date(),
    });
  }

  const client: Record<string, unknown> = {
    ensureConfigured: vi.fn(),
    $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(client)),
    readingActivityReceipt: {
      createMany: vi.fn(
        async ({
          data,
        }: {
          data: Array<{ userId: string; idempotencyKey: string }>;
        }) => {
          let count = 0;
          for (const item of data) {
            const key = `${item.userId}:${item.idempotencyKey}`;
            if (!receipts.has(key)) {
              receipts.add(key);
              count += 1;
            }
          }
          return { count };
        },
      ),
    },
    userPreference: {
      upsert: vi.fn(
        async ({
          update,
        }: {
          update: { dailyReadingGoalMinutes?: number; streakSoundEnabled?: boolean };
        }) => {
          if (update.dailyReadingGoalMinutes !== undefined) {
            prefs.dailyReadingGoalMinutes = update.dailyReadingGoalMinutes;
          }
          if (update.streakSoundEnabled !== undefined) {
            prefs.streakSoundEnabled = update.streakSoundEnabled;
          }
          return { ...prefs };
        },
      ),
    },
    userReadingStreakState: {
      findUnique: vi.fn(async () => (streakState ? { ...streakState } : null)),
      upsert: vi.fn(
        async ({
          create,
          update,
        }: {
          create: Record<string, unknown>;
          update: Record<string, unknown>;
        }) => {
          if (!streakState) {
            streakState = {
              id: 'state-1',
              userId,
              currentStreak: (create.currentStreak as number) ?? 0,
              longestStreak: (create.longestStreak as number) ?? 0,
              totalReadingDays: (create.totalReadingDays as number) ?? 0,
              lastCompletedDate: (create.lastCompletedDate as string | null) ?? null,
              timezone: (create.timezone as string) ?? 'UTC',
              protectionTokens: (create.protectionTokens as number) ?? 0,
              lastTokenAwardedAtTotalDays:
                (create.lastTokenAwardedAtTotalDays as number) ?? 0,
              unlockedAchievements: create.unlockedAchievements ?? [],
              celebratedMilestones: create.celebratedMilestones ?? [],
            };
          } else {
            streakState = {
              ...streakState,
              ...update,
            };
          }
          return { ...streakState };
        },
      ),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        streakState = {
          ...(streakState ?? {
            id: 'state-1',
            userId,
            currentStreak: 0,
            longestStreak: 0,
            totalReadingDays: 0,
            lastCompletedDate: null,
            timezone: 'UTC',
            protectionTokens: 0,
            lastTokenAwardedAtTotalDays: 0,
            unlockedAchievements: [],
            celebratedMilestones: [],
          }),
          ...data,
        };
        return { ...streakState };
      }),
    },
    dailyReadingActivity: {
      findUnique: vi.fn(
        async ({
          where,
        }: {
          where: { userId_activityDate: { activityDate: string } };
        }) => activities.get(where.userId_activityDate.activityDate) ?? null,
      ),
      findMany: vi.fn(async () =>
        Array.from(activities.values()).sort((a, b) =>
          a.activityDate.localeCompare(b.activityDate),
        ),
      ),
      upsert: vi.fn(
        async ({
          where,
          create,
          update,
        }: {
          where: { userId_activityDate: { activityDate: string } };
          create: Partial<MockActivityRow>;
          update: Partial<MockActivityRow>;
        }) => {
          const date = where.userId_activityDate.activityDate;
          const prev = activities.get(date);
          const next: MockActivityRow = prev
            ? { ...prev, ...update }
            : {
                id: `act-${date}`,
                userId,
                activityDate: date,
                readingSeconds: create.readingSeconds ?? 0,
                listeningSeconds: create.listeningSeconds ?? 0,
                dailyGoalMinutes: create.dailyGoalMinutes ?? 10,
                goalCompleted: create.goalCompleted ?? false,
                goalCompletedAt: create.goalCompletedAt ?? null,
                isProtected: create.isProtected ?? false,
                timezone: create.timezone ?? 'UTC',
                lastActivityAt: create.lastActivityAt ?? new Date(),
              };
          activities.set(date, next);
          return next;
        },
      ),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<MockActivityRow>;
        }) => {
          for (const [date, row] of activities.entries()) {
            if (row.id === where.id) {
              const updated = { ...row, ...data };
              activities.set(date, updated);
              return updated;
            }
          }
          return null;
        },
      ),
    },
    book: {
      findFirst: vi.fn(async ({ where }: { where: { id: string } }) =>
        where.id === bookId ? { id: bookId } : null,
      ),
    },
    dailyBookReadingActivity: {
      findMany: vi.fn(async () => Array.from(bookActivities.values())),
      upsert: vi.fn(
        async ({
          where,
          create,
          update,
        }: {
          where: {
            userId_activityDate_bookId: { activityDate: string; bookId: string };
          };
          create: {
            activityDate: string;
            bookId: string;
            readingSeconds: number;
            listeningSeconds: number;
            lastActivityAt: Date;
          };
          update: {
            readingSeconds: { increment: number };
            listeningSeconds: { increment: number };
            lastActivityAt: Date;
          };
        }) => {
          const key = `${where.userId_activityDate_bookId.activityDate}:${where.userId_activityDate_bookId.bookId}`;
          const prev = bookActivities.get(key);
          const next: MockBookActivityRow = prev
            ? {
                ...prev,
                readingSeconds: prev.readingSeconds + (update.readingSeconds.increment ?? 0),
                listeningSeconds:
                  prev.listeningSeconds + (update.listeningSeconds.increment ?? 0),
                lastActivityAt: update.lastActivityAt,
              }
            : {
                id: `ba-${key}`,
                userId,
                bookId: create.bookId,
                activityDate: create.activityDate,
                readingSeconds: create.readingSeconds,
                listeningSeconds: create.listeningSeconds,
                lastActivityAt: create.lastActivityAt,
                book: {
                  id: bookId,
                  title: 'The Whispering Archive',
                  author: 'C. Eldrich',
                  coverUrl: null,
                  isDeleted: false,
                },
              };
          bookActivities.set(key, next);
          return next;
        },
      ),
    },
    streakProtectionUsage: {
      findMany: vi.fn(async () =>
        [...protections].sort((a, b) => b.protectedDate.localeCompare(a.protectedDate)),
      ),
      create: vi.fn(
        async ({
          data,
        }: {
          data: { userId: string; protectedDate: string; streakPreserved: number };
        }) => {
          const created: MockProtectionUsage = {
            id: `prot-${data.protectedDate}`,
            userId: data.userId,
            protectedDate: data.protectedDate,
            streakPreserved: data.streakPreserved,
            createdAt: new Date(),
          };
          protections.push(created);
          return created;
        },
      ),
    },
  };

  return {
    prisma: client as unknown as PrismaService,
    userId,
    bookId,
    activities,
    getStreakState: () => streakState,
  };
}

describe('Enchanted Reading Streak System (Backend)', () => {
  it('validates allowed goals and rejects invalid daily goals or huge activity spikes', () => {
    for (const goal of ALLOWED_DAILY_GOAL_MINUTES) {
      expect(updateGoalSchema.safeParse({ dailyGoalMinutes: goal }).success).toBe(true);
    }
    expect(updateGoalSchema.safeParse({ dailyGoalMinutes: 7 }).success).toBe(false);
    expect(recordActivitySchema.safeParse({ mode: 'reading', seconds: 120, idempotencyKey: 'abc12345' }).success).toBe(true);
    expect(recordActivitySchema.safeParse({ mode: 'listening', seconds: 999, idempotencyKey: 'abc12345' }).success).toBe(false);
  });

  it('deduplicates activity receipts, completes daily goal across reading + listening, and unlocks Day 3 First Spark', async () => {
    const today = getLocalDateString(new Date(), 'Asia/Kolkata');
    const dayMinus1 = shiftCalendarDate(today, -1);
    const dayMinus2 = shiftCalendarDate(today, -2);

    const harness = createInMemoryPrisma({
      initialActivities: [
        { activityDate: dayMinus2, readingSeconds: 600, dailyGoalMinutes: 10, goalCompleted: true },
        { activityDate: dayMinus1, listeningSeconds: 620, dailyGoalMinutes: 10, goalCompleted: true },
      ],
    });
    const service = new StreaksService(harness.prisma);

    // Record 5 min visual reading + retry same idempotencyKey (must not double count)
    await service.recordActivity(harness.userId, {
      bookId: harness.bookId,
      mode: 'reading',
      seconds: 120,
      timezone: 'Asia/Kolkata',
      idempotencyKey: 'batch-reading-1',
    });
    await service.recordActivity(harness.userId, {
      bookId: harness.bookId,
      mode: 'reading',
      seconds: 120,
      timezone: 'Asia/Kolkata',
      idempotencyKey: 'batch-reading-1', // duplicate!
    });
    const partial = await service.recordActivity(harness.userId, {
      bookId: harness.bookId,
      mode: 'reading',
      seconds: 120,
      timezone: 'Asia/Kolkata',
      idempotencyKey: 'batch-reading-2',
    });

    expect(partial.today.readingSeconds).toBe(240);
    expect(partial.today.goalCompleted).toBe(false);
    expect(partial.currentStreak).toBe(2);

    // Complete 6 more min via listening -> 600 total seconds completes Day 3!
    await service.recordActivity(harness.userId, {
      bookId: harness.bookId,
      mode: 'listening',
      seconds: 120,
      timezone: 'Asia/Kolkata',
      idempotencyKey: 'batch-listen-1',
    });
    await service.recordActivity(harness.userId, {
      bookId: harness.bookId,
      mode: 'listening',
      seconds: 120,
      timezone: 'Asia/Kolkata',
      idempotencyKey: 'batch-listen-2',
    });
    const completed = await service.recordActivity(harness.userId, {
      bookId: harness.bookId,
      mode: 'listening',
      seconds: 120,
      timezone: 'Asia/Kolkata',
      idempotencyKey: 'batch-listen-3',
    });

    expect(completed.today.readingSeconds).toBe(240);
    expect(completed.today.listeningSeconds).toBe(360);
    expect(completed.today.goalCompleted).toBe(true);
    expect(completed.newlyCompletedGoalToday).toBe(true);
    expect(completed.currentStreak).toBe(3);
    expect(completed.longestStreak).toBe(3);
    expect(completed.totalReadingDays).toBe(3);
    expect(completed.protection.availableTokens).toBe(1); // Earned on Day 3!
    expect(completed.achievements.find((a) => a.key === 'first_spark')?.unlocked).toBe(true);
    expect(completed.pendingMilestone?.days).toBe(3);
    expect(completed.history).toHaveLength(1);
    expect(completed.history[0]?.bookTitle).toBe('The Whispering Archive');

    // Dismissing milestone persists and hides it permanently
    const afterDismiss = await service.dismissMilestone(harness.userId, 3, 'Asia/Kolkata');
    expect(afterDismiss.pendingMilestone).toBeNull();
  });

  it('recomputes today completion when changing daily goal while preserving longest streak', async () => {
    const today = getLocalDateString(new Date(), 'UTC');
    const harness = createInMemoryPrisma({
      initialGoalMinutes: 15,
      initialActivities: [
        { activityDate: today, readingSeconds: 660, dailyGoalMinutes: 15, goalCompleted: false },
      ],
      initialStreakState: {
        currentStreak: 0,
        longestStreak: 12,
        totalReadingDays: 20,
        timezone: 'UTC',
      },
    });
    const service = new StreaksService(harness.prisma);

    // Lowering goal to 10 minutes qualifies the 11 minutes already read today!
    const updated = await service.updateGoal(harness.userId, {
      dailyGoalMinutes: 10,
      soundEnabled: true,
      timezone: 'UTC',
    });

    expect(updated.dailyGoalMinutes).toBe(10);
    expect(updated.soundEnabled).toBe(true);
    expect(updated.today.goalCompleted).toBe(true);
    expect(updated.newlyCompletedGoalToday).toBe(true);
    expect(updated.currentStreak).toBe(1);
    expect(updated.longestStreak).toBe(12); // Never decreases!
  });

  it('protects one missed day from yesterday using The Timeless Hourglass and enforces 14-day cooldown', async () => {
    const today = getLocalDateString(new Date(), 'UTC');
    const d1 = shiftCalendarDate(today, -1); // yesterday (missed!)
    const d2 = shiftCalendarDate(today, -2);
    const d3 = shiftCalendarDate(today, -3);
    const d4 = shiftCalendarDate(today, -4);

    const harness = createInMemoryPrisma({
      initialActivities: [
        { activityDate: d4, readingSeconds: 700, goalCompleted: true },
        { activityDate: d3, readingSeconds: 700, goalCompleted: true },
        { activityDate: d2, readingSeconds: 700, goalCompleted: true },
      ],
      initialStreakState: {
        currentStreak: 3,
        longestStreak: 3,
        totalReadingDays: 3,
        protectionTokens: 1,
        lastTokenAwardedAtTotalDays: 3,
        timezone: 'UTC',
      },
    });
    const service = new StreaksService(harness.prisma);

    // Initially yesterday is missed -> currentStreak = 0 until user explicitly confirms protection
    const beforeProtect = await service.getStreakSummary(harness.userId, { timezone: 'UTC' });
    expect(beforeProtect.currentStreak).toBe(0);
    expect(beforeProtect.protection.canProtectYesterday).toBe(true);
    expect(beforeProtect.protection.restorableStreak).toBe(3);
    expect(beforeProtect.protection.yesterdayDate).toBe(d1);

    // Explicitly apply Timeless Hourglass
    const afterProtect = await service.protectMissedDay(harness.userId, {
      targetDate: d1,
      timezone: 'UTC',
    });

    expect(afterProtect.currentStreak).toBe(3); // Preserves real 3 completed days without inflating count
    expect(afterProtect.totalReadingDays).toBe(3);
    expect(afterProtect.protection.availableTokens).toBe(0);
    expect(afterProtect.protection.canProtectYesterday).toBe(false);
    expect(afterProtect.protection.usedHistory).toHaveLength(1);

    // Cannot protect another non-yesterday date or reuse within 14-day cooldown
    await expect(
      service.protectMissedDay(harness.userId, {
        targetDate: shiftCalendarDate(today, -5),
        timezone: 'UTC',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('prevents token farming and blocks protection during 14-day cooldown', () => {
    const first = evaluateEarnedTokens({
      totalReadingDays: 3,
      currentTokens: 0,
      lastAwardedAtTotalDays: 0,
    });
    expect(first).toEqual({ nextTokens: 1, nextLastAwardedAtTotalDays: 3 });

    // Re-evaluating at same totalReadingDays grants nothing
    const repeat = evaluateEarnedTokens({
      totalReadingDays: 3,
      currentTokens: 0,
      lastAwardedAtTotalDays: 3,
    });
    expect(repeat).toEqual({ nextTokens: 0, nextLastAwardedAtTotalDays: 3 });

    // Cap at 2 max held tokens
    const capped = evaluateEarnedTokens({
      totalReadingDays: 21,
      currentTokens: 2,
      lastAwardedAtTotalDays: 7,
    });
    expect(capped.nextTokens).toBe(2);

    // Cooldown calculation
    const dayMap = new Map([
      ['2026-12-26', { activityDate: '2026-12-26', readingSeconds: 600, listeningSeconds: 0, dailyGoalMinutes: 10, goalCompleted: true, goalCompletedAt: null, isProtected: false }],
    ]);
    const blocked = computeProtectionEligibility({
      todayDate: '2026-12-28',
      dayMap,
      availableTokens: 1,
      lastProtectedDate: '2026-12-20',
    });
    expect(blocked.canProtectYesterday).toBe(false);
    expect(blocked.cooldownDaysRemaining).toBe(6);

    expect(computeHistoricalLongestStreak(dayMap)).toBe(1);
  });
});
