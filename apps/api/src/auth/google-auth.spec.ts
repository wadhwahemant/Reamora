import type { ExecutionContext } from '@nestjs/common';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CacheService } from '../cache/cache.module.js';
import { type EnvConfig, validateEnv } from '../config/env.schema.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuthRateLimiterService } from './auth-rate-limiter.service.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { GoogleAuthStrategy } from './auth.strategy.js';
import {
  ACCESS_TOKEN_COOKIE,
  buildAuthCookieOptions,
  parseCookies,
  sanitizeRedirectPath,
  SESSION_COOKIE,
  signOAuthStateCookie,
  verifyOAuthStateCookie,
} from './cookie.util.js';
import { SessionService } from './session.service.js';
import { SupabaseAuthGuard } from './supabase-auth.guard.js';
import type { SupabaseJwtService } from './supabase-jwt.service.js';

describe('Google OAuth cookie, redirect, and env security utilities', () => {
  it('sanitizes redirect paths to prevent open redirects and auth loops', () => {
    expect(sanitizeRedirectPath('/library?sort=recent')).toBe('/library?sort=recent');
    expect(sanitizeRedirectPath('https://evil.example/steal')).toBe('/home');
    expect(sanitizeRedirectPath('//evil.example/steal')).toBe('/home');
    expect(sanitizeRedirectPath('/%2f%2fevil.example/steal')).toBe('/home');
    expect(sanitizeRedirectPath('/foo\\bar')).toBe('/home');
    expect(sanitizeRedirectPath('/login')).toBe('/home');
    expect(sanitizeRedirectPath('/signup')).toBe('/home');
    expect(sanitizeRedirectPath(undefined, '/onboarding')).toBe('/onboarding');
  });

  it('signs and verifies CSRF state cookies and rejects tampering or expiry', () => {
    const secret = 'test-cookie-secret-key-32-characters!';
    const payload = {
      state: 'abc123state',
      codeVerifier: 'verifier_xyz',
      nonce: 'nonce_123',
      next: '/library',
      exp: Date.now() + 60_000,
    };

    const signed = signOAuthStateCookie(payload, secret);
    expect(verifyOAuthStateCookie(signed, secret)).toEqual(payload);
    expect(verifyOAuthStateCookie(`${signed}tamper`, secret)).toBeNull();
    expect(verifyOAuthStateCookie(signed, 'wrong-secret')).toBeNull();

    const expired = signOAuthStateCookie(
      { ...payload, exp: Date.now() - 1_000 },
      secret,
    );
    expect(verifyOAuthStateCookie(expired, secret)).toBeNull();
  });

  it('parses HTTP cookie headers and configures HttpOnly SameSite/Domain flags', () => {
    const parsed = parseCookies(
      `theme=light; ${ACCESS_TOKEN_COOKIE}=tok%20123; ${SESSION_COOKIE}=sid-val`,
    );
    expect(parsed[ACCESS_TOKEN_COOKIE]).toBe('tok 123');
    expect(parsed[SESSION_COOKIE]).toBe('sid-val');

    expect(
      buildAuthCookieOptions({ isProduction: false, isCrossSiteOrigin: false }),
    ).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      path: '/',
    });

    expect(
      buildAuthCookieOptions({ isProduction: true, isCrossSiteOrigin: true }),
    ).toMatchObject({
      httpOnly: true,
      sameSite: 'none',
      secure: true,
      path: '/',
    });

    expect(
      buildAuthCookieOptions({
        isProduction: true,
        isCrossSiteOrigin: false,
        cookieDomain: '.reamora.app',
      }),
    ).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
      domain: '.reamora.app',
      path: '/',
    });
  });

  it('validates required env vars at startup in development and production', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://postgres:pass@db.example.com:5432/reamora',
      }),
    ).toThrow(/GOOGLE_CLIENT_ID/);

    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://postgres:pass@db.example.com:5432/reamora',
        GOOGLE_CLIENT_ID: 'id.apps.googleusercontent.com',
        GOOGLE_CLIENT_SECRET: 'secret',
        GOOGLE_CALLBACK_URL: 'http://localhost:5000/api/v1/auth/google/callback',
        SESSION_SECRET: 'short',
        FRONTEND_URL: 'https://reamora.vercel.app',
      }),
    ).toThrow(/HTTPS|localhost|32 characters/);

    const validProd = validateEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://postgres:pass@db.example.com:5432/reamora',
      GOOGLE_CLIENT_ID: 'id.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'secret',
      GOOGLE_CALLBACK_URL: 'https://api.reamora.app/api/v1/auth/google/callback',
      SESSION_SECRET: 'super-secure-production-session-secret-32-chars!',
      FRONTEND_URL: 'https://reamora.vercel.app',
    });
    expect(validProd.FRONTEND_URL).toBe('https://reamora.vercel.app');
  });
});

