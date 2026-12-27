import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
  Req,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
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
  type AuthProvidersResponse,
  type AuthSessionResponse,
  type CsrfTokenResponse,
  type GoogleCallbackQuery,
  googleCallbackQuerySchema,
  type GoogleInitiateQuery,
  googleInitiateQuerySchema,
  type LinkContextResponse,
  type LinkGoogleAccountInput,
  linkGoogleAccountSchema,
  type LoginInput,
  loginSchema,
  type SignupInput,
  signupSchema,
  type UpdateProfileInput,
  updateProfileSchema,
} from './auth.dto.js';
import { AuthRateLimiterService } from './auth-rate-limiter.service.js';
import type { AuthenticatedRequest } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import {
  ACCESS_TOKEN_COOKIE,
  buildAuthCookieOptions,
  OAUTH_LINK_COOKIE,
  OAUTH_NEW_USER_COOKIE,
  OAUTH_STATE_COOKIE,
  parseCookies,
  REFRESH_TOKEN_COOKIE,
  SESSION_COOKIE,
} from './cookie.util.js';
import { SessionService } from './session.service.js';

function getClientIp(req: ExpressRequest): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0]?.trim() || req.ip || 'unknown';
  }
  return req.ip || 'unknown';
}

function getRequestCandidateOrigin(req: ExpressRequest, explicitOrigin?: string): string | undefined {
  if (explicitOrigin?.trim()) {
    return explicitOrigin.trim();
  }
  if (typeof req.headers.origin === 'string' && req.headers.origin.trim()) {
    return req.headers.origin.trim();
  }
  if (typeof req.headers.referer === 'string' && req.headers.referer.trim()) {
    try {
      return new URL(req.headers.referer.trim()).origin;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function mapOAuthErrorCode(err: unknown): string {
  if (err instanceof ServiceUnavailableException) {
    return 'GOOGLE_OAUTH_NOT_CONFIGURED';
  }
  if (err instanceof ConflictException) {
    return 'oauth_account_conflict';
  }
  if (err instanceof UnauthorizedException) {
    const body = err.getResponse() as { code?: string } | string;
    const code = typeof body === 'object' && body !== null ? body.code : undefined;
    switch (code) {
      case 'GOOGLE_EMAIL_UNVERIFIED':
        return 'google_email_unverified';
      case 'OAUTH_STATE_REPLAYED':
      case 'OAUTH_CODE_REPLAYED':
        return 'oauth_code_replayed';
      case 'INVALID_OAUTH_STATE':
      case 'OAUTH_MISSING_CODE':
        return 'oauth_state_invalid';
      case 'GOOGLE_TOKEN_EXCHANGE_FAILED':
      case 'INVALID_GOOGLE_ID_TOKEN':
      case 'INVALID_GOOGLE_ISSUER':
      case 'INVALID_GOOGLE_AUDIENCE':
      case 'GOOGLE_ID_TOKEN_EXPIRED':
      case 'INVALID_GOOGLE_NONCE':
        return 'google_token_verification_failed';
      default:
        return 'google_auth_failed';
    }
  }
  return 'google_auth_failed';
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessionService: SessionService,
    private readonly rateLimiter: AuthRateLimiterService,
  ) {}

  private writeSessionCookie(
    res: ExpressResponse,
    sessionToken: string,
    csrfToken?: string,
    isNewUser?: boolean,
    targetWebUrl?: string,
  ): void {
    const isProduction = this.authService.isProductionEnv();
    const isCrossSiteOrigin = this.authService.isCrossSiteWebOrigin(targetWebUrl);
    const cookieDomain = this.authService.getCookieDomain();

    res.cookie(
      SESSION_COOKIE,
      sessionToken,
      buildAuthCookieOptions({
        isProduction,
        isCrossSiteOrigin,
        cookieDomain,
        maxAgeMs: this.sessionService.getSessionTtlMs(),
      }),
    );

    if (csrfToken) {
      res.setHeader('X-CSRF-Token', csrfToken);
    }

    if (isNewUser !== undefined) {
      res.cookie(
        OAUTH_NEW_USER_COOKIE,
        isNewUser ? '1' : '0',
        buildAuthCookieOptions({
          isProduction,
          isCrossSiteOrigin,
          cookieDomain,
          maxAgeMs: 5 * 60 * 1000,
        }),
      );
    }
  }

  private clearAllAuthCookies(res: ExpressResponse): void {
    const isProduction = this.authService.isProductionEnv();
    const isCrossSiteOrigin = this.authService.isCrossSiteWebOrigin();
    const cookieDomain = this.authService.getCookieDomain();
    const baseOpts = buildAuthCookieOptions({
      isProduction,
      isCrossSiteOrigin,
      cookieDomain,
    });
    const oauthOpts = buildAuthCookieOptions({
      isProduction,
      isCrossSiteOrigin,
      cookieDomain,
      path: '/api/v1/auth',
    });

    res.clearCookie(SESSION_COOKIE, baseOpts);
    res.clearCookie(ACCESS_TOKEN_COOKIE, baseOpts);
    res.clearCookie(REFRESH_TOKEN_COOKIE, baseOpts);
    res.clearCookie(OAUTH_NEW_USER_COOKIE, baseOpts);
    res.clearCookie(OAUTH_STATE_COOKIE, oauthOpts);
    res.clearCookie(OAUTH_LINK_COOKIE, oauthOpts);
  }

  @Public()
  @Get('providers')
  @ResponseMessage('Supported authentication providers retrieved')
  getProviders(): AuthProvidersResponse {
    return {
      email: true,
      google: this.authService.isGoogleConfigured(),
    };
  }

  @Public()
  @Get('google')
  @SkipEnvelope()
  async googleLogin(
    @Query({ schema: googleInitiateQuerySchema }) query: GoogleInitiateQuery,
    @Req() req: ExpressRequest,
    @Res() res: ExpressResponse,
  ): Promise<void> {
    this.rateLimiter.checkAndRecordIp('oauth_init', getClientIp(req));
    const cookies = parseCookies(req.headers.cookie);
    const candidateOrigin = getRequestCandidateOrigin(req, query.origin);
    const resolvedFrontendOrigin = this.authService.resolveAllowedFrontendOrigin(candidateOrigin);

    try {
      const { authorizationUrl, signedStateCookie, frontendOrigin } =
        await this.authService.initiateGoogleOAuth({
          next: query.next,
          frontendOrigin: resolvedFrontendOrigin,
          mode: query.mode,
          rawSessionToken: cookies[SESSION_COOKIE],
        });

      res.cookie(
        OAUTH_STATE_COOKIE,
        signedStateCookie,
        buildAuthCookieOptions({
          isProduction: this.authService.isProductionEnv(),
          isCrossSiteOrigin: this.authService.isCrossSiteWebOrigin(frontendOrigin),
          cookieDomain: this.authService.getCookieDomain(),
          maxAgeMs: 10 * 60 * 1000,
          path: '/api/v1/auth',
        }),
      );
      res.redirect(302, authorizationUrl);
    } catch (err) {
      const errCode =
        err instanceof UnauthorizedException
          ? 'unauthenticated'
          : 'GOOGLE_OAUTH_NOT_CONFIGURED';
      res.redirect(302, `${resolvedFrontendOrigin}/login?error=${encodeURIComponent(errCode)}`);
    }
  }

  @Public()
  @Get('google/callback')
  @SkipEnvelope()
  async googleCallback(
    @Query({ schema: googleCallbackQuerySchema }) query: GoogleCallbackQuery,
    @Req() req: ExpressRequest,
    @Res() res: ExpressResponse,
  ): Promise<void> {
    this.rateLimiter.checkAndRecordIp('oauth_callback', getClientIp(req));
    const fallbackWebUrl = this.authService.getWebUrl();
    const cookies = parseCookies(req.headers.cookie);

    const oauthOpts = buildAuthCookieOptions({
      isProduction: this.authService.isProductionEnv(),
      isCrossSiteOrigin: this.authService.isCrossSiteWebOrigin(),
      cookieDomain: this.authService.getCookieDomain(),
      path: '/api/v1/auth',
    });
    res.clearCookie(OAUTH_STATE_COOKIE, oauthOpts);

    if (query.error) {
      const safeErr =
        query.error === 'access_denied' ? 'google_cancelled' : 'oauth_provider_error';
      res.redirect(302, `${fallbackWebUrl}/login?error=${encodeURIComponent(safeErr)}`);
      return;
    }

    try {
      const outcome = await this.authService.handleGoogleCallback({
        code: query.code,
        state: query.state,
        rawStateCookie: cookies[OAUTH_STATE_COOKIE],
        userAgent: req.headers['user-agent'] ?? null,
        ipAddress: getClientIp(req),
        previousRawSessionToken: cookies[SESSION_COOKIE] ?? null,
      });

      const redirectWebUrl = outcome.frontendOrigin || fallbackWebUrl;

      if (outcome.kind === 'link_required') {
        const linkOpts = buildAuthCookieOptions({
          isProduction: this.authService.isProductionEnv(),
          isCrossSiteOrigin: this.authService.isCrossSiteWebOrigin(redirectWebUrl),
          cookieDomain: this.authService.getCookieDomain(),
          path: '/api/v1/auth',
          maxAgeMs: 10 * 60 * 1000,
        });
        res.cookie(OAUTH_LINK_COOKIE, outcome.signedLinkCookie, linkOpts);
        res.redirect(
          302,
          `${redirectWebUrl}/login?link_required=google&next=${encodeURIComponent(outcome.nextPath)}`,
        );
        return;
      }

      this.writeSessionCookie(
        res,
        outcome.sessionToken,
        outcome.csrfToken,
        outcome.isNewUser,
        redirectWebUrl,
      );
      const exchangeCode = this.authService.createOAuthExchangeCode(
        outcome.sessionToken,
        outcome.isNewUser,
      );
      res.redirect(
        302,
        `${redirectWebUrl}/auth/callback?oauth=google&next=${encodeURIComponent(outcome.nextPath)}#code=${encodeURIComponent(exchangeCode)}`,
      );
    } catch (err) {
      const safeCode = mapOAuthErrorCode(err);
      res.redirect(302, `${fallbackWebUrl}/login?error=${encodeURIComponent(safeCode)}`);
    }
  }

  @Public()
  @Post('google/session')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Google session established')
  async completeGoogleSession(
    @Body() body: { code?: string } | undefined,
    @Req() req: ExpressRequest,
    @Res({ passthrough: true }) res: ExpressResponse,
  ): Promise<AuthSessionResponse & { fallbackSessionToken?: string }> {
    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE]?.trim();
    const exchanged = !cookieToken
      ? this.authService.verifyOAuthExchangeCode(body?.code)
      : null;

    const rawSessionToken = cookieToken || exchanged?.sessionToken;
    const isNewUser = cookieToken
      ? cookies[OAUTH_NEW_USER_COOKIE] === '1'
      : Boolean(exchanged?.isNewUser);

    const result = await this.authService.resolveSessionFromCookie({
      rawSessionToken,
      isNewUser,
    });

    const activeSessionToken = result.rotatedSessionToken ?? rawSessionToken;
    if (result.rotatedSessionToken || (!cookieToken && activeSessionToken)) {
      this.writeSessionCookie(res, activeSessionToken!, result.csrfToken);
    } else {
      res.setHeader('X-CSRF-Token', result.csrfToken);
    }

    res.clearCookie(
      OAUTH_NEW_USER_COOKIE,
      buildAuthCookieOptions({
        isProduction: this.authService.isProductionEnv(),
        isCrossSiteOrigin: this.authService.isCrossSiteWebOrigin(),
        cookieDomain: this.authService.getCookieDomain(),
      }),
    );

    return {
      ...result.authSession,
      ...(!cookieToken && activeSessionToken
        ? { fallbackSessionToken: activeSessionToken }
        : {}),
    };
  }

  @Public()
  @Get('google/link-context')
  @ResponseMessage('Account linking status retrieved')
  getGoogleLinkContext(@Req() req: ExpressRequest): Promise<LinkContextResponse> {
    const cookies = parseCookies(req.headers.cookie);
    return this.authService.getLinkContext(cookies[OAUTH_LINK_COOKIE]);
  }

  @Public()
  @Post('google/link')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Google account verified and linked')
  async linkGoogleAccount(
    @Body({ schema: linkGoogleAccountSchema }) body: LinkGoogleAccountInput,
    @Req() req: ExpressRequest,
    @Res({ passthrough: true }) res: ExpressResponse,
  ): Promise<AuthSessionResponse> {
    this.rateLimiter.checkAndRecordIp('link', getClientIp(req));
    const cookies = parseCookies(req.headers.cookie);

    const result = await this.authService.verifyPasswordAndLinkGoogle({
      rawLinkCookie: cookies[OAUTH_LINK_COOKIE],
      password: body.password,
      userAgent: req.headers['user-agent'] ?? null,
      ipAddress: getClientIp(req),
      previousRawSessionToken: cookies[SESSION_COOKIE] ?? null,
    });

    res.clearCookie(
      OAUTH_LINK_COOKIE,
      buildAuthCookieOptions({
        isProduction: this.authService.isProductionEnv(),
        isCrossSiteOrigin: this.authService.isCrossSiteWebOrigin(),
        cookieDomain: this.authService.getCookieDomain(),
        path: '/api/v1/auth',
      }),
    );
    this.writeSessionCookie(res, result.sessionToken, result.csrfToken);
    return result.authSession;
  }

  @Public()
  @Post('signup')
  @ResponseMessage('Account created and authenticated')
  async signup(
    @Body({ schema: signupSchema }) body: SignupInput,
    @Req() req: ExpressRequest,
    @Res({ passthrough: true }) res: ExpressResponse,
  ): Promise<AuthSessionResponse> {
    this.rateLimiter.checkAndRecordIp('signup', getClientIp(req));
    const cookies = parseCookies(req.headers.cookie);
    const result = await this.authService.signup(body, {
      userAgent: req.headers['user-agent'] ?? null,
      ipAddress: getClientIp(req),
      previousRawSessionToken: cookies[SESSION_COOKIE] ?? null,
    });
    this.writeSessionCookie(res, result.sessionToken, result.csrfToken);
    return result.authSession;
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Signed in successfully')
  async login(
    @Body({ schema: loginSchema }) body: LoginInput,
    @Req() req: ExpressRequest,
    @Res({ passthrough: true }) res: ExpressResponse,
  ): Promise<AuthSessionResponse> {
    this.rateLimiter.checkAndRecordIp('login', getClientIp(req));
    const cookies = parseCookies(req.headers.cookie);
    const result = await this.authService.login(body, {
      userAgent: req.headers['user-agent'] ?? null,
      ipAddress: getClientIp(req),
      previousRawSessionToken: cookies[SESSION_COOKIE] ?? null,
    });
    this.writeSessionCookie(res, result.sessionToken, result.csrfToken);
    return result.authSession;
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Session refreshed successfully')
  async refreshSession(
    @Req() req: ExpressRequest,
    @Res({ passthrough: true }) res: ExpressResponse,
  ): Promise<AuthSessionResponse> {
    this.rateLimiter.checkAndRecordIp('refresh', getClientIp(req));
    const cookies = parseCookies(req.headers.cookie);
    try {
      const result = await this.authService.refreshSessionFromCookie(
        cookies[SESSION_COOKIE],
      );
      this.writeSessionCookie(res, result.sessionToken, result.csrfToken);
      return result.authSession;
    } catch (err) {
      this.clearAllAuthCookies(res);
      throw err;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Signed out successfully')
  async logout(
    @Req() req: ExpressRequest,
    @Res({ passthrough: true }) res: ExpressResponse,
  ): Promise<{ signedOut: true }> {
    this.rateLimiter.checkAndRecordIp('logout', getClientIp(req));
    const authHeader = req.headers.authorization;
    const match = typeof authHeader === 'string' ? authHeader.match(/^Bearer\s+(.+)$/i) : null;
    const cookies = parseCookies(req.headers.cookie);
    const accessToken = match?.[1]?.trim() || cookies[ACCESS_TOKEN_COOKIE]?.trim();

    await this.authService.revokeSession({
      rawSessionToken: cookies[SESSION_COOKIE] || match?.[1]?.trim(),
      accessToken,
    });
    this.clearAllAuthCookies(res);
    return { signedOut: true };
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Signed out from all sessions')
  async logoutAll(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: ExpressResponse,
  ): Promise<{ signedOutAll: true }> {
    await this.authService.revokeAllUserSessions(user.id);
    this.clearAllAuthCookies(res);
    return { signedOutAll: true };
  }

  @Get('csrf')
  @ResponseMessage('CSRF token issued')
  getCsrfToken(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: ExpressResponse,
  ): CsrfTokenResponse {
    const token = req.csrfToken ?? '';
    if (token) {
      res.setHeader('X-CSRF-Token', token);
    }
    return { csrfToken: token };
  }

  @Get('me')
  @ResponseMessage('Authenticated user retrieved successfully')
  async getMe(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: ExpressResponse,
  ): Promise<AuthenticatedUser> {
    if (req.csrfToken) {
      res.setHeader('X-CSRF-Token', req.csrfToken);
    }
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
