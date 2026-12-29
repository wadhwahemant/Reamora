import { HttpException, HttpStatus, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';

export const DEFAULT_VISUAL_RATE_LIMIT_MAX = 15;
export const DEFAULT_VISUAL_RATE_LIMIT_WINDOW_MS = 60_000;
export const DEFAULT_VISUAL_DAILY_IMAGE_LIMIT = 40;

/**
 * Protects costly Gemini & Sarvam generation endpoints against bursts,
 * concurrent duplicate jobs, and excessive daily per-user image spend.
 */
@Injectable()
export class VisualReaderRateLimiterService {
  private readonly requestsByUser = new Map<string, number[]>();
  private readonly inFlightLocks = new Set<string>();

  constructor(
    @Optional() private readonly configService?: ConfigService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  private getMaxRequests(): number {
    return (
      this.configService?.get<number>('VISUAL_READER_RATE_LIMIT_MAX_REQUESTS') ??
      DEFAULT_VISUAL_RATE_LIMIT_MAX
    );
  }

  private getWindowMs(): number {
    return (
      this.configService?.get<number>('VISUAL_READER_RATE_LIMIT_WINDOW_MS') ??
      DEFAULT_VISUAL_RATE_LIMIT_WINDOW_MS
    );
  }

  getDailyImageLimit(): number {
    return (
      this.configService?.get<number>('VISUAL_READER_MAX_DAILY_IMAGES_PER_USER') ??
      DEFAULT_VISUAL_DAILY_IMAGE_LIMIT
    );
  }

  checkRateLimit(userId: string, now = Date.now()): void {
    const windowMs = this.getWindowMs();
    const maxRequests = this.getMaxRequests();
    const windowStart = now - windowMs;
    const recent = (this.requestsByUser.get(userId) ?? []).filter((ts) => ts > windowStart);

    if (recent.length >= maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterMs = Math.max(1000, oldest + windowMs - now);
      const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);
      throw new HttpException(
        {
          code: 'VISUAL_READER_RATE_LIMITED',
          message: `Too many illustration requests. Please wait ${retryAfterSeconds}s before trying again.`,
          retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    recent.push(now);
    this.requestsByUser.set(userId, recent);

    if (this.requestsByUser.size > 4000) {
      for (const [key, timestamps] of this.requestsByUser.entries()) {
        if (!timestamps.some((ts) => ts > windowStart)) {
          this.requestsByUser.delete(key);
        }
      }
    }
  }

  async getDailyUsageSummary(userId: string): Promise<{
    dailyImagesGenerated: number;
    dailyImageLimit: number;
    remainingDailyImages: number;
  }> {
    const dailyImageLimit = this.getDailyImageLimit();
    if (
      !this.prisma ||
      !this.prisma.isDatabaseConfigured() ||
      typeof this.prisma.aiGenerationLog?.count !== 'function'
    ) {
      return {
        dailyImagesGenerated: 0,
        dailyImageLimit,
        remainingDailyImages: dailyImageLimit,
      };
    }

    const utcMidnight = new Date();
    utcMidnight.setUTCHours(0, 0, 0, 0);

    const dailyImagesGenerated = await this.prisma.aiGenerationLog.count({
      where: {
        userId,
        provider: 'gemini',
        status: 'SUCCESS',
        feature: { in: ['VISUAL_SCENE', 'VISUAL_CHARACTER_REF'] },
        createdAt: { gte: utcMidnight },
      },
    });

    return {
      dailyImagesGenerated,
      dailyImageLimit,
      remainingDailyImages: Math.max(0, dailyImageLimit - dailyImagesGenerated),
    };
  }

  async assertWithinDailyQuota(userId: string): Promise<void> {
    const summary = await this.getDailyUsageSummary(userId);
    if (summary.dailyImagesGenerated >= summary.dailyImageLimit) {
      throw new HttpException(
        {
          code: 'VISUAL_DAILY_QUOTA_EXCEEDED',
          message: `Daily illustration limit reached (${summary.dailyImagesGenerated}/${summary.dailyImageLimit} images today). Existing illustrations remain saved and viewable.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  acquireJobLock(lockKey: string): () => void {
    if (this.inFlightLocks.has(lockKey)) {
      throw new HttpException(
        {
          code: 'VISUAL_JOB_IN_PROGRESS',
          message: 'An illustration job for this target is already in progress. Please wait for it to finish.',
        },
        HttpStatus.CONFLICT,
      );
    }
    this.inFlightLocks.add(lockKey);
    return () => {
      this.inFlightLocks.delete(lockKey);
    };
  }
}
