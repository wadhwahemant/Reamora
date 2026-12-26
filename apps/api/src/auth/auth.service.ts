import crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { z } from 'zod';
import { CacheService } from '../cache/cache.module.js';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import type { EnvConfig } from '../config/env.schema.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthRateLimiterService } from './auth-rate-limiter.service.js';
import {
  sanitizeRedirectPath,
  signOAuthStateCookie,
  verifyOAuthStateCookie,
} from './cookie.util.js';
import { SupabaseJwtService, type SupabaseVerifiedClaims } from './supabase-jwt.service.js';

export const signupSchema = z.object({
  displayName: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  password: z.string().min(6).max(128),
});

export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6).max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(255).optional(),
    avatarUrl: z.url().nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'At least one profile field must be provided.');

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export interface AuthSessionResponse {
  user: AuthenticatedUser;
  session: {
    accessToken: string;
    refreshToken: string;
    expiresAt: number | null;
  };
  isNewUser?: boolean;
}

interface GoogleIdTokenPayload extends JWTPayload {
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
  picture?: unknown;
}

interface GoogleTokenEndpointResponse {
  access_token?: string;
  id_token?: string;
  refresh_token?: string;
  error?: string;
  error_description?: string;
}

const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

/**
 * Existing authorized administrator identities for Reamora.
 * Verified server-side against Supabase JWT `email` claims and optional `ADMIN_EMAILS`.
 */
export const AUTHORISED_ADMIN_EMAILS: readonly string[] = [
  'wadhwahemant77@gmail.com',
  'tathagataryan2006@gmail.com',
] as const;

