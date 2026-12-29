import crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { CacheService } from '../cache/cache.module.js';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { getAllowedCorsOrigins, isAllowedOrigin } from '../config/cors.js';
import type { EnvConfig } from '../config/env.schema.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  AuthSessionResponse,
  GoogleVerifiedProfile,
  LinkContextResponse,
  LoginInput,
  SignupInput,
  UpdateProfileInput,
} from './auth.dto.js';
import { AuthRateLimiterService } from './auth-rate-limiter.service.js';
import { GoogleAuthStrategy } from './auth.strategy.js';
import {
  hashOpaqueToken,
  sanitizeRedirectPath,
  signCookiePayload,
  type SignedLinkChallengeCookie,
  verifyCookiePayload,
} from './cookie.util.js';
import { SessionService } from './session.service.js';
import type { SupabaseVerifiedClaims } from './supabase-jwt.service.js';

export * from './auth.dto.js';

const LINK_CHALLENGE_TTL_MS = 10 * 60 * 1000;

interface StoredLinkChallenge {
  userId: string;
  email: string;
  authProvider?: string;
  googleId: string;
  fullName: string;
  pictureUrl: string | null;
  nextPath: string;
  frontendOrigin?: string;
  expiresAt: number;
}

export type GoogleCallbackOutcome =
  | {
      kind: 'authenticated';
      authSession: AuthSessionResponse;
      sessionToken: string;
      csrfToken: string;
      nextPath: string;
      frontendOrigin: string;
      isNewUser: boolean;
    }
  | {
      kind: 'link_required';
      signedLinkCookie: string;
      nextPath: string;
      frontendOrigin: string;
    };

function maskEmailAddress(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.length <= 2 ? local[0] ?? '*' : local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}

function mergeAuthProviders(existing: string | undefined, nextProvider: string): string {
  const parts = (existing ?? '')
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  if (!parts.includes(nextProvider.toLowerCase())) {
    parts.push(nextProvider.toLowerCase());
  }
  return parts.join(',') || nextProvider.toLowerCase();
}

/**
 * Existing authorized administrator identities for Reamora.
 * Verified server-side against JWT `email` claims and optional `ADMIN_EMAILS`.
 */
export const AUTHORISED_ADMIN_EMAILS: readonly string[] = [
  'wadhwahemant77@gmail.com',
  'tathagataryan2006@gmail.com',
] as const;
export const DEFAULT_DEMO_ACCOUNT_EMAIL = 'demo@reamora.app';

