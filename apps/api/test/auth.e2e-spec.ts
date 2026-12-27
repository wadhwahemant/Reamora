import crypto from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const savedEnv = vi.hoisted(() => {
  const backup: Record<string, string | undefined> = {};
  const entries: Record<string, string | undefined> = {
    NODE_ENV: 'test',
    GOOGLE_CLIENT_ID: 'e2e-google-client.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'e2e-google-secret-value',
    GOOGLE_CALLBACK_URL: 'http://localhost:5000/api/v1/auth/google/callback',
    FRONTEND_URL: 'http://localhost:3000,https://preview.reamora.app',
    WEB_URL: 'http://localhost:3000',
    SESSION_SECRET: 'e2e-session-signing-secret-32-chars!!',
    COOKIE_DOMAIN: undefined,
    SUPABASE_URL: '',
  };
  for (const [k, v] of Object.entries(entries)) {
    backup[k] = process.env[k];
    if (v === undefined) {
      delete process.env[k];
    } else {
      process.env[k] = v;
    }
  }
  return backup;
});

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { AuthService } from '../src/auth/auth.service.js';
import { GoogleAuthStrategy } from '../src/auth/auth.strategy.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { BulbulService } from '../src/sarvam/bulbul/bulbul.service.js';
import { DictateService } from '../src/sarvam/dictate/dictate.service.js';
import { SarvamEmbeddingsService } from '../src/sarvam/embeddings/sarvam-embeddings.service.js';
import { SarvamLlmService } from '../src/sarvam/llm/sarvam-llm.service.js';
import { SarvamPrismService } from '../src/sarvam/prism/sarvam-prism.service.js';
import { SaarasService } from '../src/sarvam/saaras/saaras.service.js';
import { SarvamHttpService } from '../src/sarvam/sarvam-http.service.js';
import { SarvamTranslateService } from '../src/sarvam/translate/sarvam-translate.service.js';
import { StorageService } from '../src/storage/storage.service.js';