@Injectable()
export class AuthService {
  private adminClient: SupabaseClient | null = null;
  private ephemeralCookieSecret: string | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly rateLimiter: AuthRateLimiterService,
    @Optional() private readonly jwtService?: SupabaseJwtService,
    @Optional() private readonly cache?: CacheService,
  ) {}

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

  isGoogleConfigured(): boolean {
    const clientId = this.configService.get('GOOGLE_CLIENT_ID', { infer: true })?.trim();
    const clientSecret = this.configService.get('GOOGLE_CLIENT_SECRET', { infer: true })?.trim();
    return Boolean(clientId && clientSecret);
  }

  getGoogleCallbackUrl(): string {
    const configured = this.configService.get('GOOGLE_CALLBACK_URL', { infer: true })?.trim();
    if (configured) return configured;
    const port = this.configService.get('PORT', { infer: true }) ?? 5000;
    return `http://localhost:${port}/api/v1/auth/google/callback`;
  }

  getWebUrl(): string {
    return (this.configService.get('WEB_URL', { infer: true }) ?? 'http://localhost:3000')
      .split(',')[0]
      .trim()
      .replace(/\/+$/, '');
  }

  isProductionEnv(): boolean {
    return this.configService.get('NODE_ENV', { infer: true }) === 'production';
  }

  isCrossSiteWebOrigin(): boolean {
    try {
      const webHost = new URL(this.getWebUrl()).hostname.toLowerCase();
      const cbHost = new URL(this.getGoogleCallbackUrl()).hostname.toLowerCase();
      if (webHost === 'localhost' && cbHost === 'localhost') return false;
      return webHost !== cbHost;
    } catch {
      return false;
    }
  }

  getCookieSigningSecret(): string {
    const explicit = this.configService.get('AUTH_COOKIE_SECRET', { infer: true })?.trim();
    if (explicit) return explicit;
    const jwtSecret = this.configService.get('SUPABASE_JWT_SECRET', { infer: true })?.trim();
    if (jwtSecret) return jwtSecret;
    const googleSecret = this.configService.get('GOOGLE_CLIENT_SECRET', { infer: true })?.trim();
    if (googleSecret) return googleSecret;
    if (!this.ephemeralCookieSecret) {
      this.ephemeralCookieSecret = crypto.randomBytes(32).toString('hex');
    }
    return this.ephemeralCookieSecret;
  }

  async initiateGoogleOAuth(rawNext?: string): Promise<{
    authorizationUrl: string;
    signedStateCookie: string;
  }> {
    const clientId = this.configService.get('GOOGLE_CLIENT_ID', { infer: true })?.trim();
    const clientSecret = this.configService.get('GOOGLE_CLIENT_SECRET', { infer: true })?.trim();
    if (!clientId || !clientSecret) {
      throw new ServiceUnavailableException({
        code: 'GOOGLE_OAUTH_NOT_CONFIGURED',
        message: 'Google OAuth credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) are not configured.',
      });
    }

    const next = sanitizeRedirectPath(rawNext, '/home');
    const state = crypto.randomBytes(32).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

    const signedStateCookie = signOAuthStateCookie(
      {
        state,
        codeVerifier,
        next,
        exp: Date.now() + 10 * 60 * 1000,
      },
      this.getCookieSigningSecret(),
    );

    await this.cache?.setJson(`oauth:google:state:${state}`, { next }, 600);

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: this.getGoogleCallbackUrl(),
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      access_type: 'offline',
      prompt: 'select_account',
    });

    return {
      authorizationUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      signedStateCookie,
    };
  }

  async verifyGoogleIdToken(idToken: string, expectedClientId: string): Promise<{
    googleId: string;
    email: string;
    fullName: string;
    pictureUrl: string | null;
  }> {
    const verified = await jwtVerify<GoogleIdTokenPayload>(idToken, GOOGLE_JWKS, {
      issuer: GOOGLE_ISSUERS,
      audience: expectedClientId,
    });

    const payload = verified.payload;
    const googleId = typeof payload.sub === 'string' ? payload.sub.trim() : '';
    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
    const emailVerified = payload.email_verified === true;

    if (!googleId || !email || !emailVerified) {
      throw new UnauthorizedException({
        code: 'GOOGLE_EMAIL_UNVERIFIED',
        message: 'Google account must provide a verified email address.',
      });
    }

    const fullName =
      typeof payload.name === 'string' && payload.name.trim().length > 0
        ? payload.name.trim()
        : email.split('@')[0] || 'Reader';
    const pictureUrl =
      typeof payload.picture === 'string' && payload.picture.trim().length > 0
        ? payload.picture.trim()
        : null;

    return { googleId, email, fullName, pictureUrl };
  }

  async handleGoogleCallback(params: {
    code?: string;
    state?: string;
    rawStateCookie?: string;
  }): Promise<{
    authSession: AuthSessionResponse;
    nextPath: string;
    isNewUser: boolean;
  }> {
    const clientId = this.configService.get('GOOGLE_CLIENT_ID', { infer: true })?.trim();
    const clientSecret = this.configService.get('GOOGLE_CLIENT_SECRET', { infer: true })?.trim();
    if (!clientId || !clientSecret) {
      throw new ServiceUnavailableException({
        code: 'GOOGLE_OAUTH_NOT_CONFIGURED',
        message: 'Google OAuth credentials are not configured.',
      });
    }

    if (!params.code || !params.state) {
      throw new UnauthorizedException({
        code: 'OAUTH_MISSING_CODE',
        message: 'Missing OAuth authorization code or state.',
      });
    }

    const cookiePayload = verifyOAuthStateCookie(
      params.rawStateCookie,
      this.getCookieSigningSecret(),
    );
    if (!cookiePayload) {
      throw new UnauthorizedException({
        code: 'INVALID_OAUTH_STATE',
        message: 'OAuth session expired or CSRF cookie verification failed.',
      });
    }

    const givenStateBuf = Buffer.from(params.state, 'utf8');
    const cookieStateBuf = Buffer.from(cookiePayload.state, 'utf8');
    if (
      givenStateBuf.length !== cookieStateBuf.length ||
      !crypto.timingSafeEqual(givenStateBuf, cookieStateBuf)
    ) {
      throw new UnauthorizedException({
        code: 'INVALID_OAUTH_STATE',
        message: 'OAuth CSRF state mismatch.',
      });
    }

    if (this.cache) {
      const stateCacheKey = `oauth:google:state:${cookiePayload.state}`;
      const cached = await this.cache.getJson<{ next: string }>(stateCacheKey);
      if (!cached) {
        throw new UnauthorizedException({
          code: 'OAUTH_STATE_REPLAYED',
          message: 'OAuth state was already consumed or expired.',
        });
      }
      await this.cache.delete(stateCacheKey);
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: params.code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: this.getGoogleCallbackUrl(),
        grant_type: 'authorization_code',
        code_verifier: cookiePayload.codeVerifier,
      }).toString(),
    });

    const tokenJson = (await tokenRes.json().catch(() => null)) as GoogleTokenEndpointResponse | null;
    if (!tokenRes.ok || !tokenJson?.id_token) {
      throw new UnauthorizedException({
        code: 'GOOGLE_TOKEN_EXCHANGE_FAILED',
        message:
          tokenJson?.error_description ||
          tokenJson?.error ||
          'Failed to verify authorization code with Google.',
      });
    }

    const profile = await this.verifyGoogleIdToken(tokenJson.id_token, clientId);
    const { authSession, isNewUser } = await this.authenticateWithGoogleProfile(profile);

    return {
      authSession,
      nextPath: cookiePayload.next,
      isNewUser,
    };
  }

  async authenticateWithGoogleProfile(profile: {
    googleId: string;
    email: string;
    fullName: string;
    pictureUrl: string | null;
  }): Promise<{ authSession: AuthSessionResponse; isNewUser: boolean }> {
    const normalizedEmail = profile.email.trim().toLowerCase();
    const admin = this.getAdminClient();

    const existingDbUser = this.prisma.isDatabaseConfigured()
      ? await this.prisma.user.findFirst({
          where: {
            OR: [
              { googleId: profile.googleId },
              { email: { equals: normalizedEmail, mode: 'insensitive' } },
            ],
          },
          select: { id: true, email: true, displayName: true, avatarUrl: true, googleId: true },
        })
      : null;

    let isNewUser = !existingDbUser;
    let targetEmail = existingDbUser?.email ?? normalizedEmail;

    let linkResult = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email: targetEmail,
    });

    if (linkResult.error || !linkResult.data.properties?.hashed_token) {
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email: normalizedEmail,
        email_confirm: true,
        user_metadata: {
          full_name: profile.fullName,
          display_name: profile.fullName,
          avatar_url: profile.pictureUrl,
          google_id: profile.googleId,
          provider: 'google',
        },
      });

      if (createError && !createError.message.toLowerCase().includes('already')) {
        throw new BadRequestException({
          code: 'GOOGLE_USER_PROVISION_FAILED',
          message: createError.message || 'Could not provision Supabase Auth account for Google user.',
        });
      }

      if (created?.user) {
        isNewUser = !existingDbUser;
        targetEmail = created.user.email ?? normalizedEmail;
      }

      linkResult = await admin.auth.admin.generateLink({
        type: 'magiclink',
        email: targetEmail,
      });
    } else if (linkResult.data.user?.id) {
      await admin.auth.admin
        .updateUserById(linkResult.data.user.id, {
          email_confirm: true,
          user_metadata: {
            ...linkResult.data.user.user_metadata,
            full_name: profile.fullName,
            display_name: existingDbUser?.displayName || profile.fullName,
            avatar_url: profile.pictureUrl ?? existingDbUser?.avatarUrl ?? null,
            google_id: profile.googleId,
          },
        })
        .catch(() => undefined);
    }

    const hashedToken = linkResult.data.properties?.hashed_token;
    if (linkResult.error || !hashedToken) {
      throw new UnauthorizedException({
        code: 'GOOGLE_SESSION_MINT_FAILED',
        message: 'Could not initialize session for verified Google account.',
      });
    }

    const authClient = this.createEphemeralAuthClient();
    const { data: verifiedOtp, error: otpError } = await authClient.auth.verifyOtp({
      token_hash: hashedToken,
      type: 'magiclink',
    });

    if (otpError || !verifiedOtp.session || !verifiedOtp.user) {
      throw new UnauthorizedException({
        code: 'GOOGLE_SESSION_VERIFICATION_FAILED',
        message: otpError?.message || 'Could not establish Supabase session after Google login.',
      });
    }

    const appUser = await this.upsertGoogleDatabaseUser({
      id: verifiedOtp.user.id,
      email: targetEmail,
      displayName: existingDbUser?.displayName || profile.fullName,
      avatarUrl: profile.pictureUrl ?? existingDbUser?.avatarUrl ?? null,
      googleId: profile.googleId,
      wasExistingEmailAccount: Boolean(existingDbUser && !existingDbUser.googleId),
    });

    return {
      isNewUser,
      authSession: {
        user: appUser,
        isNewUser,
        session: {
          accessToken: verifiedOtp.session.access_token,
          refreshToken: verifiedOtp.session.refresh_token,
          expiresAt: verifiedOtp.session.expires_at ?? null,
        },
      },
    };
  }

  private async upsertGoogleDatabaseUser(params: {
    id: string;
    email: string;
    displayName: string;
    avatarUrl: string | null;
    googleId: string;
    wasExistingEmailAccount: boolean;
  }): Promise<AuthenticatedUser> {
    const isAdminEmail = this.isAllowlistedAdminEmail(params.email);

    if (!this.prisma.isDatabaseConfigured()) {
      return {
        id: params.id,
        email: params.email,
        displayName: params.displayName,
        avatarUrl: params.avatarUrl,
        role: isAdminEmail ? 'ADMIN' : 'USER',
      };
    }

    const authProvider = params.wasExistingEmailAccount ? 'email,google' : 'google';

    return this.prisma.user.upsert({
      where: { id: params.id },
      create: {
        id: params.id,
        email: params.email,
        displayName: params.displayName,
        avatarUrl: params.avatarUrl,
        googleId: params.googleId,
        authProvider,
        ...(isAdminEmail ? { role: 'ADMIN' } : {}),
      },
      update: {
        googleId: params.googleId,
        authProvider,
        ...(isAdminEmail ? { role: 'ADMIN' } : {}),
        ...(params.avatarUrl ? { avatarUrl: params.avatarUrl } : {}),
        ...(params.displayName ? { displayName: params.displayName } : {}),
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        role: true,
      },
    });
  }

  async resolveSessionFromCookies(params: {
    accessToken?: string;
    refreshToken?: string;
    isNewUser?: boolean;
  }): Promise<AuthSessionResponse> {
    const accessToken = params.accessToken?.trim();
    const refreshToken = params.refreshToken?.trim();

    if (!accessToken && !refreshToken) {
      throw new UnauthorizedException({
        code: 'NO_OAUTH_SESSION_COOKIE',
        message: 'No active authentication session cookie found.',
      });
    }

    if (accessToken && this.jwtService) {
      try {
        const claims = await this.jwtService.verifyToken(accessToken);
        const user = await this.ensureUserFromClaims(claims);
        return {
          user,
          isNewUser: Boolean(params.isNewUser),
          session: {
            accessToken,
            refreshToken: refreshToken ?? '',
            expiresAt: null,
          },
        };
      } catch {
        // Fall through to refreshToken exchange below if access token expired
      }
    }

    if (!refreshToken) {
      throw new UnauthorizedException({
        code: 'INVALID_OAUTH_SESSION',
        message: 'Authentication session is expired or invalid.',
      });
    }

    const authClient = this.createEphemeralAuthClient();
    const { data, error } = await authClient.auth.refreshSession({
      refresh_token: refreshToken,
    });

    if (error || !data.session || !data.user) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: error?.message || 'Unable to refresh authentication session.',
      });
    }

    const meta = (data.user.user_metadata ?? {}) as {
      display_name?: string;
      full_name?: string;
      name?: string;
      avatar_url?: string | null;
    };

    const user = await this.ensureUserFromClaims({
      sub: data.user.id,
      email: data.user.email ?? '',
      displayName:
        meta.display_name || meta.full_name || meta.name || data.user.email?.split('@')[0] || 'Reader',
      avatarUrl: meta.avatar_url ?? null,
    });

    return {
      user,
      isNewUser: Boolean(params.isNewUser),
      session: {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at ?? null,
      },
    };
  }

  /**
   * Creates a confirmed Supabase Auth user via backend Admin API without consuming
   * Supabase's strict built-in SMTP quota, then issues a live session.
   */
  async signup(input: SignupInput): Promise<AuthSessionResponse> {
    const normalizedEmail = input.email.trim().toLowerCase();
    this.rateLimiter.checkAndRecord('signup', normalizedEmail);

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

    const authClient = this.createEphemeralAuthClient();
    const { data: signedIn, error: signInError } = await authClient.auth.signInWithPassword({
      email: normalizedEmail,
      password: input.password,
    });

    if (signInError || !signedIn.session || !signedIn.user) {
      throw new UnauthorizedException({
        code: 'SIGNIN_AFTER_SIGNUP_FAILED',
        message:
          signInError?.message || 'Account created, but session initialization failed. Try signing in.',
      });
    }

    const appUser = await this.ensureUserFromClaims({
      sub: signedIn.user.id,
      email: signedIn.user.email ?? normalizedEmail,
      displayName: input.displayName.trim(),
      avatarUrl: null,
    });

    this.rateLimiter.clearForEmail('signup', normalizedEmail);

    return {
      user: appUser,
      isNewUser: true,
      session: {
        accessToken: signedIn.session.access_token,
        refreshToken: signedIn.session.refresh_token,
        expiresAt: signedIn.session.expires_at ?? null,
      },
    };
  }

  /**
   * Signs an existing user in via Supabase Auth with per-email sliding-window throttling
   * (max 2 minute cooldown on repeated attempts for the same email; never affects new emails).
   */
  async login(input: LoginInput): Promise<AuthSessionResponse> {
    const normalizedEmail = input.email.trim().toLowerCase();
    this.rateLimiter.checkAndRecord('login', normalizedEmail);

    const authClient = this.createEphemeralAuthClient();
    const { data, error } = await authClient.auth.signInWithPassword({
      email: normalizedEmail,
      password: input.password,
    });

    if (error || !data.session || !data.user) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: error?.message || 'Invalid email or password.',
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

    const appUser = await this.ensureUserFromClaims({
      sub: data.user.id,
      email: data.user.email ?? normalizedEmail,
      displayName,
      avatarUrl: metadata.avatar_url ?? null,
    });

    return {
      user: appUser,
      isNewUser: false,
      session: {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at ?? null,
      },
    };
  }

  async revokeSession(accessToken?: string): Promise<void> {
    if (!accessToken) {
      return;
    }

    try {
      const adminClient = this.getAdminClient();
      await adminClient.auth.admin.signOut(accessToken, 'local');
    } catch {
      // Best-effort revocation; cookies are still cleared by controller
    }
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
   * Ensures an application user row exists for a verified Supabase Auth UUID.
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

    return user;
  }

  async getCurrentProfile(currentUser: AuthenticatedUser): Promise<AuthenticatedUser> {
    if (!this.prisma.isDatabaseConfigured()) {
      return {
        ...currentUser,
        role: currentUser.role ?? 'USER',
      };
    }

    const user = await this.prisma.user.findUnique({
      where: { id: currentUser.id },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
        role: true,
      },
    });

    return user ?? { ...currentUser, role: currentUser.role ?? 'USER' };
  }

  async updateCurrentProfile(
    userId: string,
    input: UpdateProfileInput,
  ): Promise<AuthenticatedUser> {
    return this.prisma.user.update({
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
      },
    });
  }
}
