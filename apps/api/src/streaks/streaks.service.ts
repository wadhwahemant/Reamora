import { BadRequestException, Injectable } from '@nestjs/common';
import { buildReadableBookWhere } from '../books/book-access.util.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  ALLOWED_DAILY_GOAL_MINUTES,
  MAX_PROTECTION_TOKENS,
  PROTECTION_COOLDOWN_DAYS,
  type DailyGoalMinutes,
  type EnchantedStreakSummaryResponse,
  type ProtectStreakInput,
  type ReadingHistoryEntryDto,
  type RecordActivityInput,
  type UpdateGoalInput,
} from './streaks.schemas.js';
import {
  type ActivityDayRecord,
  buildCalendarDays,
  buildUnlockedAchievementsList,
  buildWeeklyTracker,
  computeHistoricalLongestStreak,
  computeProtectionEligibility,
  countChainEndingAt,
  evaluateEarnedTokens,
  getLocalDateString,
  normalizeDailyGoalMinutes,
  parseMonthOrFallback,
  resolvePendingMilestone,
  resolveValidTimeZone,
  selectContextualMessage,
  shiftCalendarDate,
} from './streaks.utils.js';

type DbClient = Prisma.TransactionClient | PrismaService;

@Injectable()
export class StreaksService {
  constructor(private readonly prisma: PrismaService) {}

  async getStreakSummary(
    userId: string,
    options?: {
      timezone?: string;
      month?: string;
      newlyCompletedGoalToday?: boolean;
      newlyUnlockedAchievements?: string[];
    },
  ): Promise<EnchantedStreakSummaryResponse> {
    this.prisma.ensureConfigured();

    const { summary } = await this.buildSummaryWithDb(this.prisma, userId, {
      timezone: options?.timezone,
      month: options?.month,
      persistStateIfNeeded: true,
      newlyCompletedGoalToday: options?.newlyCompletedGoalToday,
      newlyUnlockedAchievements: options?.newlyUnlockedAchievements,
    });

    return summary;
  }