interface UserRecord {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  googleId: string | null;
  authProvider: string;
  emailVerified: boolean;
  role: 'USER' | 'ADMIN';
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  previousTokenHash: string | null;
  previousTokenGraceUntil: Date | null;
  csrfTokenHash: string;
  authProvider: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: Date;
  lastRotatedAt: Date;
  lastActivityAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

interface OAuthTxRecord {
  id: string;
  provider: string;
  flowType: string;
  stateHash: string;
  nonceHash: string | null;
  codeVerifier: string;
  nextPath: string;
  linkingUserId: string | null;
  payload: unknown;
  expiresAt: Date;
  consumedAt: Date | null;
}

function extractCookiesMap(setCookieHeaders: string[] | string | undefined): Record<string, string> {
  const list = Array.isArray(setCookieHeaders)
    ? setCookieHeaders
    : setCookieHeaders
      ? [setCookieHeaders]
      : [];
  const jar: Record<string, string> = {};
  for (const header of list) {
    const firstPart = header.split(';')[0] ?? '';
    const eq = firstPart.indexOf('=');
    if (eq > 0) {
      jar[firstPart.slice(0, eq).trim()] = firstPart.slice(eq + 1).trim();
    }
  }
  return jar;
}

function serializeCookieHeader(jar: Record<string, string>): string {
  return Object.entries(jar)
    .filter(([, value]) => Boolean(value))
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

function getSetCookieList(headers: Record<string, unknown>): string[] {
  const raw = headers['set-cookie'];
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string') return [raw];
  return [];
}

describe('Google OAuth, Sessions, CSRF, Cookies & CORS (E2E)', () => {
  let app: INestApplication<App>;
  let usersStore: Map<string, UserRecord>;
  let identitiesStore: Map<string, { id: string; userId: string; provider: string; providerUserId: string }>;
  let sessionsStore: Map<string, SessionRecord>;
  let oauthTxStore: Map<string, OAuthTxRecord>;
  let booksStore: Map<string, { id: string; userId: string; title: string; isDeleted: boolean }>;

  function createStatefulPrisma() {
    return {
      isDatabaseConfigured: vi.fn().mockReturnValue(true),
      ensureConfigured: vi.fn(),
      checkConnection: vi.fn().mockResolvedValue(true),
      user: {
        findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
          for (const u of usersStore.values()) {
            if ('googleId' in where && u.googleId === where.googleId) return { ...u };
            if (
              'email' in where &&
              typeof where.email === 'object' &&
              where.email !== null &&
              'equals' in where.email
            ) {
              const targetEmail = String((where.email as { equals: string }).equals).toLowerCase();
              if (u.email.toLowerCase() === targetEmail) return { ...u };
            }
          }
          return null;
        }),
        findUnique: vi.fn(async ({ where }: { where: { id?: string; email?: string } }) => {
          if (where.id) {
            const u = usersStore.get(where.id);
            return u ? { ...u } : null;
          }
          return null;
        }),
        create: vi.fn(async ({ data }: { data: Partial<UserRecord> & { id: string; email: string } }) => {
          const now = new Date();
          const row: UserRecord = {
            id: data.id,
            email: data.email,
            displayName: data.displayName ?? 'Reader',
            avatarUrl: data.avatarUrl ?? null,
            googleId: data.googleId ?? null,
            authProvider: data.authProvider ?? 'google',
            emailVerified: data.emailVerified ?? false,
            role: 'USER',
            lastLoginAt: data.lastLoginAt ?? now,
            createdAt: now,
            updatedAt: now,
          };
          usersStore.set(row.id, row);
          return { ...row };
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<UserRecord> }) => {
          const existing = usersStore.get(where.id);
          if (!existing) throw new Error('User not found');
          const updated: UserRecord = {
            ...existing,
            ...data,
            updatedAt: new Date(),
          };
          usersStore.set(where.id, updated);
          return { ...updated };
        }),
      },
      authIdentity: {
        findUnique: vi.fn(async ({ where }: { where: { provider_providerUserId?: { provider: string; providerUserId: string } } }) => {
          const key = where.provider_providerUserId
            ? `${where.provider_providerUserId.provider}:${where.provider_providerUserId.providerUserId}`
            : '';
          const idRow = identitiesStore.get(key);
          if (!idRow) return null;
          const user = usersStore.get(idRow.userId);
          return user ? { ...idRow, user } : null;
        }),
        upsert: vi.fn(async ({ where, create }: { where: { provider_providerUserId: { provider: string; providerUserId: string } }; create: { userId: string; provider: string; providerUserId: string } }) => {
          const key = `${where.provider_providerUserId.provider}:${where.provider_providerUserId.providerUserId}`;
          const row = identitiesStore.get(key) ?? {
            id: crypto.randomUUID(),
            userId: create.userId,
            provider: create.provider,
            providerUserId: create.providerUserId,
          };
          identitiesStore.set(key, row);
          return row;
        }),
      },
      authSession: {
        create: vi.fn(async ({ data }: { data: Omit<SessionRecord, 'id' | 'createdAt' | 'revokedAt' | 'previousTokenHash' | 'previousTokenGraceUntil'> }) => {
          const id = crypto.randomUUID();
          const row: SessionRecord = {
            ...data,
            id,
            previousTokenHash: null,
            previousTokenGraceUntil: null,
            revokedAt: null,
            createdAt: new Date(),
          };
          sessionsStore.set(id, row);
          return { ...row };
        }),
        findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
          const orClauses = (where.OR as Array<Record<string, unknown>> | undefined) ?? [];
          for (const s of sessionsStore.values()) {
            const matchesToken = orClauses.some((clause) => {
              if ('tokenHash' in clause && clause.tokenHash === s.tokenHash) return true;
              if (
                'previousTokenHash' in clause &&
                clause.previousTokenHash === s.previousTokenHash &&
                s.previousTokenGraceUntil &&
                s.previousTokenGraceUntil > new Date()
              ) {
                return true;
              }
              return false;
            });
            if (!matchesToken) continue;
            if ('revokedAt' in where && where.revokedAt === null && s.revokedAt !== null) {
              continue;
            }
            if ('expiresAt' in where && s.expiresAt <= new Date()) {
              continue;
            }
            const user = usersStore.get(s.userId) ?? null;
            return { ...s, user };
          }
          return null;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<SessionRecord> }) => {
          const row = sessionsStore.get(where.id);
          if (!row) throw new Error('Session not found');
          const updated = { ...row, ...data };
          sessionsStore.set(where.id, updated);
          return updated;
        }),
        updateMany: vi.fn(async ({ where, data }: { where: Record<string, unknown>; data: Partial<SessionRecord> }) => {
          let count = 0;
          const orClauses = (where.OR as Array<Record<string, unknown>> | undefined) ?? [];
          for (const [id, s] of sessionsStore.entries()) {
            const matchesOr =
              orClauses.length === 0 ||
              orClauses.some(
                (c) =>
                  ('tokenHash' in c && c.tokenHash === s.tokenHash) ||
                  ('previousTokenHash' in c && c.previousTokenHash === s.previousTokenHash),
              );
            const matchesUser = !('userId' in where) || s.userId === where.userId;
            if (matchesOr && matchesUser && s.revokedAt === null) {
              sessionsStore.set(id, { ...s, ...data });
              count += 1;
            }
          }
          return { count };
        }),
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      oAuthTransaction: {
        create: vi.fn(async ({ data }: { data: OAuthTxRecord }) => {
          const row = { ...data, consumedAt: null };
          oauthTxStore.set(row.id, row);
          return row;
        }),
        findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
          const row = typeof where.id === 'string' ? oauthTxStore.get(where.id) : undefined;
          if (!row || row.consumedAt !== null || row.expiresAt <= new Date()) {
            return null;
          }
          return row;
        }),
        updateMany: vi.fn(async ({ where, data }: { where: Record<string, unknown>; data: { consumedAt: Date } }) => {
          let count = 0;
          for (const [id, row] of oauthTxStore.entries()) {
            if (
              (!where.id || row.id === where.id) &&
              (!where.stateHash || row.stateHash === where.stateHash) &&
              (!where.flowType || row.flowType === where.flowType) &&
              row.consumedAt === null &&
              row.expiresAt > new Date()
            ) {
              oauthTxStore.set(id, { ...row, consumedAt: data.consumedAt });
              count += 1;
            }
          }
          return { count };
        }),
      },
      book: {
        findMany: vi.fn(async ({ where }: { where: { userId: string } }) =>
          Array.from(booksStore.values())
            .filter((b) => b.userId === where.userId && !b.isDeleted)
            .map((b) => ({
              ...b,
              author: 'Author',
              description: null,
              isbn: null,
              publisher: null,
              language: 'en-IN',
              coverUrl: null,
              originalFileKey: `private/users/${b.userId}/books/${b.id}/book.pdf`,
              fileName: 'book.pdf',
              fileSize: BigInt(1024),
              totalPages: 10,
              processingStatus: 'READY',
              processingError: null,
              accessTier: 'FREE',
              createdAt: new Date(),
              updatedAt: new Date(),
              readingProgress: [],
            })),
        ),
        count: vi.fn(async ({ where }: { where: { userId: string } }) =>
          Array.from(booksStore.values()).filter((b) => b.userId === where.userId && !b.isDeleted).length,
        ),
        findFirst: vi.fn(async ({ where }: { where: { id: string; userId?: string } }) => {
          const found = booksStore.get(where.id);
          if (!found || found.isDeleted) return null;
          if (where.userId && found.userId !== where.userId) return null;
          return {
            ...found,
            author: 'Author',
            description: null,
            isbn: null,
            publisher: null,
            language: 'en-IN',
            coverUrl: null,
            originalFileKey: `private/users/${found.userId}/books/${found.id}/book.pdf`,
            fileName: 'book.pdf',
            fileSize: BigInt(1024),
            totalPages: 10,
            processingStatus: 'READY',
            processingError: null,
            accessTier: 'FREE',
            createdAt: new Date(),
            updatedAt: new Date(),
          };
        }),
      },
      userPreference: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      $transaction: vi.fn(async (input: unknown) =>
        Array.isArray(input) ? Promise.all(input) : input,
      ),
    };
  }

  beforeEach(async () => {
    usersStore = new Map();
    identitiesStore = new Map();
    sessionsStore = new Map();
    oauthTxStore = new Map();
    booksStore = new Map();

    const prismaMock = createStatefulPrisma();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(StorageService)
      .useValue({
        getProviderName: vi.fn().mockReturnValue('supabase-storage'),
        isConfigured: vi.fn().mockReturnValue(false),
      })
      .overrideProvider(SarvamHttpService)
      .useValue({
        isConfigured: vi.fn().mockReturnValue(false),
        isVoiceAgentConfigured: vi.fn().mockReturnValue(false),
      })
      .overrideProvider(BulbulService)
      .useValue({})
      .overrideProvider(SarvamEmbeddingsService)
      .useValue({})
      .overrideProvider(SarvamLlmService)
      .useValue({})
      .overrideProvider(SaarasService)
      .useValue({})
      .overrideProvider(DictateService)
      .useValue({})
      .overrideProvider(SarvamTranslateService)
      .useValue({})
      .overrideProvider(SarvamPrismService)
      .useValue({})
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await app.close();
  });

  afterAll(() => {
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = v;
      }
    }
  });

  function mockGoogleOAuthExchange(claims: {
    sub: string;
    email: string;
    email_verified: boolean;
    name: string;
    picture?: string;
  }) {
    vi.spyOn(
      GoogleAuthStrategy.prototype as unknown as { getOAuthClient: () => unknown },
      'getOAuthClient',
    ).mockImplementation(() => ({
      generateAuthUrl: (opts: {
        state: string;
        code_challenge: string;
        code_challenge_method: string;
        scope: string[];
        nonce: string;
      }) => {
        const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
        u.searchParams.set('client_id', 'e2e-google-client.apps.googleusercontent.com');
        u.searchParams.set('redirect_uri', 'http://localhost:5000/api/v1/auth/google/callback');
        u.searchParams.set('state', opts.state);
        u.searchParams.set('nonce', opts.nonce);
        u.searchParams.set('code_challenge', opts.code_challenge);
        return u.toString();
      },
      getToken: vi.fn().mockResolvedValue({ tokens: { id_token: 'mock-google-id-token' } }),
      verifyIdToken: vi.fn().mockResolvedValue({
        getPayload: () => ({
          iss: 'https://accounts.google.com',
          aud: 'e2e-google-client.apps.googleusercontent.com',
          exp: Math.floor(Date.now() / 1000) + 300,
          ...claims,
        }),
      }),
    }));
  }

  async function runGoogleCallbackWithNonceExtraction(claims: {
    sub: string;
    email: string;
    email_verified: boolean;
    name: string;
    picture?: string;
  }, initiateQuery = 'next=%2Flibrary') {
    let capturedNonce = '';
    vi.spyOn(
      GoogleAuthStrategy.prototype as unknown as { getOAuthClient: () => unknown },
      'getOAuthClient',
    ).mockImplementation(() => ({
      generateAuthUrl: (opts: {
        state: string;
        code_challenge: string;
        nonce: string;
      }) => {
        capturedNonce = opts.nonce;
        const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
        u.searchParams.set('state', opts.state);
        u.searchParams.set('nonce', opts.nonce);
        return u.toString();
      },
      getToken: vi.fn().mockResolvedValue({ tokens: { id_token: 'mock-google-id-token' } }),
      verifyIdToken: vi.fn().mockResolvedValue({
        getPayload: () => ({
          iss: 'https://accounts.google.com',
          aud: 'e2e-google-client.apps.googleusercontent.com',
          exp: Math.floor(Date.now() / 1000) + 300,
          nonce: capturedNonce,
          ...claims,
        }),
      }),
    }));

    const initRes = await request(app.getHttpServer())
      .get(`/api/v1/auth/google?${initiateQuery}`)
      .expect(302);

    const googleUrl = new URL(initRes.headers.location as string);
    const state = googleUrl.searchParams.get('state')!;
    const jar = extractCookiesMap(initRes.headers['set-cookie']);
    const initialOAuthStateCookie = jar.reamora_oauth_state;

    const cbRes = await request(app.getHttpServer())
      .get(`/api/v1/auth/google/callback?code=auth-code-${state.slice(0, 8)}&state=${state}`)
      .set('Cookie', serializeCookieHeader(jar))
      .expect(302);

    const cbCookies = extractCookiesMap(cbRes.headers['set-cookie']);
    Object.assign(jar, cbCookies);
    return { initRes, cbRes, jar, state, initialOAuthStateCookie };
  }

  it('completes full Google OAuth registration, CSRF session handshake, persistence on /me, existing user login without duplicates, and logout invalidation', async () => {
    const profile = {
      sub: 'google-e2e-sub-1',
      email: 'reader.e2e@reamora.app',
      email_verified: true,
      name: 'E2E Google Reader',
      picture: 'https://lh3.googleusercontent.com/a/e2e',
    };

    // 1. First Google sign-in creates new user & session
    const first = await runGoogleCallbackWithNonceExtraction(profile);
    expect(first.cbRes.headers.location).toBe(
      'http://localhost:3000/auth/callback?oauth=google&next=%2Flibrary',
    );
    expect(first.jar.reamora_sid).toBeTruthy();

    // 2. Calling POST /auth/google/session WITH cookie but WITHOUT X-CSRF-Token is rejected (403)
    await request(app.getHttpServer())
      .post('/api/v1/auth/google/session')
      .set('Origin', 'http://localhost:3000')
      .set('Cookie', serializeCookieHeader(first.jar))
      .expect(403)
      .expect((res) => {
        expect(res.body.error.code).toBe('CSRF_TOKEN_INVALID');
      });

    // 3. Frontend fetches GET /api/v1/auth/csrf first, then completes POST /auth/google/session
    const csrfRes = await request(app.getHttpServer())
      .get('/api/v1/auth/csrf')
      .set('Origin', 'http://localhost:3000')
      .set('Cookie', serializeCookieHeader(first.jar))
      .expect(200);
    const csrfToken = csrfRes.body.data.csrfToken as string;
    expect(csrfRes.headers['x-csrf-token']).toBe(csrfToken);

    const sessionRes = await request(app.getHttpServer())
      .post('/api/v1/auth/google/session')
      .set('Origin', 'http://localhost:3000')
      .set('Cookie', serializeCookieHeader(first.jar))
      .set('X-CSRF-Token', csrfToken)
      .expect(200);

    expect(sessionRes.body.data.isNewUser).toBe(true);
    expect(sessionRes.body.data.user.email).toBe('reader.e2e@reamora.app');
    expect(usersStore.size).toBe(1);

    // 4. Page refresh persists authentication via /api/v1/auth/me
    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', serializeCookieHeader(first.jar))
      .expect(200);
    expect(meRes.body.data.email).toBe('reader.e2e@reamora.app');
    expect(meRes.body.data.emailVerified).toBe(true);
    expect(meRes.body.data.authProvider).toBe('google');

    // 5. Logout revokes server session and invalidates subsequent requests
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Origin', 'http://localhost:3000')
      .set('Cookie', serializeCookieHeader(first.jar))
      .set('X-CSRF-Token', csrfToken)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', `reamora_sid=${first.jar.reamora_sid}`)
      .expect(401)
      .expect((res) => {
        expect(res.body.error.code).toBe('SESSION_REVOKED');
      });

    // 6. Existing user signs in again with Google -> no duplicate user row created
    const second = await runGoogleCallbackWithNonceExtraction(profile, 'next=%2Fhome');
    expect(usersStore.size).toBe(1);

    const csrf2Res = await request(app.getHttpServer())
      .get('/api/v1/auth/csrf')
      .set('Cookie', serializeCookieHeader(second.jar))
      .expect(200);
    const secondSessionRes = await request(app.getHttpServer())
      .post('/api/v1/auth/google/session')
      .set('Origin', 'http://localhost:3000')
      .set('Cookie', serializeCookieHeader(second.jar))
      .set('X-CSRF-Token', csrf2Res.body.data.csrfToken)
      .expect(200);
    expect(secondSessionRes.body.data.isNewUser).toBe(false);
  });

  it('requires password verification instead of auto-linking when an existing email user has no googleId', async () => {
    const existingId = crypto.randomUUID();
    usersStore.set(existingId, {
      id: existingId,
      email: 'password.user@reamora.app',
      displayName: 'Password User',
      avatarUrl: null,
      googleId: null,
      authProvider: 'email',
      emailVerified: true,
      role: 'USER',
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const res = await runGoogleCallbackWithNonceExtraction({
      sub: 'google-sub-collision',
      email: 'password.user@reamora.app',
      email_verified: true,
      name: 'Collision Attempt',
    });

    expect(res.cbRes.headers.location).toBe(
      'http://localhost:3000/login?link_required=google&next=%2Flibrary',
    );
    expect(res.jar.reamora_sid).toBeUndefined();
    expect(res.jar.reamora_oauth_link).toBeTruthy();

    const linkCtx = await request(app.getHttpServer())
      .get('/api/v1/auth/google/link-context')
      .set('Cookie', serializeCookieHeader(res.jar))
      .expect(200);
    expect(linkCtx.body.data.required).toBe(true);
    expect(linkCtx.body.data.emailHint).toMatch(/^pa\*+@reamora\.app$/);
  });

  it('rejects invalid OAuth states, replayed callbacks, and handles cancelled Google authorization gracefully', async () => {
    mockGoogleOAuthExchange({
      sub: 'google-sub-err',
      email: 'err@reamora.app',
      email_verified: true,
      name: 'Err User',
    });

    // Cancelled by user
    await request(app.getHttpServer())
      .get('/api/v1/auth/google/callback?error=access_denied')
      .expect(302)
      .expect((res) => {
        expect(res.headers.location).toBe('http://localhost:3000/login?error=google_cancelled');
      });

    // Initiate valid OAuth transaction
    const initRes = await request(app.getHttpServer())
      .get('/api/v1/auth/google?next=%2Flibrary')
      .expect(302);
    const jar = extractCookiesMap(initRes.headers['set-cookie']);

    // Mismatched state
    await request(app.getHttpServer())
      .get('/api/v1/auth/google/callback?code=code-1&state=tampered-state')
      .set('Cookie', serializeCookieHeader(jar))
      .expect(302)
      .expect((res) => {
        expect(res.headers.location).toBe('http://localhost:3000/login?error=oauth_state_invalid');
      });

    // Replayed callback state
    const valid = await runGoogleCallbackWithNonceExtraction({
      sub: 'google-sub-replay',
      email: 'replay@reamora.app',
      email_verified: true,
      name: 'Replay User',
    });
    expect(valid.jar.reamora_sid).toBeTruthy();

    await request(app.getHttpServer())
      .get(`/api/v1/auth/google/callback?code=code-replay&state=${valid.state}`)
      .set('Cookie', `reamora_oauth_state=${valid.initialOAuthStateCookie}`)
      .expect(302)
      .expect((res) => {
        expect(res.headers.location).toBe('http://localhost:3000/login?error=oauth_code_replayed');
      });
  });

  it('enforces expired session 401 handling, protected endpoints, and cross-user isolation', async () => {
    const first = await runGoogleCallbackWithNonceExtraction({
      sub: 'google-sub-owner-1',
      email: 'owner1@reamora.app',
      email_verified: true,
      name: 'Owner One',
    });

    const userAId = Array.from(usersStore.values())[0]!.id;
    const userBId = crypto.randomUUID();
    const bookAId = crypto.randomUUID();
    const bookBId = crypto.randomUUID();

    booksStore.set(bookAId, { id: bookAId, userId: userAId, title: 'Owner A Book', isDeleted: false });
    booksStore.set(bookBId, { id: bookBId, userId: userBId, title: 'Other User Secret Book', isDeleted: false });

    // Unauthenticated API calls rejected
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
    await request(app.getHttpServer()).get('/api/v1/books').expect(401);

    // User A can list own books, but cannot access User B's book
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/books')
      .set('Cookie', serializeCookieHeader(first.jar))
      .expect(200);
    expect(listRes.body.data.books).toHaveLength(1);
    expect(listRes.body.data.books[0].id).toBe(bookAId);

    await request(app.getHttpServer())
      .get(`/api/v1/books/${bookBId}`)
      .set('Cookie', serializeCookieHeader(first.jar))
      .expect(404);

    // Expire active session on server
    for (const [id, session] of sessionsStore.entries()) {
      sessionsStore.set(id, { ...session, expiresAt: new Date(Date.now() - 60_000) });
    }

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', serializeCookieHeader(first.jar))
      .expect(401)
      .expect((res) => {
        expect(res.body.error.code).toBe('SESSION_EXPIRED');
      });
  });

  it('enforces strict CORS allowlists, multi-origin redirect allowlisting, and cross-domain cookie flags', async () => {
    // 1. Approved CORS origins work and expose X-CSRF-Token; unapproved origin is blocked
    const allowedRes = await request(app.getHttpServer())
      .get('/api/v1/auth/providers')
      .set('Origin', 'http://localhost:3000')
      .expect(200);
    expect(allowedRes.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(allowedRes.headers['access-control-allow-credentials']).toBe('true');
    expect(allowedRes.headers['access-control-expose-headers']).toBe('X-CSRF-Token');

    const previewCorsRes = await request(app.getHttpServer())
      .get('/api/v1/auth/providers')
      .set('Origin', 'https://preview.reamora.app')
      .expect(200);
    expect(previewCorsRes.headers['access-control-allow-origin']).toBe('https://preview.reamora.app');

    const blockedCorsRes = await request(app.getHttpServer())
      .get('/api/v1/auth/providers')
      .set('Origin', 'https://evil.attacker.com')
      .expect(200);
    expect(blockedCorsRes.headers['access-control-allow-origin']).toBeUndefined();

    // Unapproved cross-origin POST rejected by CSRF origin check
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', 'https://evil.attacker.com')
      .send({ email: 'a@b.com', password: 'password123' })
      .expect(403)
      .expect((res) => {
        expect(res.body.error.code).toBe('CSRF_ORIGIN_MISMATCH');
      });

    // 2. Approved multi-origin OAuth initiation returns callback to preview origin, while evil origin is ignored
    const previewOAuth = await runGoogleCallbackWithNonceExtraction(
      {
        sub: 'google-sub-preview',
        email: 'preview@reamora.app',
        email_verified: true,
        name: 'Preview Reader',
      },
      'next=%2Fhome&origin=https%3A%2F%2Fpreview.reamora.app',
    );
    expect(previewOAuth.cbRes.headers.location).toBe(
      'https://preview.reamora.app/auth/callback?oauth=google&next=%2Fhome',
    );

    const openRedirectAttempt = await runGoogleCallbackWithNonceExtraction(
      {
        sub: 'google-sub-openred',
        email: 'safe@reamora.app',
        email_verified: true,
        name: 'Safe Reader',
      },
      'next=%2Fhome&origin=https%3A%2F%2Fevil.attacker.com',
    );
    expect(openRedirectAttempt.cbRes.headers.location).toBe(
      'http://localhost:3000/auth/callback?oauth=google&next=%2Fhome',
    );

    // 3. Verify production cross-site cookie flags (Vercel + Railway without COOKIE_DOMAIN -> SameSite=None; Secure)
    const authService = app.get(AuthService);
    vi.spyOn(authService, 'isProductionEnv').mockReturnValue(true);
    vi.spyOn(authService, 'isCrossSiteWebOrigin').mockReturnValue(true);
    vi.spyOn(authService, 'getCookieDomain').mockReturnValue(undefined);

    const crossSiteRes = await runGoogleCallbackWithNonceExtraction({
      sub: 'google-sub-prod-cross',
      email: 'prod-cross@reamora.app',
      email_verified: true,
      name: 'Prod Cross',
    });
    const crossSiteSid = getSetCookieList(crossSiteRes.cbRes.headers).find((c) =>
      c.startsWith('reamora_sid='),
    );
    expect(crossSiteSid).toContain('HttpOnly');
    expect(crossSiteSid).toContain('Secure');
    expect(crossSiteSid).toContain('SameSite=None');

    // 4. Verify shared custom domain cookie flags (COOKIE_DOMAIN=.reamora.app -> SameSite=Lax; Secure; Domain=.reamora.app)
    vi.spyOn(authService, 'isCrossSiteWebOrigin').mockReturnValue(false);
    vi.spyOn(authService, 'getCookieDomain').mockReturnValue('.reamora.app');

    const sharedDomainRes = await runGoogleCallbackWithNonceExtraction({
      sub: 'google-sub-prod-domain',
      email: 'prod-domain@reamora.app',
      email_verified: true,
      name: 'Prod Domain',
    });
    const sharedSid = getSetCookieList(sharedDomainRes.cbRes.headers).find((c) =>
      c.startsWith('reamora_sid='),
    );
    expect(sharedSid).toContain('HttpOnly');
    expect(sharedSid).toContain('Secure');
    expect(sharedSid).toContain('SameSite=Lax');
    expect(sharedSid).toContain('Domain=.reamora.app');
  });
});
