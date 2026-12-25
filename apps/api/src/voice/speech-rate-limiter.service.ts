import { HttpException, HttpStatus, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const DEFAULT_SPEECH_RATE_LIMIT_MAX = 20;
export const DEFAULT_SPEECH_RATE_LIMIT_WINDOW_MS = 60_000;

/**
 * User-scoped sliding-window rate limiter protecting speech-to-text endpoints
 * from abusive burst uploads without affecting unrelated users.
 */
@Injectable()
export class SpeechRateLimiterService {
  private readonly requestsByUser = new Map<string, number[]>();

  constructor(@Optional() private readonly configService?: ConfigService) {}

  private getMaxRequests(): number {
    return (
      this.configService?.get<number>('SPEECH_RATE_LIMIT_MAX_REQUESTS') ??
      DEFAULT_SPEECH_RATE_LIMIT_MAX
    );
  }

  private getWindowMs(): number {
    return (
      this.configService?.get<number>('SPEECH_RATE_LIMIT_WINDOW_MS') ??
      DEFAULT_SPEECH_RATE_LIMIT_WINDOW_MS
    );
  }

  checkAndRecord(userId: string, now = Date.now()): void {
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
          code: 'SPEECH_RATE_LIMITED',
          message: `Too many speech transcription requests. Please wait ${retryAfterSeconds}s before trying again.`,
          retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    recent.push(now);
    this.requestsByUser.set(userId, recent);

    if (this.requestsByUser.size > 5000) {
      for (const [k, timestamps] of this.requestsByUser.entries()) {
        if (!timestamps.some((ts) => ts > windowStart)) {
          this.requestsByUser.delete(k);
        }
      }
    }
  }
}