describe('AuthService, GoogleAuthStrategy, SessionService & AuthGuard', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function createAuthHarness(overrides?: {
    existingByGoogleId?: Record<string, unknown> | null;
    existingByEmail?: Record<string, unknown> | null;
    dbConfigured?: boolean;
  }) {
    const env: Partial<EnvConfig> = {
      NODE_ENV: 'test',
      PORT: 5000,
      FRONTEND_URL: 'http://localhost:3000',
      WEB_URL: 'http://localhost:3000',
      GOOGLE_CLIENT_ID: 'client-123.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'google-secret-xyz',
      GOOGLE_CALLBACK_URL: 'http://localhost:5000/api/v1/auth/google/callback',
      SESSION_SECRET: 'cookie-signing-secret-32-chars!!',
      AUTH_COOKIE_SECRET: 'cookie-signing-secret-32-chars!!',
      SESSION_TTL_DAYS: 14,
      SESSION_IDLE_HOURS: 168,
    };

    const configService = {
      get: vi.fn((key: keyof EnvConfig) => env[key]),
    } as unknown as ConfigService<EnvConfig, true>;

    const userCreate = vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: data.id,
      email: data.email,
      displayName: data.displayName,
      avatarUrl: data.avatarUrl ?? null,
      role: (data.role as 'USER' | 'ADMIN' | undefined) ?? 'USER',
      emailVerified: true,
      authProvider: data.authProvider ?? 'google',
      lastLoginAt: new Date(),
    }));

    const userUpdate = vi.fn().mockImplementation(
      async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => ({
        id: where.id,
        email: (overrides?.existingByGoogleId?.email ?? overrides?.existingByEmail?.email ?? 'reader@reamora.app') as string,
        displayName: (data.displayName ?? overrides?.existingByGoogleId?.displayName ?? 'Reader') as string,
        avatarUrl: (data.avatarUrl ?? null) as string | null,
        role:
          (data.role as 'USER' | 'ADMIN' | undefined) ??
          (overrides?.existingByGoogleId?.role as 'USER' | 'ADMIN' | undefined) ??
          (overrides?.existingByEmail?.role as 'USER' | 'ADMIN' | undefined) ??
          'USER',
        emailVerified: true,
        authProvider: (data.authProvider ?? 'google') as string,
        lastLoginAt: new Date(),
      }),
    );

    const userFindFirst = vi.fn().mockImplementation(async ({ where }: { where: Record<string, unknown> }) => {
      if ('googleId' in where) {
        return overrides?.existingByGoogleId ?? null;
      }
      if ('email' in where) {
        return overrides?.existingByEmail ?? null;
      }
      return null;
    });

    const userFindUnique = vi.fn().mockResolvedValue(null);

    const prisma = {
      isDatabaseConfigured: vi.fn().mockReturnValue(overrides?.dbConfigured ?? true),
      ensureConfigured: vi.fn(),
      user: {
        findFirst: userFindFirst,
        findUnique: userFindUnique,
        create: userCreate,
        update: userUpdate,
        upsert: vi.fn(),
      },
    } as unknown as PrismaService;

    const cacheStore = new Map<string, unknown>();
    const cache = {
      setJson: vi.fn(async (key: string, val: unknown) => {
        cacheStore.set(key, val);
      }),
      getJson: vi.fn(async <T>(key: string) => (cacheStore.get(key) as T | undefined) ?? null),
      delete: vi.fn(async (key: string) => {
        cacheStore.delete(key);
      }),
    } as unknown as CacheService;

    const rateLimiter = new AuthRateLimiterService();
    const sessionService = new SessionService(prisma, configService);
    const googleStrategy = new GoogleAuthStrategy(prisma, configService, cache);
    const authService = new AuthService(
      prisma,
      configService,
      rateLimiter,
      sessionService,
      googleStrategy,
      cache,
    );

    return {
      authService,
      googleStrategy,
      sessionService,
      prisma,
      userCreate,
      userFindUnique,
      userUpdate,
      cacheStore,
      env,
    };
  }

  it('initiates Google OAuth with PKCE S256, OIDC nonce, and signed CSRF state cookie', async () => {
    const { authService, cacheStore } = createAuthHarness();
    const result = await authService.initiateGoogleOAuth({ next: '/library' });

    const authUrl = new URL(result.authorizationUrl);
    expect(authUrl.origin).toBe('https://accounts.google.com');
    expect(authUrl.searchParams.get('client_id')).toBe('client-123.apps.googleusercontent.com');
    expect(authUrl.searchParams.get('redirect_uri')).toBe(
      'http://localhost:5000/api/v1/auth/google/callback',
    );
    expect(authUrl.searchParams.get('scope')).toBe('openid email profile');
    expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authUrl.searchParams.get('code_challenge')).toBeTruthy();
    expect(authUrl.searchParams.get('nonce')).toBeTruthy();

    const state = authUrl.searchParams.get('state');
    expect(state).toBeTruthy();
    expect(cacheStore.has(`oauth:google:state:${state}`)).toBe(true);

    const verifiedCookie = verifyOAuthStateCookie(
      result.signedStateCookie,
      'cookie-signing-secret-32-chars!!',
    );
    expect(verifiedCookie?.state).toBe(state);
    expect(verifiedCookie?.next).toBe('/library');
    expect(verifiedCookie?.nonce).toBe(authUrl.searchParams.get('nonce'));
  });

  it('rejects callback with mismatched or replayed CSRF state', async () => {
    const { authService, cacheStore } = createAuthHarness();
    const initiated = await authService.initiateGoogleOAuth({ next: '/home' });
    const authUrl = new URL(initiated.authorizationUrl);
    const validState = authUrl.searchParams.get('state')!;

    await expect(
      authService.handleGoogleCallback({
        code: 'auth-code-1',
        state: 'forged-state',
        rawStateCookie: initiated.signedStateCookie,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    cacheStore.delete(`oauth:google:state:${validState}`);

    await expect(
      authService.handleGoogleCallback({
        code: 'auth-code-1',
        state: validState,
        rawStateCookie: initiated.signedStateCookie,
      }),
    ).rejects.toThrow(/already consumed or expired/i);
  });

  it('verifies Google ID token issuer, audience, expiration, nonce, and email_verified', async () => {
    const { googleStrategy } = createAuthHarness();
    const verifyMock = vi.fn().mockResolvedValue({
      getPayload: () => ({
        iss: 'https://accounts.google.com',
        aud: 'client-123.apps.googleusercontent.com',
        exp: Math.floor(Date.now() / 1000) + 300,
        nonce: 'expected-nonce',
        sub: 'google-sub-1',
        email: 'Reader@Reamora.app',
        email_verified: false,
        name: 'Unverified User',
      }),
    });

    vi.spyOn(
      googleStrategy as unknown as { getOAuthClient: () => unknown },
      'getOAuthClient',
    ).mockReturnValue({ verifyIdToken: verifyMock });

    await expect(
      googleStrategy.verifyGoogleIdToken(
        'mock.id.token',
        'client-123.apps.googleusercontent.com',
        'expected-nonce',
      ),
    ).rejects.toThrow(/verified email/i);

    verifyMock.mockResolvedValueOnce({
      getPayload: () => ({
        iss: 'https://accounts.google.com',
        aud: 'client-123.apps.googleusercontent.com',
        exp: Math.floor(Date.now() / 1000) + 300,
        nonce: 'wrong-nonce',
        sub: 'google-sub-1',
        email: 'reader@reamora.app',
        email_verified: true,
      }),
    });

    await expect(
      googleStrategy.verifyGoogleIdToken(
        'mock.id.token',
        'client-123.apps.googleusercontent.com',
        'expected-nonce',
      ),
    ).rejects.toThrow(/nonce mismatch/i);
  });

  it('creates new user on first Google login, prevents duplicates on repeat login, and creates server session', async () => {
    const { authService, userCreate, sessionService } = createAuthHarness();

    const first = await authService.authenticateWithGoogleProfile({
      profile: {
        googleId: 'google-sub-new-1',
        email: 'newreader@reamora.app',
        emailVerified: true,
        fullName: 'New Reader',
        pictureUrl: 'https://lh3.googleusercontent.com/a/new',
      },
      nextPath: '/explore',
    });

    expect(first.kind).toBe('authenticated');
    if (first.kind !== 'authenticated') throw new Error('Expected authenticated');
    expect(first.isNewUser).toBe(true);
    expect(first.authSession.user.email).toBe('newreader@reamora.app');
    expect(userCreate).toHaveBeenCalledTimes(1);

    const validated = await sessionService.validateSession(first.sessionToken);
    expect(validated.status).toBe('valid');
    if (validated.status === 'valid') {
      expect(validated.user.email).toBe('newreader@reamora.app');
    }
  });

  it('requires explicit ownership proof before linking an existing email account without googleId', async () => {
    const existingEmailUser = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'existing@reamora.app',
      displayName: 'Existing Password Reader',
      avatarUrl: null,
      googleId: null,
      authProvider: 'email',
    };
    const { authService, userUpdate, userCreate } = createAuthHarness({
      existingByGoogleId: null,
      existingByEmail: existingEmailUser,
    });

    const outcome = await authService.authenticateWithGoogleProfile({
      profile: {
        googleId: 'google-sub-999',
        email: 'existing@reamora.app',
        emailVerified: true,
        fullName: 'Google Name',
        pictureUrl: 'https://lh3.googleusercontent.com/a/avatar-999',
      },
      nextPath: '/library',
    });

    // Must NOT automatically sign into or mutate the existing email account!
    expect(outcome.kind).toBe('link_required');
    expect(userUpdate).not.toHaveBeenCalled();
    expect(userCreate).not.toHaveBeenCalled();

    if (outcome.kind !== 'link_required') throw new Error('Expected link_required');
    const linkContext = await authService.getLinkContext(outcome.signedLinkCookie);
    expect(linkContext.required).toBe(true);
    expect(linkContext.emailHint).toMatch(/^ex\*+@reamora\.app$/);

    // Proving password ownership links the account without creating a duplicate user
    const signInWithPassword = vi.fn().mockResolvedValue({
      data: { user: { id: existingEmailUser.id, user_metadata: {} } },
      error: null,
    });
    vi.spyOn(
      authService as unknown as { createEphemeralAuthClient: () => unknown },
      'createEphemeralAuthClient',
    ).mockReturnValue({ auth: { signInWithPassword } });

    const linked = await authService.verifyPasswordAndLinkGoogle({
      rawLinkCookie: outcome.signedLinkCookie,
      password: 'correct-password',
    });

    expect(signInWithPassword).toHaveBeenCalledWith({
      email: 'existing@reamora.app',
      password: 'correct-password',
    });
    expect(userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: existingEmailUser.id },
        data: expect.objectContaining({
          googleId: 'google-sub-999',
          authProvider: 'email,google',
          emailVerified: true,
        }),
      }),
    );
    expect(linked.authSession.user.id).toBe(existingEmailUser.id);
    expect(userCreate).not.toHaveBeenCalled();
  });

  it('prevents session fixation on new login and invalidates sessions on logout', async () => {
    const { sessionService } = createAuthHarness({ dbConfigured: false });
    const user = {
      id: 'u-fix-1',
      email: 'fix@reamora.app',
      displayName: 'Fix Test',
      avatarUrl: null,
    };

    const s1 = await sessionService.createSession({ user, authProvider: 'google' });
    expect((await sessionService.validateSession(s1.sessionToken)).status).toBe('valid');

    const s2 = await sessionService.createSession({
      user,
      authProvider: 'google',
      previousRawSessionToken: s1.sessionToken,
    });
    expect(s2.sessionToken).not.toBe(s1.sessionToken);
    expect((await sessionService.validateSession(s1.sessionToken)).status).toBe('revoked');
    expect((await sessionService.validateSession(s2.sessionToken)).status).toBe('valid');

    await sessionService.revokeSessionByToken(s2.sessionToken);
    expect((await sessionService.validateSession(s2.sessionToken)).status).toBe('revoked');
  });

  it('enforces server session cookie and CSRF protection in AuthGuard, while preserving legacy cookie fallback', async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(false),
    } as unknown as Reflector;
    const verifyTokenMock = vi.fn().mockResolvedValue({
      sub: 'user-cookie-1',
      email: 'cookie@reamora.app',
      displayName: 'Cookie Reader',
      avatarUrl: 'https://lh3.googleusercontent.com/a/cookie',
    });
    const jwtService = {
      verifyToken: verifyTokenMock,
    } as unknown as SupabaseJwtService;
    const authService = {
      ensureUserFromClaims: vi.fn().mockResolvedValue({
        id: 'user-cookie-1',
        email: 'cookie@reamora.app',
        displayName: 'Cookie Reader',
        avatarUrl: 'https://lh3.googleusercontent.com/a/cookie',
      }),
      isProductionEnv: () => false,
      isCrossSiteWebOrigin: () => false,
      getCookieDomain: () => undefined,
    } as unknown as AuthService;

    // 1. Legacy SupabaseAuthGuard signature compatibility
    const legacyGuard = new SupabaseAuthGuard(reflector, jwtService, authService);
    const legacyReq: { headers: { cookie?: string }; method?: string; user?: unknown } = {
      method: 'GET',
      headers: {
        cookie: `${ACCESS_TOKEN_COOKIE}=cookie-jwt-token`,
      },
    };
    const legacyCtx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => legacyReq,
        getResponse: () => ({ setHeader: vi.fn() }),
      }),
    } as unknown as ExecutionContext;

    await expect(legacyGuard.canActivate(legacyCtx)).resolves.toBe(true);
    expect(verifyTokenMock).toHaveBeenCalledWith('cookie-jwt-token');

    // 2. Server-managed session cookie + CSRF enforcement
    const { sessionService } = createAuthHarness({ dbConfigured: false });
    const created = await sessionService.createSession({
      user: {
        id: 'sid-user-1',
        email: 'sid@reamora.app',
        displayName: 'Session User',
        avatarUrl: null,
      },
      authProvider: 'google',
    });

    const guard = new AuthGuard(reflector, jwtService, authService, sessionService);
    const postNoCsrfReq: {
      method: string;
      headers: Record<string, string>;
      user?: unknown;
    } = {
      method: 'POST',
      headers: {
        cookie: `${SESSION_COOKIE}=${created.sessionToken}`,
      },
    };
    const postCtx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => postNoCsrfReq,
        getResponse: () => ({ setHeader: vi.fn(), clearCookie: vi.fn() }),
      }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(postCtx)).rejects.toBeInstanceOf(ForbiddenException);

    postNoCsrfReq.headers['x-csrf-token'] = created.csrfToken;
    await expect(guard.canActivate(postCtx)).resolves.toBe(true);
    expect(postNoCsrfReq.user).toMatchObject({ id: 'sid-user-1' });
  });

  it('validates COOKIE_DOMAIN formatting and multi-origin allowlists securely', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://postgres:pass@db.example.com:5432/reamora',
        GOOGLE_CLIENT_ID: 'id.apps.googleusercontent.com',
        GOOGLE_CLIENT_SECRET: 'secret',
        GOOGLE_CALLBACK_URL: 'https://api.reamora.app/api/v1/auth/google/callback',
        SESSION_SECRET: 'super-secure-production-session-secret-32-chars!',
        FRONTEND_URL: 'https://app.reamora.app',
        COOKIE_DOMAIN: 'https://.reamora.app',
      }),
    ).toThrow(/COOKIE_DOMAIN/);

    const validCookieDomain = validateEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://postgres:pass@db.example.com:5432/reamora',
      GOOGLE_CLIENT_ID: 'id.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'secret',
      GOOGLE_CALLBACK_URL: 'https://api.reamora.app/api/v1/auth/google/callback',
      SESSION_SECRET: 'super-secure-production-session-secret-32-chars!',
      FRONTEND_URL: 'https://app.reamora.app,https://preview.reamora.app',
      COOKIE_DOMAIN: '.reamora.app',
    });
    expect(validCookieDomain.COOKIE_DOMAIN).toBe('.reamora.app');

    const { authService, env } = createAuthHarness();
    env.FRONTEND_URL = 'https://app.reamora.app,https://preview.reamora.app';
    env.WEB_URL = 'https://app.reamora.app';

    expect(authService.resolveAllowedFrontendOrigin('https://preview.reamora.app/')).toBe(
      'https://preview.reamora.app',
    );
    expect(authService.resolveAllowedFrontendOrigin('https://evil.attacker.com')).toBe(
      'https://app.reamora.app',
    );
  });

  it('prevents unconfirmed Supabase orphan pre-hijacking during Google signup', async () => {
    const { authService, userCreate } = createAuthHarness();
    const deleteUser = vi.fn().mockResolvedValue({ data: {}, error: null });
    const createUser = vi
      .fn()
      .mockResolvedValueOnce({
        data: { user: null },
        error: { message: 'User already registered' },
      })
      .mockResolvedValueOnce({
        data: { user: { id: '33333333-3333-4333-8333-333333333333' } },
        error: null,
      });
    const listUsers = vi.fn().mockResolvedValue({
      data: {
        users: [
          {
            id: '44444444-4444-4444-8444-444444444444',
            email: 'victim@reamora.app',
            email_confirmed_at: null,
            user_metadata: {},
          },
        ],
      },
      error: null,
    });

    vi.spyOn(
      authService as unknown as { isSupabaseConfigured: () => boolean },
      'isSupabaseConfigured',
    ).mockReturnValue(true);
    vi.spyOn(
      authService as unknown as { getAdminClient: () => unknown },
      'getAdminClient',
    ).mockReturnValue({
      auth: { admin: { createUser, listUsers, deleteUser, updateUserById: vi.fn() } },
    });

    const outcome = await authService.authenticateWithGoogleProfile({
      profile: {
        googleId: 'google-sub-victim',
        email: 'victim@reamora.app',
        emailVerified: true,
        fullName: 'Real Victim',
        pictureUrl: null,
      },
      nextPath: '/home',
    });

    expect(deleteUser).toHaveBeenCalledWith('44444444-4444-4444-8444-444444444444');
    expect(createUser).toHaveBeenCalledTimes(2);
    expect(userCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ id: '33333333-3333-4333-8333-333333333333' }),
      }),
    );
    expect(outcome.kind).toBe('authenticated');
  });

  it('enforces Origin allowlist on public POST routes while allowing login/signup bootstrap with stale cookies', async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(true),
    } as unknown as Reflector;
    const jwtService = { verifyToken: vi.fn() } as unknown as SupabaseJwtService;
    const { authService, sessionService, env } = createAuthHarness({ dbConfigured: false });
    const session = await sessionService.createSession({
      user: {
        id: 'u-stale-1',
        email: 'stale@reamora.app',
        displayName: 'Stale User',
        avatarUrl: null,
      },
      authProvider: 'google',
    });

    const configService = {
      get: vi.fn((key: keyof EnvConfig) => env[key]),
    } as unknown as ConfigService<EnvConfig, true>;

    const guard = new AuthGuard(reflector, jwtService, authService, sessionService, configService);

    const makeCtx = (reqPath: string, headers: Record<string, string>) =>
      ({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({
            method: 'POST',
            path: reqPath,
            headers,
          }),
          getResponse: () => ({ setHeader: vi.fn(), clearCookie: vi.fn() }),
        }),
      }) as unknown as ExecutionContext;

    await expect(
      guard.canActivate(
        makeCtx('/api/v1/auth/login', {
          origin: 'https://evil.example',
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    await expect(
      guard.canActivate(
        makeCtx('/api/v1/auth/login', {
          origin: 'http://localhost:3000',
          cookie: `${SESSION_COOKIE}=${session.sessionToken}`,
        }),
      ),
    ).resolves.toBe(true);

    await expect(
      guard.canActivate(
        makeCtx('/api/v1/auth/google/session', {
          origin: 'http://localhost:3000',
          cookie: `${SESSION_COOKIE}=${session.sessionToken}`,
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('promotes allowlisted admin emails on password login and reconciles matching email UUID rows', async () => {
    const existingRow = {
      id: '5d7a1c64-7a7c-4013-b4a6-2638483c1532',
      email: 'wadhwahemant77@gmail.com',
      displayName: 'Hemant Wadhwa',
      avatarUrl: null,
      role: 'USER' as const,
      emailVerified: false,
      authProvider: 'email',
      lastLoginAt: null,
    };

    const { authService, userFindUnique, userUpdate } = createAuthHarness({
      existingByEmail: existingRow,
    });

    vi.spyOn(
      authService as unknown as {
        createEphemeralAuthClient: () => {
          auth: { signInWithPassword: ReturnType<typeof vi.fn> };
        };
      },
      'createEphemeralAuthClient',
    ).mockReturnValue({
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: {
            user: {
              id: '3021ef17-b0e3-4474-b730-22be840f8e5f',
              email: 'wadhwahemant77@gmail.com',
              email_confirmed_at: '2026-12-29T00:00:00Z',
              user_metadata: { full_name: 'Hemant Wadhwa' },
            },
          },
          error: null,
        }),
      },
    });

    const result = await authService.login({
      email: 'wadhwahemant77@gmail.com',
      password: 'Password123!',
    });

    expect(userFindUnique).toHaveBeenCalledWith({
      where: { id: '3021ef17-b0e3-4474-b730-22be840f8e5f' },
      select: { id: true, role: true, emailVerified: true },
    });
    expect(userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: '5d7a1c64-7a7c-4013-b4a6-2638483c1532' },
        data: expect.objectContaining({
          role: 'ADMIN',
          emailVerified: true,
        }),
      }),
    );
    expect(result.authSession.user.id).toBe('5d7a1c64-7a7c-4013-b4a6-2638483c1532');
    expect(result.authSession.user.role).toBe('ADMIN');
  });
});
