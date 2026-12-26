import crypto from 'node:crypto';
import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import type { EnvConfig } from '../config/env.schema.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { constantTimeStringEquals, hashOpaqueToken } from './cookie.util.js';

const DEFAULT_SESSION_TTL_DAYS = 14;
const DEFAULT_SESSION_IDLE_HOURS = 168;
const SESSION_ROTATION_INTERVAL_MS = 6 * 60 * 60 * 1000; // Rotate token every 6 hours
const ROTATION_GRACE_WINDOW_MS = 20 * 1000; // 20s grace for concurrent hydration calls
const ACTIVITY_TOUCH_THRESHOLD_MS = 60 * 1000;

export interface CreatedSessionResult {
  sessionId: string;
  sessionToken: string;
  csrfToken: string;
  expiresAt: Date;
}

export type SessionValidationResult =
  | {
      status: 'valid';
      sessionId: string;
      user: AuthenticatedUser;
      csrfToken: string;
      expiresAt: Date;
      rotatedSessionToken?: string;
    }
  | {
      status: 'invalid' | 'expired' | 'revoked';
    };

interface MemorySessionRecord {
  id: string;
  user: AuthenticatedUser;
  tokenHash: string;
  previousTokenHash: string | null;
  previousTokenGraceUntil: Date | null;
  csrfSeed: string;
  authProvider: string;
  expiresAt: Date;
  lastRotatedAt: Date;
  lastActivityAt: Date;
  revokedAt: Date | null;
}

/**
 * Server-managed session store backed by PostgreSQL (`auth_sessions`).
 * Handles opaque HTTP-only cookie tokens, session fixation prevention,
 * sliding + periodic token rotation, idle/absolute expiration, logout revocation,
 * and deterministic session-bound CSRF token verification.
 */
