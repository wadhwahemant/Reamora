import { z } from 'zod';

const optionalTrimmedString = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : undefined));

const optionalUrlString = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : undefined))
  .pipe(z.string().url().optional());

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  WEB_URL: optionalTrimmedString,
  FRONTEND_URL: optionalTrimmedString,
  BACKEND_URL: optionalUrlString,
  E_COLLECTION_DIR: optionalTrimmedString,

  // PostgreSQL (Supabase)
  DATABASE_URL: optionalTrimmedString,
  DIRECT_URL: optionalTrimmedString,
  REDIS_URL: optionalTrimmedString,

  // Supabase Auth & Storage (backend-only service role key)
  SUPABASE_URL: optionalTrimmedString,
  SUPABASE_ANON_KEY: optionalTrimmedString,
  SUPABASE_SERVICE_ROLE_KEY: optionalTrimmedString,
  SUPABASE_JWT_SECRET: optionalTrimmedString,
  SUPABASE_JWT_AUDIENCE: z.string().trim().default('authenticated'),
  SUPABASE_STORAGE_BUCKET: z.string().trim().min(1).default('reamora-storage'),
  STORAGE_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(86400).default(900),

  // Google OAuth 2.0 & Server Sessions (backend-only secrets; never expose to frontend)
  GOOGLE_CLIENT_ID: optionalTrimmedString,
  GOOGLE_CLIENT_SECRET: optionalTrimmedString,
  GOOGLE_CALLBACK_URL: optionalUrlString,
  SESSION_SECRET: optionalTrimmedString,
  AUTH_COOKIE_SECRET: optionalTrimmedString,
  COOKIE_DOMAIN: optionalTrimmedString,
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(14),
  SESSION_IDLE_HOURS: z.coerce.number().int().min(1).max(720).default(168),
  ADMIN_EMAILS: optionalTrimmedString,

  // Sarvam AI (server-side only; never expose to frontend)
  SARVAM_API_KEY: optionalTrimmedString,
  SARVAM_VOICE_AGENT_API_KEY: optionalTrimmedString,
  SARVAM_BASE_URL: z.string().trim().url().default('https://api.sarvam.ai'),
  SARVAM_VOICE_AGENT_BASE_URL: z.string().trim().url().default('https://apps.sarvam.ai/api'),
  SARVAM_LLM_MODEL: z.string().trim().min(1).default('sarvam-105b'),
  SARVAM_TTS_MODEL: z.string().trim().min(1).default('bulbul:v4-flash'),
  SARVAM_EMBEDDING_MODEL: z.string().trim().min(1).default('embeddinggemma-2'),
  SARVAM_STT_MODEL: z.string().trim().min(1).default('saaras:v4'),
  SARVAM_DICTATE_MODEL: z.string().trim().min(1).default('saaras:v3'),
  SARVAM_TRANSLATE_MODEL: z.string().trim().min(1).default('mayura:v1'),
  SARVAM_PRISM_MODEL: z.string().trim().min(1).default('sarvam-prism'),
  SARVAM_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(45000),
  SPEECH_MAX_AUDIO_BYTES: z.coerce.number().int().min(1024).max(26214400).default(26214400),
  SPEECH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).max(1000).default(20),
  SPEECH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(3600000).default(60000),

  // Google Gemini Image Generation (Visual Reader — server-side only)
  GEMINI_API_KEY: optionalTrimmedString,
  GEMINI_BASE_URL: z.string().trim().url().default('https://generativelanguage.googleapis.com/v1beta'),
  GEMINI_IMAGE_MODEL: z.string().trim().min(1).default('gemini-nano-banana-3'),
  GEMINI_IMAGE_FALLBACK_MODELS: z
    .string()
    .trim()
    .default('gemini-nano-banana-2.1,gemini-3.1-flash-image'),
  GEMINI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(5000).max(180000).default(90000),
  CLOUDFLARE_ACCOUNT_ID: optionalTrimmedString,
  CLOUDFLARE_API_TOKEN: optionalTrimmedString,
  CLOUDFLARE_IMAGE_MODEL: z.string().trim().min(1).default('@cf/black-forest-labs/flux-1-schnell'),
  VISUAL_READER_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).max(500).default(15),
  VISUAL_READER_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(3600000).default(60000),
  VISUAL_READER_MAX_DAILY_IMAGES_PER_USER: z.coerce.number().int().min(1).max(500).default(40),
  VISUAL_READER_MAX_CHARACTER_REFS_PER_CHAPTER: z.coerce.number().int().min(1).max(6).default(3),

  // NestJS Observe
  OBSERVE_APP_KEY: optionalTrimmedString,
  OBSERVE_APP_SECRET: optionalTrimmedString,
});

export type EnvConfig = z.infer<typeof envSchema>;

function isLocalHostname(urlValue: string): boolean {
  try {
    const host = new URL(urlValue).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0';
  } catch {
    return false;
  }
}

