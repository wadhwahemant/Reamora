import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request as ExpressRequest, Response as ExpressResponse } from 'express';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { Public } from '../common/decorators/public.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { SkipEnvelope } from '../common/decorators/skip-envelope.decorator.js';
import {
  type AuthSessionResponse,
  AuthService,
  type LoginInput,
  loginSchema,
  type SignupInput,
  signupSchema,
  type UpdateProfileInput,
  updateProfileSchema,
} from './auth.service.js';
import {
  ACCESS_TOKEN_COOKIE,
  buildAuthCookieOptions,
  OAUTH_NEW_USER_COOKIE,
  OAUTH_STATE_COOKIE,
  parseCookies,
  REFRESH_TOKEN_COOKIE,
} from './cookie.util.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private writeSessionCookies(
    res: ExpressResponse,
    session: AuthSessionResponse['session'],
    isNewUser?: boolean,
  ): void {
    const isProduction = this.authService.isProductionEnv();
    const isCrossSiteOrigin = this.authService.isCrossSiteWebOrigin();

    res.cookie(
      ACCESS_TOKEN_COOKIE,
      session.accessToken,
      buildAuthCookieOptions({
        isProduction,
        isCrossSiteOrigin,
        maxAgeMs: 60 * 60 * 1000,
      }),
    );

    if (session.refreshToken) {
      res.cookie(
        REFRESH_TOKEN_COOKIE,
        session.refreshToken,
        buildAuthCookieOptions({
          isProduction,
          isCrossSiteOrigin,
          maxAgeMs: 30 * 24 * 60 * 60 * 1000,
        }),
      );
    }

    if (isNewUser !== undefined) {
      res.cookie(
        OAUTH_NEW_USER_COOKIE,
        isNewUser ? '1' : '0',
        buildAuthCookieOptions({
          isProduction,
          isCrossSiteOrigin,
          maxAgeMs: 5 * 60 * 1000,
        }),
      );
    }
  }

  private clearAllAuthCookies(res: ExpressResponse): void {
    const isProduction = this.authService.isProductionEnv();
    const isCrossSiteOrigin = this.authService.isCrossSiteWebOrigin();
    const baseOpts = buildAuthCookieOptions({ isProduction, isCrossSiteOrigin });
    const oauthOpts = buildAuthCookieOptions({
      isProduction,
      isCrossSiteOrigin,
      path: '/api/v1/auth',
    });

    res.clearCookie(ACCESS_TOKEN_COOKIE, baseOpts);
    res.clearCookie(REFRESH_TOKEN_COOKIE, baseOpts);
    res.clearCookie(OAUTH_NEW_USER_COOKIE, baseOpts);
    res.clearCookie(OAUTH_STATE_COOKIE, oauthOpts);
  }

  @Public()
  @Get('providers')
  @ResponseMessage('Supported authentication providers retrieved')
  getProviders(): { email: true; google: boolean } {
    return {
      email: true,
      google: this.authService.isGoogleConfigured(),
    };
  }

  @Public()
  @Get('google')
  @SkipEnvelope()
  async googleLogin(
    @Query('next') next: string | undefined,
    @Res() res: ExpressResponse,
  ): Promise<void> {
    try {
      const { authorizationUrl, signedStateCookie } =
        await this.authService.initiateGoogleOAuth(next);

      res.cookie(
        OAUTH_STATE_COOKIE,
        signedStateCookie,
        buildAuthCookieOptions({
          isProduction: this.authService.isProductionEnv(),
          isCrossSiteOrigin: this.authService.isCrossSiteWebOrigin(),
          maxAgeMs: 10 * 60 * 1000,
          path: '/api/v1/auth',
        }),
      );
      res.redirect(302, authorizationUrl);
    } catch {
      const webUrl = this.authService.getWebUrl();
      res.redirect(302, `${webUrl}/login?error=GOOGLE_OAUTH_NOT_CONFIGURED`);
    }
  }

  @Public()
  @Get('google/callback')
  @SkipEnvelope()
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') oauthError: string | undefined,
    @Req() req: ExpressRequest,
    @Res() res: ExpressResponse,
  ): Promise<void> {
    const webUrl = this.authService.getWebUrl();
    const cookies = parseCookies(req.headers.cookie);

    res.clearCookie(
      OAUTH_STATE_COOKIE,
      buildAuthCookieOptions({
        isProduction: this.authService.isProductionEnv(),
        isCrossSiteOrigin: this.authService.isCrossSiteWebOrigin(),
        path: '/api/v1/auth',
      }),
    );

    if (oauthError) {
      const safeErr = encodeURIComponent(
        oauthError === 'access_denied' ? 'google_cancelled' : oauthError,
      );
      res.redirect(302, `${webUrl}/login?error=${safeErr}`);
      return;
    }

    try {
      const { authSession, nextPath, isNewUser } =
        await this.authService.handleGoogleCallback({
          code,
          state,
          rawStateCookie: cookies[OAUTH_STATE_COOKIE],
        });

      this.writeSessionCookies(res, authSession.session, isNewUser);
      res.redirect(
        302,
        `${webUrl}/auth/callback?oauth=google&next=${encodeURIComponent(nextPath)}`,
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Google authentication could not be verified.';
      res.redirect(302, `${webUrl}/login?error=${encodeURIComponent(msg)}`);
    }
  }

  @Public()
  @Post('google/session')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Google session established')
  async completeGoogleSession(
    @Req() req: ExpressRequest,
    @Res({ passthrough: true }) res: ExpressResponse,
  ): Promise<AuthSessionResponse> {
    const cookies = parseCookies(req.headers.cookie);
    const result = await this.authService.resolveSessionFromCookies({
      accessToken: cookies[ACCESS_TOKEN_COOKIE],
      refreshToken: cookies[REFRESH_TOKEN_COOKIE],
      isNewUser: cookies[OAUTH_NEW_USER_COOKIE] === '1',
    });

    this.writeSessionCookies(res, result.session);
    res.clearCookie(
      OAUTH_NEW_USER_COOKIE,
      buildAuthCookieOptions({
        isProduction: this.authService.isProductionEnv(),
        isCrossSiteOrigin: this.authService.isCrossSiteWebOrigin(),
      }),
    );
    return result;
  }

  @Public()
  @Post('signup')
  @ResponseMessage('Account created and authenticated')
  async signup(
    @Body({ schema: signupSchema }) body: SignupInput,
    @Res({ passthrough: true }) res: ExpressResponse,
  ): Promise<AuthSessionResponse> {
    const result = await this.authService.signup(body);
    this.writeSessionCookies(res, result.session);
    return result;
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Signed in successfully')
  async login(
    @Body({ schema: loginSchema }) body: LoginInput,
    @Res({ passthrough: true }) res: ExpressResponse,
  ): Promise<AuthSessionResponse> {
    const result = await this.authService.login(body);
    this.writeSessionCookies(res, result.session);
    return result;
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Session refreshed successfully')
  async refreshSession(
    @Req() req: ExpressRequest,
    @Res({ passthrough: true }) res: ExpressResponse,
  ): Promise<AuthSessionResponse> {
    const cookies = parseCookies(req.headers.cookie);
    const result = await this.authService.resolveSessionFromCookies({
      refreshToken: cookies[REFRESH_TOKEN_COOKIE],
    });
    this.writeSessionCookies(res, result.session);
    return result;
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Signed out successfully')
  async logout(
    @Req() req: ExpressRequest,
    @Res({ passthrough: true }) res: ExpressResponse,
  ): Promise<{ signedOut: true }> {
    const authHeader = req.headers.authorization;
    const match = typeof authHeader === 'string' ? authHeader.match(/^Bearer\s+(.+)$/i) : null;
    const cookies = parseCookies(req.headers.cookie);
    const token = match?.[1]?.trim() || cookies[ACCESS_TOKEN_COOKIE]?.trim();

    await this.authService.revokeSession(token);
    this.clearAllAuthCookies(res);
    return { signedOut: true };
  }

  @Get('me')
  @ResponseMessage('Authenticated user retrieved successfully')
  getMe(@CurrentUser() user: AuthenticatedUser): Promise<AuthenticatedUser> {
    return this.authService.getCurrentProfile(user);
  }

  @Patch('me')
  @ResponseMessage('Profile updated successfully')
  updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: updateProfileSchema }) body: UpdateProfileInput,
  ): Promise<AuthenticatedUser> {
    return this.authService.updateCurrentProfile(user.id, body);
  }
}
