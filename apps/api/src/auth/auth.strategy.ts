import crypto from 'node:crypto';
import {
  Injectable,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import { CacheService } from '../cache/cache.module.js';
import type { EnvConfig } from '../config/env.schema.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { GoogleVerifiedProfile } from './auth.dto.js';
import {
  constantTimeStringEquals,
  hashOpaqueToken,
  sanitizeRedirectPath,
  signOAuthStateCookie,
  verifyOAuthStateCookie,
} from './cookie.util.js';

const GOOGLE_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const OAUTH_TX_TTL_MS = 10 * 60 * 1000;

export interface InitiatedGoogleOAuth {
  authorizationUrl: string;
  signedStateCookie: string;
}

export interface VerifiedGoogleCallback {
  profile: GoogleVerifiedProfile;
  nextPath: string;
  frontendOrigin?: string;
  mode: 'login' | 'signup' | 'link';
  linkingUserId?: string;
}

/**
 * Google OAuth 2.0 Authorization Code + PKCE + OIDC Nonce strategy backed by
 * Google's official `google-auth-library` OAuth2Client and single-use PostgreSQL
 * `oauth_transactions` replay protection.
 */
@Injectable()
export class GoogleAuthStrategy {
  private oauthClient: OAuth2Client | null = null;
  private cachedClientKey: string | null = null;
  private ephemeralSecret: string | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<EnvConfig, true>,
    @Optional() private readonly cache?: CacheService,
  ) {}

  isConfigured(): boolean {
    const clientId = this.configService.get('GOOGLE_CLIENT_ID', { infer: true })?.trim();
    const clientSecret = this.configService.get('GOOGLE_CLIENT_SECRET', { infer: true })?.trim();
    return Boolean(clientId && clientSecret);
  }

  getCallbackUrl(): string {
    const configured = this.configService.get('GOOGLE_CALLBACK_URL', { infer: true })?.trim();
    if (configured) return configured;
    const backendUrl = this.configService.get('BACKEND_URL', { infer: true })?.trim();
    if (backendUrl) {
      return `${backendUrl.replace(/\/+$/, '')}/api/v1/auth/google/callback`;
    }
    const port = this.configService.get('PORT', { infer: true }) ?? 5000;
    return `http://localhost:${port}/api/v1/auth/google/callback`;
  }

  getCookieSigningSecret(): string {
    const explicit =
      this.configService.get('SESSION_SECRET', { infer: true })?.trim() ||
      this.configService.get('AUTH_COOKIE_SECRET', { infer: true })?.trim() ||
      this.configService.get('SUPABASE_JWT_SECRET', { infer: true })?.trim() ||
      this.configService.get('GOOGLE_CLIENT_SECRET', { infer: true })?.trim();
    if (explicit) return explicit;
    if (!this.ephemeralSecret) {
      this.ephemeralSecret = crypto.randomBytes(32).toString('hex');
    }
    return this.ephemeralSecret;
  }

  private getClientCredentials(): { clientId: string; clientSecret: string; redirectUri: string } {
    const clientId = this.configService.get('GOOGLE_CLIENT_ID', { infer: true })?.trim();
    const clientSecret = this.configService.get('GOOGLE_CLIENT_SECRET', { infer: true })?.trim();
    if (!clientId || !clientSecret) {
      throw new ServiceUnavailableException({
        code: 'GOOGLE_OAUTH_NOT_CONFIGURED',
        message: 'Google OAuth credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) are not configured.',
      });
    }
    return { clientId, clientSecret, redirectUri: this.getCallbackUrl() };
  }

  protected getOAuthClient(): OAuth2Client {
    const { clientId, clientSecret, redirectUri } = this.getClientCredentials();
    const cacheKey = `${clientId}:${clientSecret}:${redirectUri}`;
    if (!this.oauthClient || this.cachedClientKey !== cacheKey) {
      this.oauthClient = new OAuth2Client(clientId, clientSecret, redirectUri);
      this.cachedClientKey = cacheKey;
    }
    return this.oauthClient;
  }

  private usesDatabaseTransactions(): boolean {
    return (
      this.prisma.isDatabaseConfigured() &&
      typeof (this.prisma as unknown as { oAuthTransaction?: unknown }).oAuthTransaction ===
        'object' &&
      this.prisma.oAuthTransaction !== null
    );
  }

  async initiateAuthorization(params: {
    next?: string;
    frontendOrigin?: string;
    mode?: 'login' | 'signup' | 'link';
    linkingUserId?: string;
  }): Promise<InitiatedGoogleOAuth> {
    const client = this.getOAuthClient();
    const next = sanitizeRedirectPath(params.next, '/home');
    const mode = params.mode ?? 'login';

    const txId = crypto.randomUUID();
    const state = crypto.randomBytes(32).toString('hex');
    const nonce = crypto.randomBytes(24).toString('base64url');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    const expiresAt = new Date(Date.now() + OAUTH_TX_TTL_MS);

    if (this.usesDatabaseTransactions()) {
      await this.prisma.oAuthTransaction.create({
        data: {
          id: txId,
          provider: 'google',
          flowType: mode,
          stateHash: hashOpaqueToken(state),
          nonceHash: hashOpaqueToken(nonce),
          codeVerifier,
          nextPath: next,
          linkingUserId: params.linkingUserId ?? null,
          ...(params.frontendOrigin
            ? { payload: { frontendOrigin: params.frontendOrigin } }
            : {}),
          expiresAt,
        },
      });
    }

    await this.cache?.setJson(
      `oauth:google:state:${state}`,
      {
        txId,
        nonce,
        next,
        frontendOrigin: params.frontendOrigin ?? null,
        mode,
        linkingUserId: params.linkingUserId ?? null,
      },
      Math.floor(OAUTH_TX_TTL_MS / 1000),
    );

    const signedStateCookie = signOAuthStateCookie(
      {
        txId,
        state,
        codeVerifier,
        nonce,
        next,
        ...(params.frontendOrigin ? { frontendOrigin: params.frontendOrigin } : {}),
        mode,
        ...(params.linkingUserId ? { linkingUserId: params.linkingUserId } : {}),
        exp: expiresAt.getTime(),
      },
      this.getCookieSigningSecret(),
    );

    const authorizationUrl = client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'select_account',
      scope: ['openid', 'email', 'profile'],
      state,
      code_challenge: codeChallenge,
      code_challenge_method: CodeChallengeMethod.S256,
      include_granted_scopes: false,
      nonce,
    } as Parameters<OAuth2Client['generateAuthUrl']>[0] & { nonce: string });

    return {
      authorizationUrl,
      signedStateCookie,
    };
  }

  async verifyGoogleIdToken(
    idToken: string,
    expectedClientId: string,
    expectedNonce?: string,
  ): Promise<GoogleVerifiedProfile> {
    const client = this.getOAuthClient();
    let payload: Record<string, unknown> | undefined;

    try {
      const ticket = await client.verifyIdToken({
        idToken,
        audience: expectedClientId,
      });
      payload = ticket.getPayload() as Record<string, unknown> | undefined;
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_GOOGLE_ID_TOKEN',
        message: 'Google ID token verification failed.',
      });
    }

    if (!payload) {
      throw new UnauthorizedException({
        code: 'INVALID_GOOGLE_ID_TOKEN',
        message: 'Google ID token payload is empty.',
      });
    }

    const iss = typeof payload.iss === 'string' ? payload.iss : '';
    if (!GOOGLE_ISSUERS.has(iss)) {
      throw new UnauthorizedException({
        code: 'INVALID_GOOGLE_ISSUER',
        message: 'Google ID token issuer mismatch.',
      });
    }

    const aud = payload.aud;
    if (aud !== expectedClientId) {
      throw new UnauthorizedException({
        code: 'INVALID_GOOGLE_AUDIENCE',
        message: 'Google ID token audience mismatch.',
      });
    }

    const exp = typeof payload.exp === 'number' ? payload.exp : 0;
    if (exp <= Math.floor(Date.now() / 1000)) {
      throw new UnauthorizedException({
        code: 'GOOGLE_ID_TOKEN_EXPIRED',
        message: 'Google ID token has expired.',
      });
    }

    if (expectedNonce) {
      const tokenNonce = typeof payload.nonce === 'string' ? payload.nonce : '';
      if (!tokenNonce || !constantTimeStringEquals(tokenNonce, expectedNonce)) {
        throw new UnauthorizedException({
          code: 'INVALID_GOOGLE_NONCE',
          message: 'Google ID token nonce mismatch.',
        });
      }
    }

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

    return {
      googleId,
      email,
      emailVerified: true,
      fullName,
      pictureUrl,
    };
  }

  async exchangeAndVerifyCallback(params: {
    code?: string;
    state?: string;
    rawStateCookie?: string;
  }): Promise<VerifiedGoogleCallback> {
    const { clientId, redirectUri } = this.getClientCredentials();

    if (!params.code?.trim() || !params.state?.trim()) {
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

    if (!constantTimeStringEquals(params.state.trim(), cookiePayload.state)) {
      throw new UnauthorizedException({
        code: 'INVALID_OAUTH_STATE',
        message: 'OAuth CSRF state mismatch.',
      });
    }

    const now = new Date();
    if (this.usesDatabaseTransactions()) {
      const txWhere = cookiePayload.txId
        ? {
            id: cookiePayload.txId,
            stateHash: hashOpaqueToken(cookiePayload.state),
            consumedAt: null,
            expiresAt: { gt: now },
          }
        : {
            stateHash: hashOpaqueToken(cookiePayload.state),
            consumedAt: null,
            expiresAt: { gt: now },
          };

      const claimed = await this.prisma.oAuthTransaction.updateMany({
        where: txWhere,
        data: { consumedAt: now },
      });

      if (claimed.count !== 1) {
        throw new UnauthorizedException({
          code: 'OAUTH_STATE_REPLAYED',
          message: 'OAuth state was already consumed or expired.',
        });
      }
    } else if (this.cache) {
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

    const codeReplayKey = `oauth:google:code:${hashOpaqueToken(params.code.trim())}`;
    if (this.cache) {
      const alreadyUsed = await this.cache.getJson<{ used: true }>(codeReplayKey);
      if (alreadyUsed) {
        throw new UnauthorizedException({
          code: 'OAUTH_CODE_REPLAYED',
          message: 'Authorization code replay detected.',
        });
      }
      await this.cache.setJson(codeReplayKey, { used: true }, 600);
    }

    const client = this.getOAuthClient();
    let idToken: string | undefined;
    try {
      const { tokens } = await client.getToken({
        code: params.code.trim(),
        codeVerifier: cookiePayload.codeVerifier,
        redirect_uri: redirectUri,
      });
      idToken = tokens.id_token ?? undefined;
    } catch {
      throw new UnauthorizedException({
        code: 'GOOGLE_TOKEN_EXCHANGE_FAILED',
        message: 'Failed to exchange Google authorization code.',
      });
    }

    if (!idToken) {
      throw new UnauthorizedException({
        code: 'GOOGLE_TOKEN_EXCHANGE_FAILED',
        message: 'Google token response did not contain a valid ID token.',
      });
    }

    const profile = await this.verifyGoogleIdToken(
      idToken,
      clientId,
      cookiePayload.nonce,
    );

    return {
      profile,
      nextPath: sanitizeRedirectPath(cookiePayload.next),
      ...(cookiePayload.frontendOrigin
        ? { frontendOrigin: cookiePayload.frontendOrigin }
        : {}),
      mode: cookiePayload.mode ?? 'login',
      linkingUserId: cookiePayload.linkingUserId,
    };
  }
}