function validateOriginList(
  envKey: string,
  rawOrigins: string | undefined,
  isProduction: boolean,
  errors: string[],
): void {
  if (!rawOrigins) return;

  const origins = rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    errors.push(`${envKey} must include at least one allowed origin.`);
    return;
  }

  for (const origin of origins) {
    if (origin === '*') {
      errors.push(`${envKey} cannot contain wildcard "*" when credentialed cookies are enabled.`);
      continue;
    }
    try {
      const parsedOrigin = new URL(origin);
      if (isProduction && parsedOrigin.protocol !== 'https:') {
        errors.push(`Production ${envKey} origin "${origin}" must use HTTPS.`);
      }
      if (isProduction && isLocalHostname(origin)) {
        errors.push(`Production ${envKey} origin "${origin}" cannot point to localhost.`);
      }
    } catch {
      errors.push(`Invalid ${envKey} origin: "${origin}".`);
    }
  }
}

/**
 * Validates environment variables at application boot so missing or insecure
 * authentication/session settings fail early with clear diagnostics.
 */
export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const parsed = envSchema.parse(config);

  const normalizedFrontend = parsed.FRONTEND_URL ?? parsed.WEB_URL ?? 'http://localhost:3000';
  const normalizedSessionSecret = parsed.SESSION_SECRET ?? parsed.AUTH_COOKIE_SECRET;

  const result: EnvConfig = {
    ...parsed,
    WEB_URL: parsed.WEB_URL ?? normalizedFrontend,
    FRONTEND_URL: normalizedFrontend,
    SESSION_SECRET: normalizedSessionSecret,
    AUTH_COOKIE_SECRET: normalizedSessionSecret,
  };

  if (parsed.NODE_ENV === 'test') {
    return result;
  }

  const errors: string[] = [];
  const isProduction = parsed.NODE_ENV === 'production';

  if (!result.DATABASE_URL) {
    errors.push('DATABASE_URL is required for user and server-managed session persistence.');
  }

  if (isProduction) {
    if (!result.GOOGLE_CLIENT_ID) {
      errors.push('GOOGLE_CLIENT_ID is required for Google OAuth 2.0 authentication.');
    }

    if (!result.GOOGLE_CLIENT_SECRET) {
      errors.push('GOOGLE_CLIENT_SECRET is required for Google OAuth 2.0 authentication.');
    }

    if (!normalizedSessionSecret) {
      errors.push(
        'SESSION_SECRET (or AUTH_COOKIE_SECRET) is required to sign OAuth state and session cookies.',
      );
    }
  } else {
    if (Boolean(result.GOOGLE_CLIENT_ID) !== Boolean(result.GOOGLE_CLIENT_SECRET)) {
      errors.push(
        'Both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set together when Google OAuth is enabled.',
      );
    }
  }

  if (normalizedSessionSecret && normalizedSessionSecret.length < 32) {
    errors.push(
      'SESSION_SECRET (or AUTH_COOKIE_SECRET) must be at least 32 characters long.',
    );
  }

  validateOriginList('FRONTEND_URL', normalizedFrontend, isProduction, errors);
  if (parsed.WEB_URL && parsed.WEB_URL !== normalizedFrontend) {
    validateOriginList('WEB_URL', parsed.WEB_URL, isProduction, errors);
  }

  if (result.COOKIE_DOMAIN) {
    if (
      result.COOKIE_DOMAIN.includes('://') ||
      result.COOKIE_DOMAIN.includes('/') ||
      result.COOKIE_DOMAIN.includes(':') ||
      result.COOKIE_DOMAIN.includes('*') ||
      /\s/.test(result.COOKIE_DOMAIN)
    ) {
      errors.push(
        'COOKIE_DOMAIN must be a hostname or root domain (e.g. ".yourdomain.com") without protocol, port, path, or wildcard.',
      );
    } else if (isProduction && result.COOKIE_DOMAIN.toLowerCase().includes('localhost')) {
      errors.push('COOKIE_DOMAIN cannot target localhost in production.');
    }
  }

  if (isProduction) {
    if (!result.GOOGLE_CALLBACK_URL) {
      errors.push(
        'GOOGLE_CALLBACK_URL is required in production (e.g. https://api.yourdomain.com/api/v1/auth/google/callback).',
      );
    } else {
      if (!result.GOOGLE_CALLBACK_URL.startsWith('https://')) {
        errors.push('GOOGLE_CALLBACK_URL must use HTTPS in production.');
      }
      if (isLocalHostname(result.GOOGLE_CALLBACK_URL)) {
        errors.push('GOOGLE_CALLBACK_URL cannot use localhost in production.');
      }
    }

    if (result.BACKEND_URL) {
      if (!result.BACKEND_URL.startsWith('https://')) {
        errors.push('BACKEND_URL must use HTTPS in production.');
      }
      if (isLocalHostname(result.BACKEND_URL)) {
        errors.push('BACKEND_URL cannot use localhost in production.');
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `Invalid Reamora API environment configuration:\n - ${errors.join('\n - ')}`,
    );
  }

  return result;
}
