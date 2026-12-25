import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createRemoteJWKSet,
  decodeProtectedHeader,
  jwtVerify,
  type JWTPayload,
} from 'jose';
import { z } from 'zod';
import type { EnvConfig } from '../config/env.schema.js';

export interface SupabaseVerifiedClaims {
  sub: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
}

const uuidSchema = z.uuid();

interface SupabaseJwtPayload extends JWTPayload {
  email?: unknown;
  user_metadata?: {
    display_name?: unknown;
    full_name?: unknown;
    name?: unknown;
    avatar_url?: unknown;
  };
}

/**
 * Verifies Supabase Auth Bearer JWTs using either Supabase JWKS (ES256/RS256)
 * or the configured HS256 JWT secret.
 */
@Injectable()
export class SupabaseJwtService {
  private jwksUrlString: string | null = null;
  private jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {}

  private getJwks(supabaseUrl: string): ReturnType<typeof createRemoteJWKSet> {
    const normalized = supabaseUrl.replace(/\/$/, '');
    const jwksUrl = `${normalized}/auth/v1/.well-known/jwks.json`;
    if (!this.jwks || this.jwksUrlString !== jwksUrl) {
      this.jwksUrlString = jwksUrl;
      this.jwks = createRemoteJWKSet(new URL(jwksUrl));
    }
    return this.jwks;
  }

  async verifyToken(token: string): Promise<SupabaseVerifiedClaims> {
    const supabaseUrl = this.configService.get('SUPABASE_URL', { infer: true })?.trim();
    const jwtSecret = this.configService.get('SUPABASE_JWT_SECRET', { infer: true })?.trim();
    const audience = this.configService.get('SUPABASE_JWT_AUDIENCE', { infer: true });

    if (!supabaseUrl && !jwtSecret) {
      throw new ServiceUnavailableException({
        code: 'AUTH_NOT_CONFIGURED',
        message: 'Supabase authentication is not configured (set SUPABASE_URL or SUPABASE_JWT_SECRET).',
      });
    }

    let header: ReturnType<typeof decodeProtectedHeader>;
    try {
      header = decodeProtectedHeader(token);
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN',
        message: 'Invalid Bearer token format.',
      });
    }

    const issuer = supabaseUrl ? `${supabaseUrl.replace(/\/$/, '')}/auth/v1` : undefined;
    const verifyOptions = {
      ...(audience ? { audience } : {}),
      ...(issuer ? { issuer } : {}),
    };

    let payload: SupabaseJwtPayload;
    try {
      if (header.alg?.startsWith('HS')) {
        if (!jwtSecret) {
          throw new UnauthorizedException({
            code: 'INVALID_TOKEN',
            message: 'HS-signed JWTs require SUPABASE_JWT_SECRET to be configured.',
          });
        }
        const secretKey = new TextEncoder().encode(jwtSecret);
        const verified = await jwtVerify<SupabaseJwtPayload>(token, secretKey, verifyOptions);
        payload = verified.payload;
      } else {
        if (!supabaseUrl) {
          throw new UnauthorizedException({
            code: 'INVALID_TOKEN',
            message: 'Asymmetric Supabase JWTs require SUPABASE_URL to be configured.',
          });
        }
        const verified = await jwtVerify<SupabaseJwtPayload>(
          token,
          this.getJwks(supabaseUrl),
          verifyOptions,
        );
        payload = verified.payload;
      }
    } catch (err) {
      if (err instanceof UnauthorizedException || err instanceof ServiceUnavailableException) {
        throw err;
      }
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Invalid or expired Supabase access token.',
      });
    }

    const subParsed = uuidSchema.safeParse(payload.sub);
    if (!subParsed.success) {
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN',
        message: 'Token subject must be a valid user UUID.',
      });
    }

    const email =
      typeof payload.email === 'string' && payload.email.trim().length > 0
        ? payload.email.trim()
        : `${subParsed.data}@supabase.local`;

    const meta = payload.user_metadata;
    const rawDisplayName =
      (typeof meta?.display_name === 'string' && meta.display_name.trim()) ||
      (typeof meta?.full_name === 'string' && meta.full_name.trim()) ||
      (typeof meta?.name === 'string' && meta.name.trim()) ||
      email.split('@')[0] ||
      'Reader';

    const avatarUrl =
      typeof meta?.avatar_url === 'string' && meta.avatar_url.trim().length > 0
        ? meta.avatar_url.trim()
        : null;

    return {
      sub: subParsed.data,
      email,
      displayName: rawDisplayName,
      avatarUrl,
    };
  }
}
