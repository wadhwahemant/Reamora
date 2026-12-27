import { z } from 'zod';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';

export const signupSchema = z.object({
  displayName: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  password: z.string().min(6).max(128),
});

export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(6).max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(255).optional(),
    avatarUrl: z.url().nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'At least one profile field must be provided.');

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const googleInitiateQuerySchema = z.object({
  next: z.string().trim().max(500).optional(),
  mode: z.enum(['login', 'signup', 'link']).default('login'),
  origin: z.string().trim().max(500).optional(),
});

export type GoogleInitiateQuery = z.infer<typeof googleInitiateQuerySchema>;

export const googleCallbackQuerySchema = z.object({
  code: z.string().trim().max(2048).optional(),
  state: z.string().trim().max(512).optional(),
  error: z.string().trim().max(128).optional(),
  error_description: z.string().trim().max(2048).optional(),
});

export type GoogleCallbackQuery = z.infer<typeof googleCallbackQuerySchema>;

export const linkGoogleAccountSchema = z.object({
  password: z.string().min(6).max(128),
});

export type LinkGoogleAccountInput = z.infer<typeof linkGoogleAccountSchema>;

export interface GoogleVerifiedProfile {
  googleId: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  pictureUrl: string | null;
}

export interface AuthSessionResponse {
  user: AuthenticatedUser;
  session: {
    expiresAt: string | null;
  };
  isNewUser?: boolean;
}

export interface AuthProvidersResponse {
  email: boolean;
  google: boolean;
}

export interface CsrfTokenResponse {
  csrfToken: string;
}

export interface LinkContextResponse {
  required: boolean;
  provider: 'google';
  emailHint: string | null;
  expiresAt: string | null;
}
