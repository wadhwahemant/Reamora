import crypto from 'node:crypto';
import type { CookieOptions } from 'express';

export const SESSION_COOKIE = 'reamora_sid';
export const CSRF_HEADER = 'x-csrf-token';
export const OAUTH_STATE_COOKIE = 'reamora_oauth_state';
export const OAUTH_LINK_COOKIE = 'reamora_oauth_link';

// Legacy cookie names cleared during logout for smooth session upgrades
export const ACCESS_TOKEN_COOKIE = 'reamora_access_token';
export const REFRESH_TOKEN_COOKIE = 'reamora_refresh_token';
export const OAUTH_NEW_USER_COOKIE = 'reamora_oauth_new_user';

export interface SignedOAuthStatePayload {
  txId?: string;
  state: string;
  codeVerifier: string;
  nonce?: string;
  next: string;
  frontendOrigin?: string;
  mode?: 'login' | 'signup' | 'link';
  linkingUserId?: string;
  exp: number;
}

export interface SignedLinkChallengeCookie {
  challengeId: string;
  exp: number;
}

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export function constantTimeStringEquals(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  if (aBuf.length !== bBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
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

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function sanitizeRedirectPath(rawNext: string | undefined, fallback = '/home'): string {
  if (!rawNext || typeof rawNext !== 'string') {
    return fallback;
  }

  const trimmed = rawNext.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    hasControlChars(trimmed)
  ) {
    return fallback;
  }

  try {
    const decoded = decodeURIComponent(trimmed);
    if (
      !decoded.startsWith('/') ||
      decoded.startsWith('//') ||
      decoded.includes('\\') ||
      hasControlChars(decoded)
    ) {
      return fallback;
    }
  } catch {
    return fallback;
  }

  // Never allow auth redirect loops back to /login or /signup
  const pathOnly = trimmed.split('?')[0]?.split('#')[0] ?? trimmed;
  if (pathOnly === '/login' || pathOnly === '/signup' || pathOnly === '/auth/callback') {
    return fallback;
  }

  return trimmed;
}

export function signCookiePayload<T extends object>(payload: T, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyCookiePayload<T extends { exp: number }>(
  rawValue: string | undefined,
  secret: string,
): T | null {
  if (!rawValue) return null;
  const parts = rawValue.split('.');
  if (parts.length !== 2) return null;

  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  if (!constantTimeStringEquals(sig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as Partial<T>;
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return parsed as T;
  } catch {
    return null;
  }
}

export function signOAuthStateCookie(
  payload: SignedOAuthStatePayload,
  secret: string,
): string {
  return signCookiePayload(payload, secret);
}

export function verifyOAuthStateCookie(
  rawValue: string | undefined,
  secret: string,
): SignedOAuthStatePayload | null {
  const parsed = verifyCookiePayload<SignedOAuthStatePayload>(rawValue, secret);
  if (
    !parsed ||
    typeof parsed.state !== 'string' ||
    typeof parsed.codeVerifier !== 'string' ||
    typeof parsed.next !== 'string' ||
    typeof parsed.exp !== 'number'
  ) {
    return null;
  }

  return {
    ...(typeof parsed.txId === 'string' ? { txId: parsed.txId } : {}),
    state: parsed.state,
    codeVerifier: parsed.codeVerifier,
    ...(typeof parsed.nonce === 'string' ? { nonce: parsed.nonce } : {}),
    next: sanitizeRedirectPath(parsed.next),
    ...(typeof parsed.frontendOrigin === 'string'
      ? { frontendOrigin: parsed.frontendOrigin }
      : {}),
    ...(parsed.mode === 'login' || parsed.mode === 'signup' || parsed.mode === 'link'
      ? { mode: parsed.mode }
      : {}),
    ...(typeof parsed.linkingUserId === 'string'
      ? { linkingUserId: parsed.linkingUserId }
      : {}),
    exp: parsed.exp,
  };
}

export function buildAuthCookieOptions(params: {
  isProduction: boolean;
  isCrossSiteOrigin?: boolean;
  cookieDomain?: string;
  maxAgeMs?: number;
  path?: string;
}): CookieOptions {
  const normalizedDomain = params.cookieDomain?.trim() || undefined;
  const sameSite =
    normalizedDomain ? 'lax' : params.isCrossSiteOrigin ? 'none' : 'lax';
  const secure =
    params.isProduction || (sameSite === 'none' && Boolean(params.isCrossSiteOrigin));

  return {
    httpOnly: true,
    sameSite,
    secure,
    path: params.path ?? '/',
    ...(normalizedDomain ? { domain: normalizedDomain } : {}),
    ...(params.maxAgeMs !== undefined ? { maxAge: params.maxAgeMs } : {}),
  };
}
