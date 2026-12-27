import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { IS_PUBLIC_KEY } from '../common/decorators/public.decorator.js';
import { getAllowedCorsOrigins, isAllowedOrigin } from '../config/cors.js';
import type { EnvConfig } from '../config/env.schema.js';
import { AuthService } from './auth.service.js';
import {
  ACCESS_TOKEN_COOKIE,
  buildAuthCookieOptions,
  CSRF_HEADER,
  parseCookies,
  SESSION_COOKIE,
} from './cookie.util.js';
import { SessionService } from './session.service.js';
import { SupabaseJwtService } from './supabase-jwt.service.js';

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  authMethod?: 'session' | 'bearer';
  authSessionId?: string;
  csrfToken?: string;
}

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Global authentication & CSRF guard validating:
 * 1. Explicit `Authorization: Bearer <token>` JWTs (for API clients & E2E suites)
 * 2. Server-managed HTTP-only `reamora_sid` cookie sessions (for browser clients)
 *    with CSRF origin + `X-CSRF-Token` verification on state-changing requests
 * 3. Legacy `reamora_access_token` cookie fallback for backward compatibility.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: SupabaseJwtService,
    private readonly authService: AuthService,
    @Optional() private readonly sessionService?: SessionService,
    @Optional() private readonly configService?: ConfigService<EnvConfig, true>,
  ) {}

  private extractOriginFromRequest(request: Request): string | undefined {
    const originHeader = request.headers.origin;
    if (typeof originHeader === 'string' && originHeader.trim()) {
      return originHeader.trim();
    }
    const referer = request.headers.referer;
    if (typeof referer === 'string' && referer.trim()) {
      try {
        return new URL(referer).origin;
      } catch {
        return undefined;
      }
    }
    return undefined;
  }

  private assertOriginIfPresent(request: Request): void {
    const requestOrigin = this.extractOriginFromRequest(request);
    if (!requestOrigin) return;

    const frontendUrl = this.configService?.get('FRONTEND_URL', { infer: true });
    const webUrl = this.configService?.get('WEB_URL', { infer: true });
    const allowedOrigins = getAllowedCorsOrigins(frontendUrl, webUrl);

    if (!isAllowedOrigin(requestOrigin, allowedOrigins)) {
      throw new ForbiddenException({
        code: 'CSRF_ORIGIN_MISMATCH',
        message: 'Cross-origin state-changing request rejected.',
      });
    }
  }

  private clearSessionCookie(response: Response): void {
    if (typeof response.clearCookie !== 'function') return;
    response.clearCookie(
      SESSION_COOKIE,
      buildAuthCookieOptions({
        isProduction: this.authService.isProductionEnv(),
        isCrossSiteOrigin: this.authService.isCrossSiteWebOrigin(),
        cookieDomain: this.authService.getCookieDomain(),
      }),
    );
  }

  private writeRotatedSessionCookie(response: Response, rotatedToken: string): void {
    if (typeof response.cookie !== 'function') return;
    const maxAgeMs = this.sessionService?.getSessionTtlMs() ?? 14 * 24 * 60 * 60 * 1000;
    response.cookie(
      SESSION_COOKIE,
      rotatedToken,
      buildAuthCookieOptions({
        isProduction: this.authService.isProductionEnv(),
        isCrossSiteOrigin: this.authService.isCrossSiteWebOrigin(),
        cookieDomain: this.authService.getCookieDomain(),
        maxAgeMs,
      }),
    );
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    const response = http.getResponse<Response>();
    const method = (request.method || 'GET').toUpperCase();
    const cookies = parseCookies(request.headers.cookie);
    const rawSessionCookie = cookies[SESSION_COOKIE]?.trim();

    if (isPublic) {
      // Enforce Origin / Referer allowlist on all state-changing public requests
      // and require session-bound X-CSRF-Token on session-mutating routes such as
      // POST /auth/logout, POST /auth/refresh, or POST /auth/google/session.
      if (STATE_CHANGING_METHODS.has(method)) {
        this.assertOriginIfPresent(request);

        const reqPath = (request.path || request.url?.split('?')[0] || '').replace(/\/+$/, '');
        const isCredentialBootstrapRoute =
          reqPath.endsWith('/auth/login') ||
          reqPath.endsWith('/auth/signup') ||
          reqPath.endsWith('/auth/google/link');

        if (!isCredentialBootstrapRoute && rawSessionCookie && this.sessionService) {
          const validation = await this.sessionService.validateSession(rawSessionCookie);
          if (validation.status === 'valid') {
            const headerVal = request.headers[CSRF_HEADER];
            const providedCsrf = Array.isArray(headerVal) ? headerVal[0] : headerVal;
            const validCsrf = await this.sessionService.validateCsrfForRawToken(
              rawSessionCookie,
              providedCsrf,
            );
            if (!validCsrf) {
              throw new ForbiddenException({
                code: 'CSRF_TOKEN_INVALID',
                message: 'Missing or invalid CSRF token for session request.',
              });
            }
            request.user = validation.user;
            request.authMethod = 'session';
            request.authSessionId = validation.sessionId;
            request.csrfToken = validation.csrfToken;
          }
        }
      }
      return true;
    }

    // 1. Explicit Authorization: Bearer <token> (for API clients & E2E tests)
    const authHeader = request.headers.authorization;
    const match = typeof authHeader === 'string' ? authHeader.match(/^Bearer\s+(.+)$/i) : null;
    const bearerToken = match?.[1]?.trim();

    if (bearerToken) {
      try {
        const claims = await this.jwtService.verifyToken(bearerToken);
        request.user = await this.authService.ensureUserFromClaims(claims);
        request.authMethod = 'bearer';
        return true;
      } catch (error) {
        if (this.sessionService) {
          const validation = await this.sessionService.validateSession(bearerToken);
          if (validation.status === 'valid') {
            if (typeof response.setHeader === 'function') {
              response.setHeader('X-CSRF-Token', validation.csrfToken);
            }
            request.user = validation.user;
            request.authMethod = 'session';
            request.authSessionId = validation.sessionId;
            request.csrfToken = validation.csrfToken;
            return true;
          }
        }
        if (error instanceof UnauthorizedException && typeof response.setHeader === 'function') {
          response.setHeader('WWW-Authenticate', 'Bearer');
        }
        throw error;
      }
    }

    // 2. Server-managed HTTP-only session cookie (`reamora_sid`)
    if (rawSessionCookie && this.sessionService) {
      const validation = await this.sessionService.validateSession(rawSessionCookie);

      if (validation.status !== 'valid') {
        this.clearSessionCookie(response);
        if (typeof response.setHeader === 'function') {
          response.setHeader('WWW-Authenticate', 'Bearer');
        }
        throw new UnauthorizedException({
          code:
            validation.status === 'expired'
              ? 'SESSION_EXPIRED'
              : validation.status === 'revoked'
                ? 'SESSION_REVOKED'
                : 'UNAUTHENTICATED',
          message:
            validation.status === 'expired'
              ? 'Your authentication session has expired. Please sign in again.'
              : 'Authentication session is invalid or has been signed out.',
        });
      }

      if (STATE_CHANGING_METHODS.has(method)) {
        this.assertOriginIfPresent(request);
        const headerVal = request.headers[CSRF_HEADER];
        const providedCsrf = Array.isArray(headerVal) ? headerVal[0] : headerVal;
        const validCsrf = await this.sessionService.validateCsrfForRawToken(
          rawSessionCookie,
          providedCsrf,
        );
        if (!validCsrf) {
          throw new ForbiddenException({
            code: 'CSRF_TOKEN_INVALID',
            message: 'Missing or invalid CSRF token.',
          });
        }
      }

      if (validation.rotatedSessionToken) {
        this.writeRotatedSessionCookie(response, validation.rotatedSessionToken);
      }
      if (typeof response.setHeader === 'function') {
        response.setHeader('X-CSRF-Token', validation.csrfToken);
      }

      request.user = validation.user;
      request.authMethod = 'session';
      request.authSessionId = validation.sessionId;
      request.csrfToken = validation.csrfToken;
      return true;
    }

    // 3. Legacy HTTP-only access token cookie fallback (preserves backwards compatibility)
    const legacyCookieToken = cookies[ACCESS_TOKEN_COOKIE]?.trim();
    if (legacyCookieToken) {
      if (STATE_CHANGING_METHODS.has(method)) {
        this.assertOriginIfPresent(request);
      }
      try {
        const claims = await this.jwtService.verifyToken(legacyCookieToken);
        request.user = await this.authService.ensureUserFromClaims(claims);
        request.authMethod = 'bearer';
        return true;
      } catch (error) {
        if (error instanceof UnauthorizedException && typeof response.setHeader === 'function') {
          response.setHeader('WWW-Authenticate', 'Bearer');
        }
        throw error;
      }
    }

    if (typeof response.setHeader === 'function') {
      response.setHeader('WWW-Authenticate', 'Bearer');
    }
    throw new UnauthorizedException({
      code: 'UNAUTHENTICATED',
      message: 'Authentication required. Please sign in to continue.',
    });
  }
}