  async recordActivity(
    userId: string,
    input: RecordActivityInput,
  ): Promise<EnchantedStreakSummaryResponse> {
    this.prisma.ensureConfigured();

    const timeZone = resolveValidTimeZone(input.timezone);
    const now = new Date();
    const todayDate = getLocalDateString(now, timeZone);

    return this.prisma.$transaction(async (tx) => {
      const receiptInsert = await tx.readingActivityReceipt.createMany({
        data: [{ userId, idempotencyKey: input.idempotencyKey }],
        skipDuplicates: true,
      });

      if (receiptInsert.count === 0) {
        const { summary } = await this.buildSummaryWithDb(tx, userId, {
          timezone: timeZone,
          persistStateIfNeeded: true,
        });
        return summary;
      }

      const prefs = await tx.userPreference.upsert({
        where: { userId },
        create: { userId },
        update: {},
      });

      const activeGoalMinutes = normalizeDailyGoalMinutes(prefs.dailyReadingGoalMinutes);
      const existingToday = await tx.dailyReadingActivity.findUnique({
        where: { userId_activityDate: { userId, activityDate: todayDate } },
      });

      const prevReadingSeconds = existingToday?.readingSeconds ?? 0;
      const prevListeningSeconds = existingToday?.listeningSeconds ?? 0;
      const nextReadingSeconds =
        prevReadingSeconds + (input.mode === 'reading' ? input.seconds : 0);
      const nextListeningSeconds =
        prevListeningSeconds + (input.mode === 'listening' ? input.seconds : 0);
      const nextTotalSeconds = nextReadingSeconds + nextListeningSeconds;

      const wasCompletedToday = Boolean(existingToday?.goalCompleted);
      const isCompletedNow = wasCompletedToday || nextTotalSeconds >= activeGoalMinutes * 60;
      const newlyCompletedGoalToday = !wasCompletedToday && isCompletedNow;

      await tx.dailyReadingActivity.upsert({
        where: { userId_activityDate: { userId, activityDate: todayDate } },
        create: {
          userId,
          activityDate: todayDate,
          readingSeconds: nextReadingSeconds,
          listeningSeconds: nextListeningSeconds,
          dailyGoalMinutes: activeGoalMinutes,
          goalCompleted: isCompletedNow,
          goalCompletedAt: isCompletedNow ? now : null,
          timezone: timeZone,
          lastActivityAt: now,
        },
        update: {
          readingSeconds: nextReadingSeconds,
          listeningSeconds: nextListeningSeconds,
          dailyGoalMinutes: activeGoalMinutes,
          goalCompleted: isCompletedNow,
          goalCompletedAt: existingToday?.goalCompletedAt ?? (isCompletedNow ? now : null),
          timezone: timeZone,
          lastActivityAt: now,
        },
      });

      if (input.bookId) {
        const readableBook = await tx.book.findFirst({
          where: buildReadableBookWhere(userId, input.bookId),
          select: { id: true },
        });
        if (readableBook) {
          await tx.dailyBookReadingActivity.upsert({
            where: {
              userId_activityDate_bookId: {
                userId,
                activityDate: todayDate,
                bookId: readableBook.id,
              },
            },
            create: {
              userId,
              bookId: readableBook.id,
              activityDate: todayDate,
              readingSeconds: input.mode === 'reading' ? input.seconds : 0,
              listeningSeconds: input.mode === 'listening' ? input.seconds : 0,
              lastActivityAt: now,
            },
            update: {
              readingSeconds: {
                increment: input.mode === 'reading' ? input.seconds : 0,
              },
              listeningSeconds: {
                increment: input.mode === 'listening' ? input.seconds : 0,
              },
              lastActivityAt: now,
            },
          });
        }
      }

      const { summary } = await this.buildSummaryWithDb(tx, userId, {
        timezone: timeZone,
        persistStateIfNeeded: true,
        newlyCompletedGoalToday,
      });
      return summary;
    });
  }

  async updateGoal(
    userId: string,
    input: UpdateGoalInput,
  ): Promise<EnchantedStreakSummaryResponse> {
    this.prisma.ensureConfigured();

    const timeZone = resolveValidTimeZone(input.timezone);
    const now = new Date();
    const todayDate = getLocalDateString(now, timeZone);

    return this.prisma.$transaction(async (tx) => {
      const updatedPrefs = await tx.userPreference.upsert({
        where: { userId },
        create: {
          userId,
          ...(input.dailyGoalMinutes !== undefined
            ? { dailyReadingGoalMinutes: input.dailyGoalMinutes }
            : {}),
          ...(input.soundEnabled !== undefined
            ? { streakSoundEnabled: input.soundEnabled }
            : {}),
        },
        update: {
          ...(input.dailyGoalMinutes !== undefined
            ? { dailyReadingGoalMinutes: input.dailyGoalMinutes }
            : {}),
          ...(input.soundEnabled !== undefined
            ? { streakSoundEnabled: input.soundEnabled }
            : {}),
        },
      });

      const activeGoalMinutes = normalizeDailyGoalMinutes(updatedPrefs.dailyReadingGoalMinutes);
      let newlyCompletedGoalToday = false;

      if (input.dailyGoalMinutes !== undefined) {
        const existingToday = await tx.dailyReadingActivity.findUnique({
          where: { userId_activityDate: { userId, activityDate: todayDate } },
        });
        if (existingToday) {
          const totalSeconds = existingToday.readingSeconds + existingToday.listeningSeconds;
          const nextCompleted = totalSeconds >= activeGoalMinutes * 60;
          if (!existingToday.goalCompleted && nextCompleted) {
            newlyCompletedGoalToday = true;
          }
          await tx.dailyReadingActivity.update({
            where: { id: existingToday.id },
            data: {
              dailyGoalMinutes: activeGoalMinutes,
              goalCompleted: nextCompleted,
              goalCompletedAt: nextCompleted ? (existingToday.goalCompletedAt ?? now) : null,
            },
          });
        }
      }

      const { summary } = await this.buildSummaryWithDb(tx, userId, {
        timezone: timeZone,
        persistStateIfNeeded: true,
        newlyCompletedGoalToday,
      });
      return summary;
    });
  }

