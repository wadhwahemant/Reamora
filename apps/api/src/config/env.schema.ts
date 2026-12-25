import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  WEB_URL: z.string().trim().min(1).default('http://localhost:3000'),

  // PostgreSQL (Supabase)
  DATABASE_URL: z.string().trim().optional(),
  DIRECT_URL: z.string().trim().optional(),

  // Supabase Auth
  SUPABASE_URL: z.string().trim().optional(),
  SUPABASE_ANON_KEY: z.string().trim().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().optional(),
  SUPABASE_JWT_SECRET: z.string().trim().optional(),
  SUPABASE_JWT_AUDIENCE: z.string().trim().default('authenticated'),

  // Cloudflare R2
  R2_ACCOUNT_ID: z.string().trim().optional(),
  R2_ACCESS_KEY_ID: z.string().trim().optional(),
  R2_SECRET_ACCESS_KEY: z.string().trim().optional(),
  R2_BUCKET_NAME: z.string().trim().optional(),
  R2_ENDPOINT: z.string().trim().optional(),
  R2_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(86400).default(900),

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