@Injectable()
export class SessionService {
  private ephemeralSecret: string | null = null;
  private readonly memorySessions = new Map<string, MemorySessionRecord>();

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly configService?: ConfigService<EnvConfig, true>,
  ) {}

  getSessionTtlMs(): number {
    const days =
      this.configService?.get('SESSION_TTL_DAYS', { infer: true }) ?? DEFAULT_SESSION_TTL_DAYS;
    return days * 24 * 60 * 60 * 1000;
  }

  getIdleTimeoutMs(): number {
    const hours =
      this.configService?.get('SESSION_IDLE_HOURS', { infer: true }) ??
      DEFAULT_SESSION_IDLE_HOURS;
    return hours * 60 * 60 * 1000;
  }

  private getSigningSecret(): string {
    const configured =
      this.configService?.get('SESSION_SECRET', { infer: true })?.trim() ||
      this.configService?.get('AUTH_COOKIE_SECRET', { infer: true })?.trim() ||
      this.configService?.get('SUPABASE_JWT_SECRET', { infer: true })?.trim() ||
      this.configService?.get('GOOGLE_CLIENT_SECRET', { infer: true })?.trim();

    if (configured) {
      return configured;
    }

    if (!this.ephemeralSecret) {
      this.ephemeralSecret = crypto.randomBytes(32).toString('hex');
    }
    return this.ephemeralSecret;
  }

  deriveCsrfToken(sessionId: string, csrfSeed: string): string {
    return crypto
      .createHmac('sha256', this.getSigningSecret())
      .update(`${sessionId}:${csrfSeed}`, 'utf8')
      .digest('base64url');
  }

  verifyCsrfToken(sessionId: string, csrfSeed: string, providedToken: string | undefined): boolean {
    if (!providedToken || !providedToken.trim()) {
      return false;
    }
    const expected = this.deriveCsrfToken(sessionId, csrfSeed);
    return constantTimeStringEquals(expected, providedToken.trim());
  }

  private usesDatabaseStore(): boolean {
    return (
      this.prisma.isDatabaseConfigured() &&
      typeof (this.prisma as unknown as { authSession?: unknown }).authSession === 'object' &&
      this.prisma.authSession !== null
    );
  }

  async createSession(params: {
    user: AuthenticatedUser;
    authProvider: string;
    userAgent?: string | null;
    ipAddress?: string | null;
    previousRawSessionToken?: string | null;
  }): Promise<CreatedSessionResult> {
    // Prevent session fixation: invalidate any prior session cookie carried by the browser
    if (params.previousRawSessionToken) {
      await this.revokeSessionByToken(params.previousRawSessionToken).catch(() => undefined);
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.getSessionTtlMs());
    const sessionToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashOpaqueToken(sessionToken);
    const csrfSeed = crypto.randomBytes(32).toString('hex');

    if (!this.usesDatabaseStore()) {
      const id = crypto.randomUUID();
      this.memorySessions.set(id, {
        id,
        user: params.user,
        tokenHash,
        previousTokenHash: null,
        previousTokenGraceUntil: null,
        csrfSeed,
        authProvider: params.authProvider,
        expiresAt,
        lastRotatedAt: now,
        lastActivityAt: now,
        revokedAt: null,
      });
      return {
        sessionId: id,
        sessionToken,
        csrfToken: this.deriveCsrfToken(id, csrfSeed),
        expiresAt,
      };
    }

    const created = await this.prisma.authSession.create({
      data: {
        userId: params.user.id,
        tokenHash,
        csrfTokenHash: csrfSeed,
        authProvider: params.authProvider,
        userAgent: params.userAgent?.slice(0, 512) ?? null,
        ipAddress: params.ipAddress?.slice(0, 128) ?? null,
        expiresAt,
        lastRotatedAt: now,
        lastActivityAt: now,
      },
      select: { id: true, expiresAt: true },
    });

    // Best-effort cleanup of expired sessions for this user
    void this.prisma.authSession
      .deleteMany({
        where: {
          userId: params.user.id,
          expiresAt: { lt: now },
        },
      })
      .catch(() => undefined);

    return {
      sessionId: created.id,
      sessionToken,
      csrfToken: this.deriveCsrfToken(created.id, csrfSeed),
      expiresAt: created.expiresAt,
    };
  }

  async validateSession(rawSessionToken: string | undefined): Promise<SessionValidationResult> {
    const trimmed = rawSessionToken?.trim();
    if (!trimmed) {
      return { status: 'invalid' };
    }

    const tokenHash = hashOpaqueToken(trimmed);
    const now = new Date();

    if (!this.usesDatabaseStore()) {
      return this.validateMemorySession(tokenHash, now);
    }

    const row = await this.prisma.authSession.findFirst({
      where: {
        OR: [
          { tokenHash },
          {
            previousTokenHash: tokenHash,
            previousTokenGraceUntil: { gt: now },
          },
        ],
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            displayName: true,
            avatarUrl: true,
            role: true,
            emailVerified: true,
            authProvider: true,
            lastLoginAt: true,
          },
        },
      },
    });

    if (!row || !row.user) {
      return { status: 'invalid' };
    }

    if (row.revokedAt) {
      return { status: 'revoked' };
    }

    const idleExpired =
      now.getTime() - row.lastActivityAt.getTime() > this.getIdleTimeoutMs();
    if (row.expiresAt <= now || idleExpired) {
      await this.prisma.authSession
        .update({
          where: { id: row.id },
          data: { revokedAt: now },
        })
        .catch(() => undefined);
      return { status: 'expired' };
    }

    const matchedPrimaryToken = row.tokenHash === tokenHash;
    const needsRotation =
      matchedPrimaryToken &&
      now.getTime() - row.lastRotatedAt.getTime() >= SESSION_ROTATION_INTERVAL_MS;

    let rotatedSessionToken: string | undefined;
    let nextExpiresAt = row.expiresAt;

    if (needsRotation) {
      rotatedSessionToken = crypto.randomBytes(32).toString('base64url');
      nextExpiresAt = new Date(now.getTime() + this.getSessionTtlMs());
      await this.prisma.authSession.update({
        where: { id: row.id },
        data: {
          previousTokenHash: row.tokenHash,
          previousTokenGraceUntil: new Date(now.getTime() + ROTATION_GRACE_WINDOW_MS),
          tokenHash: hashOpaqueToken(rotatedSessionToken),
          lastRotatedAt: now,
          lastActivityAt: now,
          expiresAt: nextExpiresAt,
        },
      });
    } else if (now.getTime() - row.lastActivityAt.getTime() >= ACTIVITY_TOUCH_THRESHOLD_MS) {
      void this.prisma.authSession
        .update({
          where: { id: row.id },
          data: { lastActivityAt: now },
        })
        .catch(() => undefined);
    }

    const user: AuthenticatedUser = {
      id: row.user.id,
      email: row.user.email,
      displayName: row.user.displayName,
      avatarUrl: row.user.avatarUrl,
      role: row.user.role,
      emailVerified: row.user.emailVerified,
      authProvider: row.user.authProvider,
      lastLoginAt: row.user.lastLoginAt ? row.user.lastLoginAt.toISOString() : null,
    };

    return {
      status: 'valid',
      sessionId: row.id,
      user,
      csrfToken: this.deriveCsrfToken(row.id, row.csrfTokenHash),
      expiresAt: nextExpiresAt,
      ...(rotatedSessionToken ? { rotatedSessionToken } : {}),
    };
  }

  private validateMemorySession(tokenHash: string, now: Date): SessionValidationResult {
    let found: MemorySessionRecord | undefined;
    for (const entry of this.memorySessions.values()) {
      if (
        entry.tokenHash === tokenHash ||
        (entry.previousTokenHash === tokenHash &&
          entry.previousTokenGraceUntil &&
          entry.previousTokenGraceUntil > now)
      ) {
        found = entry;
        break;
      }
    }

    if (!found) return { status: 'invalid' };
    if (found.revokedAt) return { status: 'revoked' };
    if (
      found.expiresAt <= now ||
      now.getTime() - found.lastActivityAt.getTime() > this.getIdleTimeoutMs()
    ) {
      found.revokedAt = now;
      return { status: 'expired' };
    }

    let rotatedSessionToken: string | undefined;
    if (
      found.tokenHash === tokenHash &&
      now.getTime() - found.lastRotatedAt.getTime() >= SESSION_ROTATION_INTERVAL_MS
    ) {
      rotatedSessionToken = crypto.randomBytes(32).toString('base64url');
      found.previousTokenHash = found.tokenHash;
      found.previousTokenGraceUntil = new Date(now.getTime() + ROTATION_GRACE_WINDOW_MS);
      found.tokenHash = hashOpaqueToken(rotatedSessionToken);
      found.lastRotatedAt = now;
      found.expiresAt = new Date(now.getTime() + this.getSessionTtlMs());
    }
    found.lastActivityAt = now;

    return {
      status: 'valid',
      sessionId: found.id,
      user: found.user,
      csrfToken: this.deriveCsrfToken(found.id, found.csrfSeed),
      expiresAt: found.expiresAt,
      ...(rotatedSessionToken ? { rotatedSessionToken } : {}),
    };
  }

  async rotateSession(rawSessionToken: string): Promise<CreatedSessionResult | null> {
    const validated = await this.validateSession(rawSessionToken);
    if (validated.status !== 'valid') {
      return null;
    }

    return this.createSession({
      user: validated.user,
      authProvider: validated.user.authProvider ?? 'google',
      previousRawSessionToken: rawSessionToken,
    });
  }

  async validateCsrfForRawToken(
    rawSessionToken: string | undefined,
    providedCsrfToken: string | undefined,
  ): Promise<boolean> {
    const trimmed = rawSessionToken?.trim();
    if (!trimmed) return false;

    const tokenHash = hashOpaqueToken(trimmed);
    const now = new Date();

    if (!this.usesDatabaseStore()) {
      for (const entry of this.memorySessions.values()) {
        if (entry.tokenHash === tokenHash && !entry.revokedAt && entry.expiresAt > now) {
          return this.verifyCsrfToken(entry.id, entry.csrfSeed, providedCsrfToken);
        }
      }
      return false;
    }

    const row = await this.prisma.authSession.findFirst({
      where: {
        OR: [
          { tokenHash },
          {
            previousTokenHash: tokenHash,
            previousTokenGraceUntil: { gt: now },
          },
        ],
        revokedAt: null,
        expiresAt: { gt: now },
      },
      select: { id: true, csrfTokenHash: true },
    });

    if (!row) return false;
    return this.verifyCsrfToken(row.id, row.csrfTokenHash, providedCsrfToken);
  }

  async revokeSessionByToken(rawSessionToken: string | undefined): Promise<void> {
    const trimmed = rawSessionToken?.trim();
    if (!trimmed) return;
    const tokenHash = hashOpaqueToken(trimmed);
    const now = new Date();

    if (!this.usesDatabaseStore()) {
      for (const entry of this.memorySessions.values()) {
        if (entry.tokenHash === tokenHash || entry.previousTokenHash === tokenHash) {
          entry.revokedAt = now;
        }
      }
      return;
    }

    await this.prisma.authSession.updateMany({
      where: {
        OR: [{ tokenHash }, { previousTokenHash: tokenHash }],
        revokedAt: null,
      },
      data: { revokedAt: now },
    });
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    const now = new Date();
    if (!this.usesDatabaseStore()) {
      for (const entry of this.memorySessions.values()) {
        if (entry.user.id === userId && !entry.revokedAt) {
          entry.revokedAt = now;
        }
      }
      return;
    }

    await this.prisma.authSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    });
  }
}