export function isDemoAccountEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const configured =
    process.env.DEMO_ACCOUNT_EMAIL?.trim().toLowerCase() || DEFAULT_DEMO_ACCOUNT_EMAIL;
  return email.trim().toLowerCase() === configured;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private adminClient: SupabaseClient | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly rateLimiter: AuthRateLimiterService,
    private readonly sessionService: SessionService,
    private readonly googleStrategy: GoogleAuthStrategy,
    @Optional() private readonly cache?: CacheService,
  ) {}

  private isSupabaseConfigured(): boolean {
    const url = this.configService.get('SUPABASE_URL', { infer: true })?.trim();
    const anonKey = this.configService.get('SUPABASE_ANON_KEY', { infer: true })?.trim();
    const serviceRoleKey = this.configService
      .get('SUPABASE_SERVICE_ROLE_KEY', { infer: true })
      ?.trim();
    return Boolean(url && anonKey && serviceRoleKey);
  }

  private getSupabaseConfig(): {
    url: string;
    anonKey: string;
    serviceRoleKey: string;
  } {
    const url = this.configService.get('SUPABASE_URL', { infer: true })?.trim();
    const anonKey = this.configService.get('SUPABASE_ANON_KEY', { infer: true })?.trim();
    const serviceRoleKey = this.configService
      .get('SUPABASE_SERVICE_ROLE_KEY', { infer: true })
      ?.trim();

    if (!url || !anonKey || !serviceRoleKey) {
      throw new ServiceUnavailableException({
        code: 'SUPABASE_AUTH_NOT_CONFIGURED',
        message: 'Supabase URL, anon key, or service role key is missing on the API server.',
      });
    }

    return { url, anonKey, serviceRoleKey };
  }

  private getAdminClient(): SupabaseClient {
    const { url, serviceRoleKey } = this.getSupabaseConfig();
    if (!this.adminClient) {
      this.adminClient = createClient(url, serviceRoleKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });
    }
    return this.adminClient;
  }

  private createEphemeralAuthClient(): SupabaseClient {
    const { url, anonKey } = this.getSupabaseConfig();
    return createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  private async signInWithSupabasePassword(email: string, password: string) {
    const authClient = this.createEphemeralAuthClient();
    const primary = await authClient.auth.signInWithPassword({ email, password });

    if (
      primary.error &&
      this.isSupabaseConfigured() &&
      (primary.error.status === 401 ||
        primary.error.message.toLowerCase().includes('invalid api key'))
    ) {
      this.logger.warn(
        'SUPABASE_ANON_KEY was rejected by Supabase Auth; retrying password check with SUPABASE_SERVICE_ROLE_KEY.',
      );
      const { url, serviceRoleKey } = this.getSupabaseConfig();
      const fallbackClient = createClient(url, serviceRoleKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });
      return fallbackClient.auth.signInWithPassword({ email, password });
    }

    return primary;
  }

  isGoogleConfigured(): boolean {
    return this.googleStrategy.isConfigured();
  }

  getGoogleCallbackUrl(): string {
    return this.googleStrategy.getCallbackUrl();
  }

  getWebUrl(): string {
    const raw =
      this.configService.get('FRONTEND_URL', { infer: true }) ??
      this.configService.get('WEB_URL', { infer: true }) ??
      'http://localhost:3000';
    return raw.split(',')[0].trim().replace(/\/+$/, '');
  }

  resolveAllowedFrontendOrigin(candidateOrigin?: string): string {
    const allowedOrigins = getAllowedCorsOrigins(
      this.configService.get('FRONTEND_URL', { infer: true }),
      this.configService.get('WEB_URL', { infer: true }),
    );
    if (candidateOrigin) {
      const normalized = candidateOrigin.trim().replace(/\/+$/, '');
      if (isAllowedOrigin(normalized, allowedOrigins)) {
        return normalized;
      }
    }
    return this.getWebUrl();
  }

  getCookieDomain(): string | undefined {
    return this.configService.get('COOKIE_DOMAIN', { infer: true })?.trim() || undefined;
  }

  isProductionEnv(): boolean {
    return this.configService.get('NODE_ENV', { infer: true }) === 'production';
  }

  isCrossSiteWebOrigin(targetWebUrl?: string): boolean {
    if (this.getCookieDomain()) {
      return false;
    }
    try {
      const webHost = new URL(targetWebUrl ?? this.getWebUrl()).hostname.toLowerCase();
      const cbHost = new URL(this.getGoogleCallbackUrl()).hostname.toLowerCase();
      if (webHost === 'localhost' && cbHost === 'localhost') return false;
      return webHost !== cbHost;
    } catch {
      return false;
    }
  }

  private usesDatabaseIdentities(): boolean {
    return (
      this.prisma.isDatabaseConfigured() &&
      typeof (this.prisma as unknown as { authIdentity?: unknown }).authIdentity === 'object' &&
      this.prisma.authIdentity !== null
    );
  }

  private usesDatabaseTransactions(): boolean {
    return (
      this.prisma.isDatabaseConfigured() &&
      typeof (this.prisma as unknown as { oAuthTransaction?: unknown }).oAuthTransaction ===
        'object' &&
      this.prisma.oAuthTransaction !== null
    );
  }

  private toAuthenticatedUser(row: {
    id: string;
    email: string;
    displayName: string;
    avatarUrl: string | null;
    role?: 'USER' | 'ADMIN';
    emailVerified?: boolean;
    authProvider?: string;
    lastLoginAt?: Date | null;
  }): AuthenticatedUser {
    return {
      id: row.id,
      email: row.email,
      displayName: row.displayName,
      avatarUrl: row.avatarUrl,
      ...(row.role !== undefined ? { role: row.role } : {}),
      ...(isDemoAccountEmail(row.email) ? { isDemo: true } : {}),
      ...(row.emailVerified !== undefined ? { emailVerified: row.emailVerified } : {}),
      ...(row.authProvider !== undefined ? { authProvider: row.authProvider } : {}),
      ...(row.lastLoginAt !== undefined
        ? { lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null }
        : {}),
    };
  }

  async initiateGoogleOAuth(params: {
    next?: string;
    frontendOrigin?: string;
    mode?: 'login' | 'signup' | 'link';
    rawSessionToken?: string;
  }): Promise<{
    authorizationUrl: string;
    signedStateCookie: string;
    frontendOrigin: string;
  }> {
    let linkingUserId: string | undefined;
    if (params.mode === 'link') {
      const session = await this.sessionService.validateSession(params.rawSessionToken);
      if (session.status !== 'valid') {
        throw new UnauthorizedException({
          code: 'UNAUTHENTICATED',
          message: 'Sign in before linking your Google account.',
        });
      }
      linkingUserId = session.user.id;
    }

    const frontendOrigin = this.resolveAllowedFrontendOrigin(params.frontendOrigin);
    const initiated = await this.googleStrategy.initiateAuthorization({
      next: params.next,
      frontendOrigin,
      mode: params.mode ?? 'login',
      linkingUserId,
    });

    return {
      ...initiated,
      frontendOrigin,
    };
  }

  async handleGoogleCallback(params: {
    code?: string;
    state?: string;
    rawStateCookie?: string;
    userAgent?: string | null;
    ipAddress?: string | null;
    previousRawSessionToken?: string | null;
  }): Promise<GoogleCallbackOutcome> {
    const verified = await this.googleStrategy.exchangeAndVerifyCallback({
      code: params.code,
      state: params.state,
      rawStateCookie: params.rawStateCookie,
    });
    const frontendOrigin = this.resolveAllowedFrontendOrigin(verified.frontendOrigin);

    if (verified.mode === 'link' && verified.linkingUserId) {
      return this.completeAuthenticatedLink({
        userId: verified.linkingUserId,
        profile: verified.profile,
        nextPath: verified.nextPath,
        frontendOrigin,
        userAgent: params.userAgent,
        ipAddress: params.ipAddress,
        previousRawSessionToken: params.previousRawSessionToken,
      });
    }

    return this.authenticateWithGoogleProfile({
      profile: verified.profile,
      nextPath: verified.nextPath,
      frontendOrigin,
      userAgent: params.userAgent,
      ipAddress: params.ipAddress,
      previousRawSessionToken: params.previousRawSessionToken,
    });
  }

  private async completeAuthenticatedLink(params: {
    userId: string;
    profile: GoogleVerifiedProfile;
    nextPath: string;
    frontendOrigin?: string;
    userAgent?: string | null;
    ipAddress?: string | null;
    previousRawSessionToken?: string | null;
  }): Promise<GoogleCallbackOutcome> {
    this.prisma.ensureConfigured();

    const currentUser = await this.prisma.user.findUnique({
      where: { id: params.userId },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        googleId: true,
        authProvider: true,
        role: true,
      },
    });

    if (!currentUser) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Authenticated account was not found.',
      });
    }

    const existingGoogleOwner = await this.prisma.user.findFirst({
      where: { googleId: params.profile.googleId },
      select: { id: true },
    });

    if (existingGoogleOwner && existingGoogleOwner.id !== currentUser.id) {
      throw new ConflictException({
        code: 'GOOGLE_ACCOUNT_ALREADY_LINKED',
        message: 'This Google account is already linked to another Reamora account.',
      });
    }

    const now = new Date();
    const isAdminEmail = this.isAllowlistedAdminEmail(currentUser.email);
    const updatedUserRow = await this.prisma.user.update({
      where: { id: currentUser.id },
      data: {
        googleId: params.profile.googleId,
        authProvider: mergeAuthProviders(currentUser.authProvider, 'google'),
        emailVerified: true,
        lastLoginAt: now,
        ...(isAdminEmail && currentUser.role !== 'ADMIN' ? { role: 'ADMIN' } : {}),
        ...(currentUser.avatarUrl ? {} : { avatarUrl: params.profile.pictureUrl }),
      },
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
    });

    await this.upsertGoogleIdentity(updatedUserRow.id, params.profile, now);

    const appUser = this.toAuthenticatedUser(updatedUserRow);
    const createdSession = await this.sessionService.createSession({
      user: appUser,
      authProvider: 'google',
      userAgent: params.userAgent,
      ipAddress: params.ipAddress,
      previousRawSessionToken: params.previousRawSessionToken,
    });

    return {
      kind: 'authenticated',
      isNewUser: false,
      nextPath: params.nextPath,
      frontendOrigin: this.resolveAllowedFrontendOrigin(params.frontendOrigin),
      sessionToken: createdSession.sessionToken,
      csrfToken: createdSession.csrfToken,
      authSession: {
        user: appUser,
        isNewUser: false,
        session: { expiresAt: createdSession.expiresAt.toISOString() },
      },
    };
  }

  private async provisionSupabaseGoogleUser(
    normalizedEmail: string,
    profile: GoogleVerifiedProfile,
  ): Promise<string> {
    const admin = this.getAdminClient();
    const metadata = {
      full_name: profile.fullName,
      display_name: profile.fullName,
      avatar_url: profile.pictureUrl,
      google_id: profile.googleId,
      provider: 'google',
    };

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: normalizedEmail,
      email_confirm: true,
      user_metadata: metadata,
    });

    if (created?.user?.id) {
      return created.user.id;
    }

    if (createError && !createError.message.toLowerCase().includes('already')) {
      throw new BadRequestException({
        code: 'GOOGLE_USER_PROVISION_FAILED',
        message: createError.message || 'Could not provision Google user account.',
      });
    }

    // Handle orphaned auth.users records cleanly without UUID divergence or unconfirmed pre-hijacking
    if (typeof admin.auth.admin.listUsers === 'function') {
      for (let page = 1; page <= 5; page += 1) {
        const listed = await admin.auth.admin.listUsers({ page, perPage: 1000 });
        const matched = listed?.data?.users?.find(
          (u) => u.email?.toLowerCase() === normalizedEmail,
        );
        if (matched) {
          if (matched.email_confirmed_at) {
            await admin.auth.admin
              .updateUserById(matched.id, {
                user_metadata: { ...matched.user_metadata, ...metadata },
              })
              .catch(() => undefined);
            return matched.id;
          }

          // Delete unconfirmed orphan before re-provisioning so an unverified actor's password cannot remain
          await admin.auth.admin.deleteUser(matched.id).catch(() => undefined);
          const { data: recreated } = await admin.auth.admin.createUser({
            email: normalizedEmail,
            email_confirm: true,
            user_metadata: metadata,
          });
          if (recreated?.user?.id) {
            return recreated.user.id;
          }
          break;
        }
        if (!listed?.data?.users?.length || listed.data.users.length < 1000) {
          break;
        }
      }
    }

    return crypto.randomUUID();
  }

  async authenticateWithGoogleProfile(params: {
    profile: GoogleVerifiedProfile;
    nextPath?: string;
    frontendOrigin?: string;
    userAgent?: string | null;
    ipAddress?: string | null;
    previousRawSessionToken?: string | null;
  }): Promise<GoogleCallbackOutcome> {
    const profile = params.profile;
    const nextPath = sanitizeRedirectPath(params.nextPath, '/home');
    const frontendOrigin = this.resolveAllowedFrontendOrigin(params.frontendOrigin);
    const normalizedEmail = profile.email.trim().toLowerCase();
    const now = new Date();

    if (!profile.emailVerified) {
      throw new UnauthorizedException({
        code: 'GOOGLE_EMAIL_UNVERIFIED',
        message: 'Google account must provide a verified email address.',
      });
    }

    // 1. Lookup strictly by Google provider ID first (immune to email change / pre-hijacking)
    let matchedByGoogle = this.prisma.isDatabaseConfigured()
      ? await this.prisma.user.findFirst({
          where: { googleId: profile.googleId },
          select: {
            id: true,
            email: true,
            displayName: true,
            avatarUrl: true,
            googleId: true,
            authProvider: true,
            role: true,
          },
        })
      : null;

    if (!matchedByGoogle && this.usesDatabaseIdentities()) {
      const identity = await this.prisma.authIdentity.findUnique({
        where: {
          provider_providerUserId: {
            provider: 'google',
            providerUserId: profile.googleId,
          },
        },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              displayName: true,
              avatarUrl: true,
              googleId: true,
              authProvider: true,
              role: true,
            },
          },
        },
      });
      if (identity?.user) {
        matchedByGoogle = identity.user;
      }
    }

    if (matchedByGoogle) {
      const isAdminEmail = this.isAllowlistedAdminEmail(matchedByGoogle.email);
      const updated = await this.prisma.user.update({
        where: { id: matchedByGoogle.id },
        data: {
          googleId: profile.googleId,
          emailVerified: true,
          lastLoginAt: now,
          authProvider: mergeAuthProviders(matchedByGoogle.authProvider, 'google'),
          ...(isAdminEmail && matchedByGoogle.role !== 'ADMIN' ? { role: 'ADMIN' } : {}),
          ...(profile.pictureUrl ? { avatarUrl: profile.pictureUrl } : {}),
          ...(matchedByGoogle.displayName ? {} : { displayName: profile.fullName }),
        },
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
      });

      await this.upsertGoogleIdentity(updated.id, profile, now);
      const appUser = this.toAuthenticatedUser(updated);
      const session = await this.sessionService.createSession({
        user: appUser,
        authProvider: 'google',
        userAgent: params.userAgent,
        ipAddress: params.ipAddress,
        previousRawSessionToken: params.previousRawSessionToken,
      });

      return {
        kind: 'authenticated',
        isNewUser: false,
        nextPath,
        frontendOrigin,
        sessionToken: session.sessionToken,
        csrfToken: session.csrfToken,
        authSession: {
          user: appUser,
          isNewUser: false,
          session: { expiresAt: session.expiresAt.toISOString() },
        },
      };
    }

    // 2. Check if an account with the same email already exists WITHOUT this googleId
    const existingEmailUser = this.prisma.isDatabaseConfigured()
      ? await this.prisma.user.findFirst({
          where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
          select: {
            id: true,
            email: true,
            displayName: true,
            avatarUrl: true,
            googleId: true,
            authProvider: true,
          },
        })
      : null;

    if (existingEmailUser) {
      if (existingEmailUser.googleId && existingEmailUser.googleId !== profile.googleId) {
        throw new ConflictException({
          code: 'OAUTH_ACCOUNT_CONFLICT',
          message: 'An account with this email is already linked to a different Google profile.',
        });
      }

      // Safe account linking: NEVER automatically link solely because email matches!
      // Issue a single-use HTTP-only link challenge requiring the user to prove ownership
      // of the existing password-based account before linking Google.
      const signedLinkCookie = await this.createLinkChallenge({
        userId: existingEmailUser.id,
        email: existingEmailUser.email,
        authProvider: existingEmailUser.authProvider,
        googleId: profile.googleId,
        fullName: profile.fullName,
        pictureUrl: profile.pictureUrl,
        nextPath,
        frontendOrigin,
      });

      return {
        kind: 'link_required',
        signedLinkCookie,
        nextPath,
        frontendOrigin,
      };
    }

    // 3. Brand-new Google user: provision cleanly (align UUID with Supabase Auth if configured)
    const newUserId = this.isSupabaseConfigured()
      ? await this.provisionSupabaseGoogleUser(normalizedEmail, profile)
      : crypto.randomUUID();

    const appUser = await this.createGoogleDatabaseUser({
      id: newUserId,
      email: normalizedEmail,
      displayName: profile.fullName,
      avatarUrl: profile.pictureUrl,
      googleId: profile.googleId,
      now,
    });

    await this.upsertGoogleIdentity(appUser.id, profile, now);

    const session = await this.sessionService.createSession({
      user: appUser,
      authProvider: 'google',
      userAgent: params.userAgent,
      ipAddress: params.ipAddress,
      previousRawSessionToken: params.previousRawSessionToken,
    });

    return {
      kind: 'authenticated',
      isNewUser: true,
      nextPath,
      frontendOrigin,
      sessionToken: session.sessionToken,
      csrfToken: session.csrfToken,
      authSession: {
        user: appUser,
        isNewUser: true,
        session: { expiresAt: session.expiresAt.toISOString() },
      },
    };
  }

  private async createGoogleDatabaseUser(params: {
    id: string;
    email: string;
    displayName: string;
    avatarUrl: string | null;
    googleId: string;
    now: Date;
  }): Promise<AuthenticatedUser> {
    const isAdminEmail = this.isAllowlistedAdminEmail(params.email);

    if (!this.prisma.isDatabaseConfigured()) {
      return {
        id: params.id,
        email: params.email,
        displayName: params.displayName,
        avatarUrl: params.avatarUrl,
        role: isAdminEmail ? 'ADMIN' : 'USER',
        emailVerified: true,
        authProvider: 'google',
        lastLoginAt: params.now.toISOString(),
      };
    }

    const created = await this.prisma.user.create({
      data: {
        id: params.id,
        email: params.email,
        displayName: params.displayName,
        avatarUrl: params.avatarUrl,
        googleId: params.googleId,
        authProvider: 'google',
        emailVerified: true,
        lastLoginAt: params.now,
        ...(isAdminEmail ? { role: 'ADMIN' } : {}),
      },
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
    });

    return this.toAuthenticatedUser(created);
  }

  private async upsertGoogleIdentity(
    userId: string,
    profile: GoogleVerifiedProfile,
    now: Date,
  ): Promise<void> {
    if (!this.usesDatabaseIdentities()) {
      return;
    }

    await this.prisma.authIdentity.upsert({
      where: {
        provider_providerUserId: {
          provider: 'google',
          providerUserId: profile.googleId,
        },
      },
      create: {
        userId,
        provider: 'google',
        providerUserId: profile.googleId,
        email: profile.email,
        emailVerified: profile.emailVerified,
        profileData: {
          name: profile.fullName,
          picture: profile.pictureUrl,
        },
        lastSignInAt: now,
      },
      update: {
        email: profile.email,
        emailVerified: profile.emailVerified,
        profileData: {
          name: profile.fullName,
          picture: profile.pictureUrl,
        },
        lastSignInAt: now,
      },
    });
  }

  private async createLinkChallenge(params: {
    userId: string;
    email: string;
    authProvider?: string;
    googleId: string;
    fullName: string;
    pictureUrl: string | null;
    nextPath: string;
    frontendOrigin?: string;
  }): Promise<string> {
    const challengeId = crypto.randomUUID();
    const expiresAt = Date.now() + LINK_CHALLENGE_TTL_MS;

    const challenge: StoredLinkChallenge = {
      userId: params.userId,
      email: params.email,
      authProvider: params.authProvider ?? 'email',
      googleId: params.googleId,
      fullName: params.fullName,
      pictureUrl: params.pictureUrl,
      nextPath: params.nextPath,
      frontendOrigin: params.frontendOrigin,
      expiresAt,
    };

    if (this.usesDatabaseTransactions()) {
      await this.prisma.oAuthTransaction.create({
        data: {
          id: challengeId,
          provider: 'google',
          flowType: 'link_challenge',
          stateHash: hashOpaqueToken(`link:${challengeId}`),
          codeVerifier: 'link_challenge',
          nextPath: params.nextPath,
          linkingUserId: params.userId,
          payload: {
            email: params.email,
            authProvider: challenge.authProvider,
            googleId: params.googleId,
            fullName: params.fullName,
            pictureUrl: params.pictureUrl,
            frontendOrigin: params.frontendOrigin ?? null,
          },
          expiresAt: new Date(expiresAt),
        },
      });
    }

    await this.cache?.setJson(
      `oauth:google:link:${challengeId}`,
      challenge,
      Math.floor(LINK_CHALLENGE_TTL_MS / 1000),
    );

    const cookiePayload: SignedLinkChallengeCookie = {
      challengeId,
      exp: expiresAt,
    };
    return signCookiePayload(cookiePayload, this.googleStrategy.getCookieSigningSecret());
  }

  private async readLinkChallenge(
    rawLinkCookie: string | undefined,
  ): Promise<{ challengeId: string; challenge: StoredLinkChallenge } | null> {
    const parsedCookie = verifyCookiePayload<SignedLinkChallengeCookie>(
      rawLinkCookie,
      this.googleStrategy.getCookieSigningSecret(),
    );
    if (!parsedCookie || typeof parsedCookie.challengeId !== 'string') {
      return null;
    }

    if (this.usesDatabaseTransactions()) {
      const tx = await this.prisma.oAuthTransaction.findFirst({
        where: {
          id: parsedCookie.challengeId,
          flowType: 'link_challenge',
          consumedAt: null,
          expiresAt: { gt: new Date() },
        },
      });
      if (!tx || !tx.linkingUserId || !tx.payload || typeof tx.payload !== 'object') {
        return null;
      }
      const p = tx.payload as Record<string, unknown>;
      if (typeof p.email !== 'string' || typeof p.googleId !== 'string') {
        return null;
      }
      return {
        challengeId: tx.id,
        challenge: {
          userId: tx.linkingUserId,
          email: p.email,
          authProvider: typeof p.authProvider === 'string' ? p.authProvider : 'email',
          googleId: p.googleId,
          fullName: typeof p.fullName === 'string' ? p.fullName : 'Reader',
          pictureUrl: typeof p.pictureUrl === 'string' ? p.pictureUrl : null,
          nextPath: tx.nextPath,
          frontendOrigin:
            typeof p.frontendOrigin === 'string' ? p.frontendOrigin : undefined,
          expiresAt: tx.expiresAt.getTime(),
        },
      };
    }

    const cached = await this.cache?.getJson<StoredLinkChallenge>(
      `oauth:google:link:${parsedCookie.challengeId}`,
    );
    if (!cached || Date.now() > cached.expiresAt) {
      return null;
    }
    return { challengeId: parsedCookie.challengeId, challenge: cached };
  }

  async getLinkContext(rawLinkCookie: string | undefined): Promise<LinkContextResponse> {
    const resolved = await this.readLinkChallenge(rawLinkCookie);
    if (!resolved) {
      return {
        required: false,
        provider: 'google',
        emailHint: null,
        expiresAt: null,
      };
    }

    return {
      required: true,
      provider: 'google',
      emailHint: maskEmailAddress(resolved.challenge.email),
      expiresAt: new Date(resolved.challenge.expiresAt).toISOString(),
    };
  }

  async verifyPasswordAndLinkGoogle(params: {
    rawLinkCookie: string | undefined;
    password: string;
    userAgent?: string | null;
    ipAddress?: string | null;
    previousRawSessionToken?: string | null;
  }): Promise<{
    authSession: AuthSessionResponse;
    sessionToken: string;
    csrfToken: string;
    nextPath: string;
  }> {
    const resolved = await this.readLinkChallenge(params.rawLinkCookie);
    if (!resolved) {
      throw new UnauthorizedException({
        code: 'OAUTH_LINK_EXPIRED',
        message: 'Google account linking challenge expired or was already used. Please sign in with Google again.',
      });
    }

    const { challengeId, challenge } = resolved;
    this.rateLimiter.checkAndRecord('link', challenge.email);

    // Verify ownership of the existing password account
    const { data: verifiedCreds, error: credError } = await this.signInWithSupabasePassword(
      challenge.email,
      params.password,
    );

    if (credError || !verifiedCreds.user) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Incorrect password for the existing account. Account ownership could not be verified.',
      });
    }

    const now = new Date();

    if (this.usesDatabaseTransactions()) {
      const claimed = await this.prisma.oAuthTransaction.updateMany({
        where: {
          id: challengeId,
          flowType: 'link_challenge',
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });
      if (claimed.count !== 1) {
        throw new UnauthorizedException({
          code: 'OAUTH_LINK_EXPIRED',
          message: 'Google account linking challenge was already consumed.',
        });
      }
    } else {
      await this.cache?.delete(`oauth:google:link:${challengeId}`);
    }

    if (this.prisma.isDatabaseConfigured()) {
      const conflictingOwner = await this.prisma.user.findFirst({
        where: { googleId: challenge.googleId },
        select: { id: true },
      });
      if (conflictingOwner && conflictingOwner.id !== challenge.userId) {
        throw new ConflictException({
          code: 'GOOGLE_ACCOUNT_ALREADY_LINKED',
          message: 'This Google account is already linked to another user.',
        });
      }
    }

    const updatedAuthProvider = mergeAuthProviders(challenge.authProvider ?? 'email', 'google');
    const isAdminEmail = this.isAllowlistedAdminEmail(challenge.email);
    const updatedUser = this.prisma.isDatabaseConfigured()
      ? await this.prisma.user.update({
          where: { id: challenge.userId },
          data: {
            googleId: challenge.googleId,
            emailVerified: true,
            lastLoginAt: now,
            authProvider: updatedAuthProvider,
            ...(isAdminEmail ? { role: 'ADMIN' } : {}),
            ...(challenge.pictureUrl ? { avatarUrl: challenge.pictureUrl } : {}),
          },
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
        })
      : {
          id: challenge.userId,
          email: challenge.email,
          displayName: challenge.fullName,
          avatarUrl: challenge.pictureUrl,
          role: isAdminEmail ? ('ADMIN' as const) : ('USER' as const),
          emailVerified: true,
          authProvider: updatedAuthProvider,
          lastLoginAt: now,
        };

    await this.upsertGoogleIdentity(
      updatedUser.id,
      {
        googleId: challenge.googleId,
        email: challenge.email,
        emailVerified: true,
        fullName: challenge.fullName,
        pictureUrl: challenge.pictureUrl,
      },
      now,
    );

    if (this.isSupabaseConfigured()) {
      await this.getAdminClient()
        .auth.admin.updateUserById(verifiedCreds.user.id, {
          email_confirm: true,
          user_metadata: {
            ...verifiedCreds.user.user_metadata,
            google_id: challenge.googleId,
            avatar_url: challenge.pictureUrl ?? updatedUser.avatarUrl,
          },
        })
        .catch(() => undefined);
    }

    this.rateLimiter.clearForEmail('link', challenge.email);

    const appUser = this.toAuthenticatedUser(updatedUser);
    const session = await this.sessionService.createSession({
      user: appUser,
      authProvider: 'google',
      userAgent: params.userAgent,
      ipAddress: params.ipAddress,
      previousRawSessionToken: params.previousRawSessionToken,
    });

    return {
      sessionToken: session.sessionToken,
      csrfToken: session.csrfToken,
      nextPath: challenge.nextPath,
      authSession: {
        user: appUser,
        isNewUser: false,
        session: { expiresAt: session.expiresAt.toISOString() },
      },
    };
  }

  createOAuthExchangeCode(sessionToken: string, isNewUser: boolean): string {
    return signCookiePayload(
      {
        sessionToken,
        isNewUser,
        exp: Date.now() + 90_000,
      },
      this.googleStrategy.getCookieSigningSecret(),
    );
  }

  verifyOAuthExchangeCode(
    code: string | undefined,
  ): { sessionToken: string; isNewUser: boolean } | null {
    const parsed = verifyCookiePayload<{
      sessionToken?: string;
      isNewUser?: boolean;
      exp: number;
    }>(code?.trim(), this.googleStrategy.getCookieSigningSecret());

    if (!parsed || typeof parsed.sessionToken !== 'string' || !parsed.sessionToken.trim()) {
      return null;
    }

    return {
      sessionToken: parsed.sessionToken.trim(),
      isNewUser: Boolean(parsed.isNewUser),
    };
  }

  async resolveSessionFromCookie(params: {
    rawSessionToken?: string;
    isNewUser?: boolean;
  }): Promise<{
    authSession: AuthSessionResponse;
    csrfToken: string;
    rotatedSessionToken?: string;
  }> {
    const validation = await this.sessionService.validateSession(params.rawSessionToken);
    if (validation.status !== 'valid') {
      throw new UnauthorizedException({
        code:
          validation.status === 'expired'
            ? 'SESSION_EXPIRED'
            : validation.status === 'revoked'
              ? 'SESSION_REVOKED'
              : 'NO_ACTIVE_SESSION',
        message:
          validation.status === 'expired'
            ? 'Authentication session has expired.'
            : 'No active authentication session cookie found.',
      });
    }

    return {
      authSession: {
        user: validation.user,
        isNewUser: Boolean(params.isNewUser),
        session: {
          expiresAt: validation.expiresAt.toISOString(),
        },
      },
      csrfToken: validation.csrfToken,
      rotatedSessionToken: validation.rotatedSessionToken,
    };
  }

  async refreshSessionFromCookie(rawSessionToken?: string): Promise<{
    authSession: AuthSessionResponse;
    sessionToken: string;
    csrfToken: string;
  }> {
    if (!rawSessionToken) {
      throw new UnauthorizedException({
        code: 'NO_ACTIVE_SESSION',
        message: 'No active authentication session found to refresh.',
      });
    }

    const rotated = await this.sessionService.rotateSession(rawSessionToken);
    if (!rotated) {
      throw new UnauthorizedException({
        code: 'SESSION_EXPIRED',
        message: 'Authentication session is expired or invalid.',
      });
    }

    const validation = await this.sessionService.validateSession(rotated.sessionToken);
    if (validation.status !== 'valid') {
      throw new UnauthorizedException({
        code: 'SESSION_EXPIRED',
        message: 'Unable to validate refreshed session.',
      });
    }

    return {
      sessionToken: rotated.sessionToken,
      csrfToken: rotated.csrfToken,
      authSession: {
        user: validation.user,
        session: { expiresAt: rotated.expiresAt.toISOString() },
      },
    };
  }

  /**
   * Creates a confirmed Supabase Auth user via backend Admin API without consuming
   * Supabase's strict built-in SMTP quota, then issues a server-managed HTTP-only session.
   */
  async signup(
    input: SignupInput,
    meta?: { userAgent?: string | null; ipAddress?: string | null; previousRawSessionToken?: string | null },
  ): Promise<{ authSession: AuthSessionResponse; sessionToken: string; csrfToken: string }> {
    const normalizedEmail = input.email.trim().toLowerCase();
    this.rateLimiter.checkAndRecord('signup', normalizedEmail);

    if (this.prisma.isDatabaseConfigured()) {
      const existing = await this.prisma.user.findFirst({
        where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException({
          code: 'EMAIL_ALREADY_EXISTS',
          message: 'An account with this email already exists. Please sign in.',
        });
      }
    }

    const admin = this.getAdminClient();
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: normalizedEmail,
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: input.displayName.trim(),
        display_name: input.displayName.trim(),
      },
    });

    if (createError) {
      const msg = createError.message.toLowerCase();
      if (msg.includes('already') || msg.includes('exists') || msg.includes('registered')) {
        throw new ConflictException({
          code: 'EMAIL_ALREADY_EXISTS',
          message: 'An account with this email already exists. Please sign in.',
        });
      }
      throw new BadRequestException({
        code: 'SIGNUP_FAILED',
        message: createError.message || 'Could not create user account.',
      });
    }

    if (!created.user) {
      throw new BadRequestException({
        code: 'SIGNUP_FAILED',
        message: 'Supabase did not return the created user record.',
      });
    }

    const now = new Date();
    const isAdminEmail = this.isAllowlistedAdminEmail(normalizedEmail);
    const appUser = this.prisma.isDatabaseConfigured()
      ? this.toAuthenticatedUser(
          await this.prisma.user.create({
            data: {
              id: created.user.id,
              email: normalizedEmail,
              displayName: input.displayName.trim(),
              avatarUrl: null,
              authProvider: 'email',
              emailVerified: false,
              lastLoginAt: now,
              ...(isAdminEmail ? { role: 'ADMIN' } : {}),
            },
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
          }),
        )
      : {
          id: created.user.id,
          email: normalizedEmail,
          displayName: input.displayName.trim(),
          avatarUrl: null,
          role: isAdminEmail ? ('ADMIN' as const) : ('USER' as const),
          emailVerified: false,
          authProvider: 'email',
          lastLoginAt: now.toISOString(),
        };

    const session = await this.sessionService.createSession({
      user: appUser,
      authProvider: 'email',
      userAgent: meta?.userAgent,
      ipAddress: meta?.ipAddress,
      previousRawSessionToken: meta?.previousRawSessionToken,
    });

    this.rateLimiter.clearForEmail('signup', normalizedEmail);

    return {
      sessionToken: session.sessionToken,
      csrfToken: session.csrfToken,
      authSession: {
        user: appUser,
        isNewUser: true,
        session: {
          expiresAt: session.expiresAt.toISOString(),
        },
      },
    };
  }

  /**
   * Signs an existing user in via Supabase Auth with per-email sliding-window throttling
   * and issues a server-managed HTTP-only session.
   */
  async login(
    input: LoginInput,
    meta?: { userAgent?: string | null; ipAddress?: string | null; previousRawSessionToken?: string | null },
  ): Promise<{ authSession: AuthSessionResponse; sessionToken: string; csrfToken: string }> {
    const normalizedEmail = input.email.trim().toLowerCase();
    this.rateLimiter.checkAndRecord('login', normalizedEmail);

    const { data, error } = await this.signInWithSupabasePassword(
      normalizedEmail,
      input.password,
    );

    if (error || !data.user) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    const metadata = (data.user.user_metadata ?? {}) as {
      display_name?: string;
      full_name?: string;
      name?: string;
      avatar_url?: string | null;
    };
    const displayName =
      metadata.display_name ||
      metadata.full_name ||
      metadata.name ||
      normalizedEmail.split('@')[0] ||
      'Reader';

    const now = new Date();
    const effectiveEmail = data.user.email ?? normalizedEmail;
    const isAdminEmail = this.isAllowlistedAdminEmail(effectiveEmail);
    const appUser = this.prisma.isDatabaseConfigured()
      ? await this.syncEmailLoginUser({
          supabaseUserId: data.user.id,
          email: effectiveEmail,
          displayName,
          avatarUrl: metadata.avatar_url ?? null,
          emailVerified: Boolean(data.user.email_confirmed_at),
          isAdminEmail,
          now,
        })
      : {
          id: data.user.id,
          email: effectiveEmail,
          displayName,
          avatarUrl: metadata.avatar_url ?? null,
          role: isAdminEmail ? ('ADMIN' as const) : ('USER' as const),
          lastLoginAt: now.toISOString(),
        };

    const session = await this.sessionService.createSession({
      user: appUser,
      authProvider: 'email',
      userAgent: meta?.userAgent,
      ipAddress: meta?.ipAddress,
      previousRawSessionToken: meta?.previousRawSessionToken,
    });

    this.rateLimiter.clearForEmail('login', normalizedEmail);

    return {
      sessionToken: session.sessionToken,
      csrfToken: session.csrfToken,
      authSession: {
        user: appUser,
        isNewUser: false,
        session: {
          expiresAt: session.expiresAt.toISOString(),
        },
      },
    };
  }

  async revokeSession(params: {
    rawSessionToken?: string;
    accessToken?: string;
  }): Promise<void> {
    if (params.rawSessionToken) {
      await this.sessionService.revokeSessionByToken(params.rawSessionToken);
    }

    if (params.accessToken && this.isSupabaseConfigured()) {
      try {
        const adminClient = this.getAdminClient();
        await adminClient.auth.admin.signOut(params.accessToken, 'local');
      } catch {
        // Best-effort revocation; server session & cookies are already cleared
      }
    }
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    await this.sessionService.revokeAllUserSessions(userId);
  }

  isAllowlistedAdminEmail(email: string): boolean {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return false;
    if (AUTHORISED_ADMIN_EMAILS.includes(normalized)) {
      return true;
    }
    const envAdmins = this.configService.get('ADMIN_EMAILS', { infer: true })?.trim();
    if (!envAdmins) return false;
    return envAdmins
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)
      .includes(normalized);
  }

  /**
   * Ensures an application user row exists for a verified Supabase Bearer JWT.
   */
  async ensureUserFromClaims(claims: SupabaseVerifiedClaims): Promise<AuthenticatedUser> {
    const isAdminEmail = this.isAllowlistedAdminEmail(claims.email);

    if (!this.prisma.isDatabaseConfigured()) {
      return {
        id: claims.sub,
        email: claims.email,
        displayName: claims.displayName,
        avatarUrl: claims.avatarUrl,
        role: isAdminEmail ? 'ADMIN' : 'USER',
      };
    }

    const user = await this.prisma.user.upsert({
      where: { id: claims.sub },
      create: {
        id: claims.sub,
        email: claims.email,
        displayName: claims.displayName,
        avatarUrl: claims.avatarUrl,
        ...(isAdminEmail ? { role: 'ADMIN' } : {}),
      },
      update: isAdminEmail ? { role: 'ADMIN' } : {},
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        role: true,
      },
    });

    return this.toAuthenticatedUser(user);
  }

  private async syncEmailLoginUser(params: {
    supabaseUserId: string;
    email: string;
    displayName: string;
    avatarUrl: string | null;
    emailVerified: boolean;
    isAdminEmail: boolean;
    now: Date;
  }): Promise<AuthenticatedUser> {
    const userSelect = {
      id: true,
      email: true,
      displayName: true,
      avatarUrl: true,
      role: true,
      emailVerified: true,
      authProvider: true,
      lastLoginAt: true,
    } as const;

    const existingById = await this.prisma.user.findUnique({
      where: { id: params.supabaseUserId },
      select: { id: true, role: true, emailVerified: true },
    });
    const existingByEmail =
      existingById ??
      (await this.prisma.user.findFirst({
        where: { email: { equals: params.email, mode: 'insensitive' } },
        select: { id: true, role: true, emailVerified: true },
      }));

    if (existingByEmail) {
      const updated = await this.prisma.user.update({
        where: { id: existingByEmail.id },
        data: {
          lastLoginAt: params.now,
          ...(params.emailVerified && !existingByEmail.emailVerified
            ? { emailVerified: true }
            : {}),
          ...(params.isAdminEmail && existingByEmail.role !== 'ADMIN'
            ? { role: 'ADMIN' }
            : {}),
        },
        select: userSelect,
      });
      return this.toAuthenticatedUser(updated);
    }

    const created = await this.prisma.user.create({
      data: {
        id: params.supabaseUserId,
        email: params.email,
        displayName: params.displayName,
        avatarUrl: params.avatarUrl,
        authProvider: 'email',
        emailVerified: params.emailVerified,
        lastLoginAt: params.now,
        ...(params.isAdminEmail ? { role: 'ADMIN' } : {}),
      },
      select: userSelect,
    });
    return this.toAuthenticatedUser(created);
  }

  async getCurrentProfile(currentUser: AuthenticatedUser): Promise<AuthenticatedUser> {
    const isAdminEmail = this.isAllowlistedAdminEmail(currentUser.email);
    if (!this.prisma.isDatabaseConfigured()) {
      return {
        ...currentUser,
        role: isAdminEmail ? 'ADMIN' : (currentUser.role ?? 'USER'),
      };
    }

    let user = await this.prisma.user.findUnique({
      where: { id: currentUser.id },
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
    });

    if (user && this.isAllowlistedAdminEmail(user.email) && user.role !== 'ADMIN') {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { role: 'ADMIN' },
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
      });
    }

    return user
      ? this.toAuthenticatedUser(user)
      : { ...currentUser, role: isAdminEmail ? 'ADMIN' : (currentUser.role ?? 'USER') };
  }

  async updateCurrentProfile(
    userId: string,
    input: UpdateProfileInput,
  ): Promise<AuthenticatedUser> {
    const existing = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    if (existing && isDemoAccountEmail(existing.email)) {
      throw new ForbiddenException({
        code: 'DEMO_ACCOUNT_READ_ONLY',
        message: 'Profile changes are disabled for the shared demo account.',
      });
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      },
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
    });

    return this.toAuthenticatedUser(updated);
  }
}
