import crypto from 'node:crypto';
import type { CookieOptions } from 'express';

export const OAUTH_STATE_COOKIE = 'reamora_oauth_state';
export const ACCESS_TOKEN_COOKIE = 'reamora_access_token';
export const REFRESH_TOKEN_COOKIE = 'reamora_refresh_token';
export const OAUTH_NEW_USER_COOKIE = 'reamora_oauth_new_user';

export interface SignedOAuthStatePayload {
  state: string;
  codeVerifier: string;
  next: string;
  exp: number;
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }
  const cookies: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }
  return cookies;
}

export function sanitizeRedirectPath(rawNext: string | undefined, fallback = '/home'): string {
  if (!rawNext || typeof rawNext !== 'string') {
    return fallback;
  }
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  return trimmed;
}

export function signOAuthStateCookie(
  payload: SignedOAuthStatePayload,
  secret: string,
): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyOAuthStateCookie(
  rawValue: string | undefined,
  secret: string,
): SignedOAuthStatePayload | null {
  if (!rawValue) return null;
  const parts = rawValue.split('.');
  if (parts.length !== 2) return null;

  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as Partial<SignedOAuthStatePayload>;
    if (
      typeof parsed.state !== 'string' ||
      typeof parsed.codeVerifier !== 'string' ||
      typeof parsed.next !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    return {
      state: parsed.state,
      codeVerifier: parsed.codeVerifier,
      next: sanitizeRedirectPath(parsed.next),
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function buildAuthCookieOptions(params: {
  isProduction: boolean;
  isCrossSiteOrigin?: boolean;
  maxAgeMs?: number;
  path?: string;
}): CookieOptions {
  const sameSite = params.isCrossSiteOrigin ? 'none' : 'lax';
  return {
    httpOnly: true,
    sameSite,
    secure: params.isProduction || Boolean(params.isCrossSiteOrigin),
    path: params.path ?? '/',
    ...(params.maxAgeMs !== undefined ? { maxAge: params.maxAgeMs } : {}),
  };
}
