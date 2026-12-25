import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

export const AUTH_RATE_LIMIT_WINDOW_MS = 2 * 60 * 1000; // 2 minutes max cooldown
export const AUTH_MAX_ATTEMPTS_PER_EMAIL = 5;

/**
 * Per-account (email-scoped) sliding-window rate limiter.
 * Repeated attempts on the same email are temporarily paused for at most 2 minutes;
 * first-time attempts on any different email are never blocked.
 */
@Injectable()
export class AuthRateLimiterService {
  private readonly attemptsByKey = new Map<string, number[]>();

  private normalizeKey(action: 'login' | 'signup', email: string): string {
    return `${action}:${email.trim().toLowerCase()}`;
  }

  checkAndRecord(
    action: 'login' | 'signup',
    email: string,
    now = Date.now(),
  ): void {
    const key = this.normalizeKey(action, email);
    const windowStart = now - AUTH_RATE_LIMIT_WINDOW_MS;
    const recent = (this.attemptsByKey.get(key) ?? []).filter((ts) => ts > windowStart);

    if (recent.length >= AUTH_MAX_ATTEMPTS_PER_EMAIL) {
      const oldestInWindow = recent[0] ?? now;
      const retryAfterMs = Math.min(
        AUTH_RATE_LIMIT_WINDOW_MS,
        Math.max(1000, oldestInWindow + AUTH_RATE_LIMIT_WINDOW_MS - now),
      );
      const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);

      throw new HttpException(
        {
          code: 'AUTH_RATE_LIMITED',
          message: `Too many ${action} attempts for this account. Please wait ${retryAfterSeconds}s (max 2 minutes) before retrying.`,
          retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    recent.push(now);
    this.attemptsByKey.set(key, recent);

    // Keep map bounded if large number of distinct keys accumulate
    if (this.attemptsByKey.size > 5000) {
      for (const [k, timestamps] of this.attemptsByKey.entries()) {
        if (!timestamps.some((ts) => ts > windowStart)) {
          this.attemptsByKey.delete(k);
        }
      }
    }
  }

  clearForEmail(action: 'login' | 'signup', email: string): void {
    this.attemptsByKey.delete(this.normalizeKey(action, email));
  }
}
