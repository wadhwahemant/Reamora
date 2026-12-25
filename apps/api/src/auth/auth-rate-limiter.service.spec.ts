import { HttpException, HttpStatus } from '@nestjs/common';
import {
  AUTH_MAX_ATTEMPTS_PER_EMAIL,
  AUTH_RATE_LIMIT_WINDOW_MS,
  AuthRateLimiterService,
} from './auth-rate-limiter.service.js';

describe('AuthRateLimiterService', () => {
  it('never blocks first-time attempts for different email accounts', () => {
    const limiter = new AuthRateLimiterService();
    const baseTime = 1_700_000_000_000;

    // Exhaust attempts for account A
    for (let i = 0; i < AUTH_MAX_ATTEMPTS_PER_EMAIL; i += 1) {
      limiter.checkAndRecord('login', 'account-a@example.com', baseTime + i * 100);
    }

    // Account A is now rate limited
    expect(() =>
      limiter.checkAndRecord('login', 'account-a@example.com', baseTime + 1000),
    ).toThrow(HttpException);

    // First-time attempt with a different account succeeds immediately
    expect(() =>
      limiter.checkAndRecord('login', 'account-b@example.com', baseTime + 1000),
    ).not.toThrow();
  });

  it('caps lockout window at max 2 minutes and resets once the window passes', () => {
    const limiter = new AuthRateLimiterService();
    const start = 1_700_000_000_000;

    for (let i = 0; i < AUTH_MAX_ATTEMPTS_PER_EMAIL; i += 1) {
      limiter.checkAndRecord('login', 'repeat@example.com', start);
    }

    try {
      limiter.checkAndRecord('login', 'repeat@example.com', start + 5000);
      expect.unreachable('Expected 429 HttpException');
    } catch (err) {
      expect(err).toBeInstanceOf(HttpException);
      const httpErr = err as HttpException;
      expect(httpErr.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      const body = httpErr.getResponse() as { code: string; retryAfterSeconds: number };
      expect(body.code).toBe('AUTH_RATE_LIMITED');
      expect(body.retryAfterSeconds).toBeGreaterThan(0);
      expect(body.retryAfterSeconds).toBeLessThanOrEqual(120);
    }

    // After 2 minutes window passes, attempts succeed again cleanly
    expect(() =>
      limiter.checkAndRecord(
        'login',
        'repeat@example.com',
        start + AUTH_RATE_LIMIT_WINDOW_MS + 1,
      ),
    ).not.toThrow();
  });
});