  async protectMissedDay(
    userId: string,
    input: ProtectStreakInput,
  ): Promise<EnchantedStreakSummaryResponse> {
    this.prisma.ensureConfigured();

    const timeZone = resolveValidTimeZone(input.timezone);
    const now = new Date();
    const todayDate = getLocalDateString(now, timeZone);
    const yesterdayDate = shiftCalendarDate(todayDate, -1);

    if (input.targetDate && input.targetDate !== yesterdayDate) {
      throw new BadRequestException({
        code: 'INVALID_PROTECTION_DATE',
        message: 'The Timeless Hourglass can only shield a single missed day immediately preceding today.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const state = await tx.userReadingStreakState.findUnique({ where: { userId } });
      const availableTokens = state?.protectionTokens ?? 0;
      if (availableTokens < 1) {
        throw new BadRequestException({
          code: 'NO_PROTECTION_TOKENS',
          message: 'You have no Timeless Hourglass charges available yet.',
        });
      }

      const [activityRows, protectionRows] = await Promise.all([
        tx.dailyReadingActivity.findMany({ where: { userId }, orderBy: { activityDate: 'asc' } }),
        tx.streakProtectionUsage.findMany({ where: { userId }, orderBy: { protectedDate: 'desc' } }),
      ]);

      const dayMap = new Map<string, ActivityDayRecord>(
        activityRows.map((r) => [
          r.activityDate,
          {
            activityDate: r.activityDate,
            readingSeconds: r.readingSeconds,
            listeningSeconds: r.listeningSeconds,
            dailyGoalMinutes: r.dailyGoalMinutes,
            goalCompleted: r.goalCompleted,
            goalCompletedAt: r.goalCompletedAt,
            isProtected: r.isProtected,
          },
        ]),
      );

      const lastProtectedDate = protectionRows[0]?.protectedDate ?? null;
      const eligibility = computeProtectionEligibility({
        todayDate,
        dayMap,
        availableTokens,
        lastProtectedDate,
      });

      if (!eligibility.canProtectYesterday) {
        if (eligibility.cooldownDaysRemaining > 0) {
          throw new BadRequestException({
            code: 'PROTECTION_COOLDOWN_ACTIVE',
            message: `The Timeless Hourglass needs ${eligibility.cooldownDaysRemaining} more day(s) to recharge between uses.`,
          });
        }
        throw new BadRequestException({
          code: 'STREAK_NOT_ELIGIBLE_FOR_PROTECTION',
          message: 'There is no eligible single missed day from yesterday to protect.',
        });
      }

      const prefs = await tx.userPreference.upsert({
        where: { userId },
        create: { userId },
        update: {},
      });
      const activeGoalMinutes = normalizeDailyGoalMinutes(prefs.dailyReadingGoalMinutes);

      await tx.streakProtectionUsage.create({
        data: {
          userId,
          protectedDate: yesterdayDate,
          streakPreserved: eligibility.restorableStreak,
        },
      });

      await tx.dailyReadingActivity.upsert({
        where: { userId_activityDate: { userId, activityDate: yesterdayDate } },
        create: {
          userId,
          activityDate: yesterdayDate,
          readingSeconds: 0,
          listeningSeconds: 0,
          dailyGoalMinutes: activeGoalMinutes,
          goalCompleted: false,
          isProtected: true,
          timezone: timeZone,
          lastActivityAt: now,
        },
        update: {
          isProtected: true,
          timezone: timeZone,
        },
      });

      await tx.userReadingStreakState.update({
        where: { userId },
        data: {
          protectionTokens: Math.max(0, availableTokens - 1),
          timezone: timeZone,
        },
      });

      const { summary } = await this.buildSummaryWithDb(tx, userId, {
        timezone: timeZone,
        persistStateIfNeeded: true,
      });
      return summary;
    });
  }

  async dismissMilestone(
    userId: string,
    days: number,
    timezone?: string,
  ): Promise<EnchantedStreakSummaryResponse> {
    this.prisma.ensureConfigured();

    const safeTz = resolveValidTimeZone(timezone);

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.userReadingStreakState.findUnique({ where: { userId } });
      const prevCelebrated = Array.isArray(existing?.celebratedMilestones)
        ? existing.celebratedMilestones.filter((v): v is number => typeof v === 'number')
        : [];
      const merged = Array.from(new Set([...prevCelebrated, days])).sort((a, b) => a - b);

      await tx.userReadingStreakState.upsert({
        where: { userId },
        create: {
          userId,
          timezone: safeTz,
          celebratedMilestones: merged as unknown as Prisma.InputJsonValue,
        },
        update: {
          celebratedMilestones: merged as unknown as Prisma.InputJsonValue,
        },
      });

      const { summary } = await this.buildSummaryWithDb(tx, userId, {
        timezone: safeTz,
        persistStateIfNeeded: true,
      });
      return summary;
    });
  }

  private async buildSummaryWithDb(
    db: DbClient,
    userId: string,
    options: {
      timezone?: string;
      month?: string;
      persistStateIfNeeded?: boolean;
      newlyCompletedGoalToday?: boolean;
      newlyUnlockedAchievements?: string[];
    },
  ): Promise<{ summary: EnchantedStreakSummaryResponse }> {
    const [prefs, prevState, activityRows, protectionRows, bookHistoryRows] = await Promise.all([
      db.userPreference.upsert({
        where: { userId },
        create: { userId },
        update: {},
      }),
      db.userReadingStreakState.findUnique({ where: { userId } }),
      db.dailyReadingActivity.findMany({
        where: { userId },
        orderBy: { activityDate: 'asc' },
      }),
      db.streakProtectionUsage.findMany({
        where: { userId },
        orderBy: { protectedDate: 'desc' },
      }),
      db.dailyBookReadingActivity.findMany({
        where: { userId },
        orderBy: { lastActivityAt: 'desc' },
        take: 15,
        include: {
          book: {
            select: {
              id: true,
              title: true,
              author: true,
              coverUrl: true,
              isDeleted: true,
            },
          },
        },
      }),
    ]);

    const resolvedTz = options.timezone
      ? resolveValidTimeZone(options.timezone)
      : resolveValidTimeZone(prevState?.timezone);
    const now = new Date();
    const todayDate = getLocalDateString(now, resolvedTz);
    const yesterdayDate = shiftCalendarDate(todayDate, -1);

    const activeGoalMinutes = normalizeDailyGoalMinutes(prefs.dailyReadingGoalMinutes);

    const dayMap = new Map<string, ActivityDayRecord>(
      activityRows.map((row) => [
        row.activityDate,
        {
          activityDate: row.activityDate,
          readingSeconds: row.readingSeconds,
          listeningSeconds: row.listeningSeconds,
          dailyGoalMinutes: row.dailyGoalMinutes,
          goalCompleted: row.goalCompleted,
          goalCompletedAt: row.goalCompletedAt,
          isProtected: row.isProtected,
        },
      ]),
    );

    const todayRec = dayMap.get(todayDate);
    const yesterdayRec = dayMap.get(yesterdayDate);

    const anchorDate =
      todayRec && (todayRec.goalCompleted || todayRec.isProtected)
        ? todayDate
        : yesterdayRec && (yesterdayRec.goalCompleted || yesterdayRec.isProtected)
          ? yesterdayDate
          : null;

    const currentStreak = anchorDate
      ? countChainEndingAt(anchorDate, dayMap).completedDaysCount
      : 0;
    const historicalLongest = computeHistoricalLongestStreak(dayMap);
    const longestStreak = Math.max(
      prevState?.longestStreak ?? 0,
      historicalLongest,
      currentStreak,
    );
    const totalReadingDays = activityRows.filter((r) => r.goalCompleted).length;

    let lastCompletedDate = prevState?.lastCompletedDate ?? null;
    for (let i = activityRows.length - 1; i >= 0; i -= 1) {
      if (activityRows[i].goalCompleted) {
        lastCompletedDate = activityRows[i].activityDate;
        break;
      }
    }

    const tokenEval = evaluateEarnedTokens({
      totalReadingDays,
      currentTokens: prevState?.protectionTokens ?? 0,
      lastAwardedAtTotalDays: prevState?.lastTokenAwardedAtTotalDays ?? 0,
    });

    const effectivePeakStreak = Math.max(currentStreak, longestStreak);
    const achievementsEval = buildUnlockedAchievementsList({
      existingJson: prevState?.unlockedAchievements,
      effectivePeakStreak,
      nowIso: now.toISOString(),
    });

    if (options.persistStateIfNeeded) {
      const stateNeedsSync =
        !prevState ||
        prevState.currentStreak !== currentStreak ||
        prevState.longestStreak !== longestStreak ||
        prevState.totalReadingDays !== totalReadingDays ||
        prevState.lastCompletedDate !== lastCompletedDate ||
        prevState.timezone !== resolvedTz ||
        prevState.protectionTokens !== tokenEval.nextTokens ||
        prevState.lastTokenAwardedAtTotalDays !== tokenEval.nextLastAwardedAtTotalDays ||
        achievementsEval.newlyUnlockedKeys.length > 0;

      if (stateNeedsSync) {
        await db.userReadingStreakState.upsert({
          where: { userId },
          create: {
            userId,
            currentStreak,
            longestStreak,
            totalReadingDays,
            lastCompletedDate,
            timezone: resolvedTz,
            protectionTokens: tokenEval.nextTokens,
            lastTokenAwardedAtTotalDays: tokenEval.nextLastAwardedAtTotalDays,
            unlockedAchievements:
              achievementsEval.records as unknown as Prisma.InputJsonValue,
            celebratedMilestones: (Array.isArray(prevState?.celebratedMilestones)
              ? prevState.celebratedMilestones
              : []) as unknown as Prisma.InputJsonValue,
          },
          update: {
            currentStreak,
            longestStreak,
            totalReadingDays,
            lastCompletedDate,
            timezone: resolvedTz,
            protectionTokens: tokenEval.nextTokens,
            lastTokenAwardedAtTotalDays: tokenEval.nextLastAwardedAtTotalDays,
            unlockedAchievements:
              achievementsEval.records as unknown as Prisma.InputJsonValue,
          },
        });
      }
    }

    const lastProtectedDate = protectionRows[0]?.protectedDate ?? null;
    const protectionEligibility = computeProtectionEligibility({
      todayDate,
      dayMap,
      availableTokens: tokenEval.nextTokens,
      lastProtectedDate,
    });

    const weeklyTracker = buildWeeklyTracker(todayDate, dayMap);
    const parsedMonth = parseMonthOrFallback(options.month, todayDate);
    const calendarDays = buildCalendarDays({
      dates: parsedMonth.dates,
      todayDate,
      activeGoalMinutes,
      dayMap,
    });

    const pendingMilestone = resolvePendingMilestone({
      currentStreak,
      celebratedJson: prevState?.celebratedMilestones,
    });

    const history: ReadingHistoryEntryDto[] = bookHistoryRows
      .filter((row) => row.book && !row.book.isDeleted && row.readingSeconds + row.listeningSeconds > 0)
      .map((row) => ({
        id: row.id,
        activityDate: row.activityDate,
        bookId: row.bookId,
        bookTitle: row.book.title,
        bookAuthor: row.book.author,
        bookCoverUrl: row.book.coverUrl,
        readingSeconds: row.readingSeconds,
        listeningSeconds: row.listeningSeconds,
        totalSeconds: row.readingSeconds + row.listeningSeconds,
        goalCompleted: Boolean(dayMap.get(row.activityDate)?.goalCompleted),
        lastActivityAt: row.lastActivityAt.toISOString(),
      }));

    const todayCompleted = Boolean(todayRec?.goalCompleted);
    const isNewReader = currentStreak === 0 && totalReadingDays === 0 && (todayRec?.readingSeconds ?? 0) + (todayRec?.listeningSeconds ?? 0) === 0;

    return {
      summary: {
        timezone: resolvedTz,
        todayDate,
        currentStreak,
        longestStreak,
        totalReadingDays,
        dailyGoalMinutes: activeGoalMinutes,
        soundEnabled: Boolean(prefs.streakSoundEnabled),
        isNewReader,
        motivationalMessage: selectContextualMessage({
          currentStreak,
          totalReadingDays,
          todayCompleted,
          canProtectYesterday: protectionEligibility.canProtectYesterday,
          yesterdayMissed: protectionEligibility.yesterdayMissed,
        }),
        today: {
          activityDate: todayDate,
          readingSeconds: todayRec?.readingSeconds ?? 0,
          listeningSeconds: todayRec?.listeningSeconds ?? 0,
          totalSeconds: (todayRec?.readingSeconds ?? 0) + (todayRec?.listeningSeconds ?? 0),
          goalMinutes: (ALLOWED_DAILY_GOAL_MINUTES.includes(
            (todayRec?.dailyGoalMinutes ?? activeGoalMinutes) as DailyGoalMinutes,
          )
            ? (todayRec?.dailyGoalMinutes ?? activeGoalMinutes)
            : activeGoalMinutes) as DailyGoalMinutes,
          goalCompleted: todayCompleted,
          goalCompletedAt: todayRec?.goalCompletedAt?.toISOString() ?? null,
          isProtected: Boolean(todayRec?.isProtected),
        },
        weeklyTracker,
        calendar: {
          month: parsedMonth.month,
          monthLabel: parsedMonth.monthLabel,
          daysInMonth: parsedMonth.daysInMonth,
          firstDayOffset: parsedMonth.firstDayOffset,
          days: calendarDays,
        },
        achievements: achievementsEval.dtoList,
        nextAchievement: achievementsEval.nextAchievement,
        pendingMilestone,
        protection: {
          name: 'The Timeless Hourglass',
          availableTokens: tokenEval.nextTokens,
          maxTokens: MAX_PROTECTION_TOKENS,
          canProtectYesterday: protectionEligibility.canProtectYesterday,
          yesterdayDate: protectionEligibility.yesterdayDate,
          restorableStreak: protectionEligibility.restorableStreak,
          cooldownDaysRemaining: protectionEligibility.cooldownDaysRemaining,
          lastProtectedDate,
          earnRuleDescription: `Earn 1 Hourglass charge at 3 reading days, then every 7 completed days (max ${MAX_PROTECTION_TOKENS}). Shields 1 missed day from yesterday with a ${PROTECTION_COOLDOWN_DAYS}-day recharge.`,
          usedHistory: protectionRows.map((u) => ({
            protectedDate: u.protectedDate,
            streakPreserved: u.streakPreserved,
            usedAt: u.createdAt.toISOString(),
          })),
        },
        history,
        newlyCompletedGoalToday: options.newlyCompletedGoalToday,
        newlyUnlockedAchievements:
          options.newlyUnlockedAchievements ??
          (achievementsEval.newlyUnlockedKeys.length > 0
            ? achievementsEval.newlyUnlockedKeys
            : undefined),
      },
    };
  }
}
