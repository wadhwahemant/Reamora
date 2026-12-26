import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  WEB_URL: z.string().trim().min(1).default('http://localhost:3000'),
  E_COLLECTION_DIR: z.string().trim().optional(),

  // PostgreSQL (Supabase)
  DATABASE_URL: z.string().trim().optional(),
  DIRECT_URL: z.string().trim().optional(),
  REDIS_URL: z.string().trim().optional(),

  // Supabase Auth & Storage (backend-only service role key)
  SUPABASE_URL: z.string().trim().optional(),
  SUPABASE_ANON_KEY: z.string().trim().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().optional(),
  SUPABASE_JWT_SECRET: z.string().trim().optional(),
  SUPABASE_JWT_AUDIENCE: z.string().trim().default('authenticated'),
  SUPABASE_STORAGE_BUCKET: z.string().trim().min(1).default('reamora-storage'),
  // Storage signed URL lifetime
  STORAGE_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(86400).default(900),

  // Google OAuth 2.0 (backend-only secrets; never expose client secret to frontend)
  GOOGLE_CLIENT_ID: z.string().trim().optional(),
  GOOGLE_CLIENT_SECRET: z.string().trim().optional(),
  GOOGLE_CALLBACK_URL: z.string().trim().url().optional(),
  AUTH_COOKIE_SECRET: z.string().trim().optional(),
  ADMIN_EMAILS: z.string().trim().optional(),

  // Sarvam AI (server-side only; never expose to frontend)
  SARVAM_API_KEY: z.string().trim().optional(),
  SARVAM_VOICE_AGENT_API_KEY: z.string().trim().optional(),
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

  // NestJS Observe
  OBSERVE_APP_KEY: z.string().trim().optional(),
  OBSERVE_APP_SECRET: z.string().trim().optional(),
});

export type EnvConfig = z.infer<typeof envSchema>;

/**
 * Validates environment variables at application boot so missing or invalid
 * settings fail early with clear Zod diagnostics.
 */
export function validateEnv(config: Record<string, unknown>): EnvConfig {
  return envSchema.parse(config);
}
