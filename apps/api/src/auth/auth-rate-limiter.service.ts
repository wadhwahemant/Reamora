import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

export const AUTH_RATE_LIMIT_WINDOW_MS = 2 * 60 * 1000; // 2 minutes max cooldown
export const AUTH_MAX_ATTEMPTS_PER_EMAIL = 5;
export const AUTH_MAX_ATTEMPTS_PER_IP = 30;

export type AuthRateLimitAction =
  | 'login'
  | 'signup'
  | 'link'
  | 'oauth_init'
  | 'oauth_callback'
  | 'refresh'
  | 'logout';

/**
 * Sliding-window rate limiter protecting authentication endpoints both per-account
 * (email) and per-client IP without blocking legitimate first-time attempts.
 */
@Injectable()
export class AuthRateLimiterService {
  private readonly attemptsByKey = new Map<string, number[]>();

  private normalizeEmailKey(action: 'login' | 'signup' | 'link', email: string): string {
    return `email:${action}:${email.trim().toLowerCase()}`;
  }

  private normalizeIpKey(action: AuthRateLimitAction, ip: string): string {
    return `ip:${action}:${ip.trim() || 'unknown'}`;
  }

  private enforceWindow(
    key: string,
    maxAttempts: number,
    windowMs: number,
    label: string,
    now: number,
  ): void {
    const windowStart = now - windowMs;
    const recent = (this.attemptsByKey.get(key) ?? []).filter((ts) => ts > windowStart);

    if (recent.length >= maxAttempts) {
      const oldestInWindow = recent[0] ?? now;
      const retryAfterMs = Math.min(
        windowMs,
        Math.max(1000, oldestInWindow + windowMs - now),
      );
      const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);

      throw new HttpException(
        {
          code: 'AUTH_RATE_LIMITED',
          message: `Too many ${label} attempts. Please wait ${retryAfterSeconds}s before retrying.`,
          retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    recent.push(now);
    this.attemptsByKey.set(key, recent);

    if (this.attemptsByKey.size > 5000) {
      for (const [k, timestamps] of this.attemptsByKey.entries()) {
        if (!timestamps.some((ts) => ts > windowStart)) {
          this.attemptsByKey.delete(k);
        }
      }
    }
  }

  checkAndRecord(
    action: 'login' | 'signup' | 'link',
    email: string,
    now = Date.now(),
  ): void {
    this.enforceWindow(
      this.normalizeEmailKey(action, email),
      AUTH_MAX_ATTEMPTS_PER_EMAIL,
      AUTH_RATE_LIMIT_WINDOW_MS,
      `${action} for this account`,
      now,
    );
  }

  checkAndRecordIp(
    action: AuthRateLimitAction,
    ip: string | undefined,
    now = Date.now(),
  ): void {
    if (!ip) return;
    this.enforceWindow(
      this.normalizeIpKey(action, ip),
      AUTH_MAX_ATTEMPTS_PER_IP,
      AUTH_RATE_LIMIT_WINDOW_MS,
      `${action} from this address`,
      now,
    );
  }

  clearForEmail(action: 'login' | 'signup' | 'link', email: string): void {
    this.attemptsByKey.delete(this.normalizeEmailKey(action, email));
  }
}
