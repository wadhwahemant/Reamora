import type { ExecutionContext } from '@nestjs/common';
import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CacheService } from '../cache/cache.module.js';
import type { EnvConfig } from '../config/env.schema.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuthRateLimiterService } from './auth-rate-limiter.service.js';
import { AuthService } from './auth.service.js';
import {
  ACCESS_TOKEN_COOKIE,
  buildAuthCookieOptions,
  parseCookies,
  sanitizeRedirectPath,
  signOAuthStateCookie,
  verifyOAuthStateCookie,
} from './cookie.util.js';
import { SupabaseAuthGuard } from './supabase-auth.guard.js';
import type { SupabaseJwtService } from './supabase-jwt.service.js';

describe('Google OAuth cookie & security utilities', () => {
  it('sanitizes redirect paths to prevent open redirects', () => {
    expect(sanitizeRedirectPath('/library?sort=recent')).toBe('/library?sort=recent');
    expect(sanitizeRedirectPath('https://evil.example/steal')).toBe('/home');
    expect(sanitizeRedirectPath('//evil.example/steal')).toBe('/home');
    expect(sanitizeRedirectPath('/foo\\bar')).toBe('/home');
    expect(sanitizeRedirectPath(undefined, '/onboarding')).toBe('/onboarding');
  });

  it('signs and verifies CSRF state cookies and rejects tampering or expiry', () => {
    const secret = 'test-cookie-secret-key-32-characters!';
    const payload = {
      state: 'abc123state',
      codeVerifier: 'verifier_xyz',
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

  it('parses HTTP cookie headers and configures HttpOnly SameSite flags', () => {
    const parsed = parseCookies(
      `theme=light; ${ACCESS_TOKEN_COOKIE}=tok%20123; ignored=ok`,
    );
    expect(parsed[ACCESS_TOKEN_COOKIE]).toBe('tok 123');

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
  });
});

describe('AuthService Google OAuth 2.0 flow', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function createAuthServiceHarness(overrides?: {
    existingDbUser?: {
      id: string;
      email: string;
      displayName: string;
      avatarUrl: string | null;
      googleId: string | null;
    } | null;
  }) {
    const env: Partial<EnvConfig> = {
      NODE_ENV: 'development',
      PORT: 5000,
      WEB_URL: 'http://localhost:3000',
      SUPABASE_URL: 'https://demo.supabase.co',
      SUPABASE_ANON_KEY: 'anon-key',
      SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
      SUPABASE_JWT_SECRET: 'jwt-secret-32-chars-minimum-value!',
      GOOGLE_CLIENT_ID: 'client-123.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'google-secret-xyz',
      GOOGLE_CALLBACK_URL: 'http://localhost:5000/api/v1/auth/google/callback',
      AUTH_COOKIE_SECRET: 'cookie-signing-secret-32-chars!!',
    };

    const configService = {
      get: vi.fn((key: keyof EnvConfig) => env[key]),
    } as unknown as ConfigService<EnvConfig, true>;

    const userUpsert = vi.fn().mockImplementation(
      async ({
        where,
        create,
        update,
      }: {
        where: { id: string };
        create: {
          id: string;
          email: string;
          displayName: string;
          avatarUrl: string | null;
        };
        update: {
          avatarUrl?: string;
          displayName?: string;
        };
      }) => ({
        id: where.id,
        email: create.email,
        displayName: update.displayName ?? create.displayName,
        avatarUrl: update.avatarUrl ?? create.avatarUrl,
      }),
    );

    const prisma = {
      isDatabaseConfigured: vi.fn().mockReturnValue(true),
      user: {
        findUnique: vi.fn().mockResolvedValue(null),
        findFirst: vi.fn().mockResolvedValue(overrides?.existingDbUser ?? null),
        upsert: userUpsert,
      },
    } as unknown as PrismaService;

    const jwtService = {
      verifyToken: vi.fn(),
    } as unknown as SupabaseJwtService;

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
    const service = new AuthService(prisma, configService, rateLimiter, jwtService, cache);

    return { service, prisma, userUpsert, cache, cacheStore, env };
  }

  it('initiates Google OAuth with PKCE S256 and signed CSRF state cookie', async () => {
    const { service, cacheStore } = createAuthServiceHarness();
    const result = await service.initiateGoogleOAuth('/library');

    const authUrl = new URL(result.authorizationUrl);
    expect(authUrl.origin).toBe('https://accounts.google.com');
    expect(authUrl.searchParams.get('client_id')).toBe('client-123.apps.googleusercontent.com');
    expect(authUrl.searchParams.get('redirect_uri')).toBe(
      'http://localhost:5000/api/v1/auth/google/callback',
    );
    expect(authUrl.searchParams.get('scope')).toBe('openid email profile');
    expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authUrl.searchParams.get('code_challenge')).toBeTruthy();

    const state = authUrl.searchParams.get('state');
    expect(state).toBeTruthy();
    expect(cacheStore.has(`oauth:google:state:${state}`)).toBe(true);

    const verifiedCookie = verifyOAuthStateCookie(
      result.signedStateCookie,
      'cookie-signing-secret-32-chars!!',
    );
    expect(verifiedCookie?.state).toBe(state);
    expect(verifiedCookie?.next).toBe('/library');
  });

  it('rejects callback with mismatched or replayed CSRF state', async () => {
    const { service } = createAuthServiceHarness();
    const initiated = await service.initiateGoogleOAuth('/home');
    const authUrl = new URL(initiated.authorizationUrl);
    const validState = authUrl.searchParams.get('state')!;

    await expect(
      service.handleGoogleCallback({
        code: 'auth-code-1',
        state: 'forged-state',
        rawStateCookie: initiated.signedStateCookie,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    // Manually delete state cache entry to simulate replay after consumption
    await (service as unknown as { cache: CacheService }).cache.delete(
      `oauth:google:state:${validState}`,
    );

    await expect(
      service.handleGoogleCallback({
        code: 'auth-code-1',
        state: validState,
        rawStateCookie: initiated.signedStateCookie,
      }),
    ).rejects.toThrow(/already consumed or expired/i);
  });

  it('links existing email user on Google login without creating a duplicate account', async () => {
    const existingUser = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'reader@reamora.app',
      displayName: 'Existing Reader',
      avatarUrl: null,
      googleId: null,
    };
    const { service, userUpsert } = createAuthServiceHarness({ existingDbUser: existingUser });

    const generateLink = vi.fn().mockResolvedValue({
      data: {
        user: { id: existingUser.id, email: existingUser.email, user_metadata: {} },
        properties: { hashed_token: 'hashed-magic-token' },
      },
      error: null,
    });
    const updateUserById = vi.fn().mockResolvedValue({ data: { user: {} }, error: null });
    const verifyOtp = vi.fn().mockResolvedValue({
      data: {
        user: { id: existingUser.id, email: existingUser.email },
        session: {
          access_token: 'sb-access-token',
          refresh_token: 'sb-refresh-token',
          expires_at: 9999999999,
        },
      },
      error: null,
    });

    vi.spyOn(
      service as unknown as { getAdminClient: () => unknown },
      'getAdminClient',
    ).mockReturnValue({
      auth: { admin: { generateLink, updateUserById, createUser: vi.fn() } },
    });
    vi.spyOn(
      service as unknown as { createEphemeralAuthClient: () => unknown },
      'createEphemeralAuthClient',
    ).mockReturnValue({
      auth: { verifyOtp },
    });
    vi.spyOn(service, 'verifyGoogleIdToken').mockResolvedValue({
      googleId: 'google-sub-999',
      email: 'reader@reamora.app',
      fullName: 'Google Display Name',
      pictureUrl: 'https://lh3.googleusercontent.com/a/avatar-999',
    });

    const initiated = await service.initiateGoogleOAuth('/explore');
    const validState = new URL(initiated.authorizationUrl).searchParams.get('state')!;

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id_token: 'mock-google-id-token' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const callbackResult = await service.handleGoogleCallback({
      code: 'google-code-123',
      state: validState,
      rawStateCookie: initiated.signedStateCookie,
    });

    expect(callbackResult.isNewUser).toBe(false);
    expect(callbackResult.nextPath).toBe('/explore');
    expect(callbackResult.authSession.session.accessToken).toBe('sb-access-token');
    expect(userUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: existingUser.id },
        create: expect.objectContaining({
          googleId: 'google-sub-999',
          authProvider: 'email,google',
        }),
        update: expect.objectContaining({
          googleId: 'google-sub-999',
          authProvider: 'email,google',
          avatarUrl: 'https://lh3.googleusercontent.com/a/avatar-999',
        }),
      }),
    );
  });

  it('allows SupabaseAuthGuard authentication via HttpOnly access cookie', async () => {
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
    } as unknown as AuthService;

    const guard = new SupabaseAuthGuard(reflector, jwtService, authService);
    const req: { headers: { cookie?: string }; user?: unknown } = {
      headers: {
        cookie: `${ACCESS_TOKEN_COOKIE}=cookie-jwt-token`,
      },
    };
    const ctx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => ({ setHeader: vi.fn() }),
      }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(verifyTokenMock).toHaveBeenCalledWith('cookie-jwt-token');
    expect(req.user).toEqual({
      id: 'user-cookie-1',
      email: 'cookie@reamora.app',
      displayName: 'Cookie Reader',
      avatarUrl: 'https://lh3.googleusercontent.com/a/cookie',
    });
  });

  it('reuses existing email user row in ensureUserFromClaims when Supabase Auth UUID differs (no P2002 conflict)', async () => {
    const existingRow = {
      id: '2164644e-1fab-4104-b289-2dfa67ac7cfd',
      email: 'tathagataryan2006@gmail.com',
      displayName: 'Tathagat Aryan',
      avatarUrl: null,
      googleId: null,
    };
    const { service, userUpsert } = createAuthServiceHarness({ existingDbUser: existingRow });

    const resolved = await service.ensureUserFromClaims({
      sub: 'c05eb3ae-0ff8-47a1-a51c-1f169bb7f68d',
      email: 'tathagataryan2006@gmail.com',
      displayName: 'Tathagat Aryan',
      avatarUrl: null,
    });

    expect(resolved.id).toBe(existingRow.id);
    expect(userUpsert).not.toHaveBeenCalled();
  });
});
