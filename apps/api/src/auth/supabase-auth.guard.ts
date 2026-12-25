import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { IS_PUBLIC_KEY } from '../common/decorators/public.decorator.js';
import { AuthService } from './auth.service.js';
import { ACCESS_TOKEN_COOKIE, parseCookies } from './cookie.util.js';
import { SupabaseJwtService } from './supabase-jwt.service.js';

interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

/**
 * Global guard requiring a valid Supabase JWT via either `Authorization: Bearer <token>`
 * header or HTTP-only `reamora_access_token` cookie unless decorated with `@Public()`.
 */
@Injectable()
export class SupabaseAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: SupabaseJwtService,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    const response = http.getResponse<Response>();

    const authHeader = request.headers.authorization;
    const match = typeof authHeader === 'string' ? authHeader.match(/^Bearer\s+(.+)$/i) : null;
    const bearerToken = match?.[1]?.trim();

    const cookies = parseCookies(request.headers.cookie);
    const cookieToken = cookies[ACCESS_TOKEN_COOKIE]?.trim();
    const token = bearerToken || cookieToken;

    if (!token) {
      response.setHeader('WWW-Authenticate', 'Bearer');
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Missing Authorization Bearer token or session cookie.',
      });
    }

    try {
      const claims = await this.jwtService.verifyToken(token);
      request.user = await this.authService.ensureUserFromClaims(claims);
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        response.setHeader('WWW-Authenticate', 'Bearer');
      }
      throw error;
    }
  }
}
