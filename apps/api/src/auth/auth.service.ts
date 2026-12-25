import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import type { EnvConfig } from '../config/env.schema.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthRateLimiterService } from './auth-rate-limiter.service.js';
import type { SupabaseVerifiedClaims } from './supabase-jwt.service.js';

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

export interface AuthSessionResponse {
  user: AuthenticatedUser;
  session: {
    accessToken: string;
    refreshToken: string;
    expiresAt: number | null;
  };
}

@Injectable()
export class AuthService {
  private adminClient: SupabaseClient | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly rateLimiter: AuthRateLimiterService,
  ) {}

  private getSupabaseConfig(): {
    url: string;
    anonKey: string;
    serviceRoleKey: string;
  } {
    const url = this.configService.get('SUPABASE_URL', { infer: true })?.trim();
    const anonKey = this.configService.get('SUPABASE_ANON_KEY', { infer: true })?.trim();
    const serviceRoleKey = this.configService
      .get('SUPABASE_SERVICE_ROLE_KEY', { infer: true })
      ?.trim();

    if (!url || !anonKey || !serviceRoleKey) {
      throw new ServiceUnavailableException({
        code: 'SUPABASE_AUTH_NOT_CONFIGURED',
        message: 'Supabase URL, anon key, or service role key is missing on the API server.',
      });
    }

    return { url, anonKey, serviceRoleKey };
  }

  private getAdminClient(): SupabaseClient {
    const { url, serviceRoleKey } = this.getSupabaseConfig();
    if (!this.adminClient) {
      this.adminClient = createClient(url, serviceRoleKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });
    }
    return this.adminClient;
  }

  private createEphemeralAuthClient(): SupabaseClient {
    const { url, anonKey } = this.getSupabaseConfig();
    return createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  /**
   * Creates a confirmed Supabase Auth user via backend Admin API without consuming
   * Supabase's strict built-in SMTP quota, then issues a live session.
   */
  async signup(input: SignupInput): Promise<AuthSessionResponse> {
    const normalizedEmail = input.email.trim().toLowerCase();
    this.rateLimiter.checkAndRecord('signup', normalizedEmail);

    const admin = this.getAdminClient();
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: normalizedEmail,
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: input.displayName.trim(),
        display_name: input.displayName.trim(),
      },
    });

    if (createError) {
      const msg = createError.message.toLowerCase();
      if (msg.includes('already') || msg.includes('exists') || msg.includes('registered')) {
        throw new ConflictException({
          code: 'EMAIL_ALREADY_EXISTS',
          message: 'An account with this email already exists. Please sign in.',
        });
      }
      throw new BadRequestException({
        code: 'SIGNUP_FAILED',
        message: createError.message || 'Could not create user account.',
      });
    }

    if (!created.user) {
      throw new BadRequestException({
        code: 'SIGNUP_FAILED',
        message: 'Supabase did not return the created user record.',
      });
    }

    const authClient = this.createEphemeralAuthClient();
    const { data: signedIn, error: signInError } = await authClient.auth.signInWithPassword({
      email: normalizedEmail,
      password: input.password,
    });

    if (signInError || !signedIn.session || !signedIn.user) {
      throw new UnauthorizedException({
        code: 'SIGNIN_AFTER_SIGNUP_FAILED',
        message:
          signInError?.message || 'Account created, but session initialization failed. Try signing in.',
      });
    }

    const appUser = await this.ensureUserFromClaims({
      sub: signedIn.user.id,
      email: signedIn.user.email ?? normalizedEmail,
      displayName: input.displayName.trim(),
      avatarUrl: null,
    });

    this.rateLimiter.clearForEmail('signup', normalizedEmail);

    return {
      user: appUser,
      session: {
        accessToken: signedIn.session.access_token,
        refreshToken: signedIn.session.refresh_token,
        expiresAt: signedIn.session.expires_at ?? null,
      },
    };
  }

  /**
   * Signs an existing user in via Supabase Auth with per-email sliding-window throttling
   * (max 2 minute cooldown on repeated attempts for the same email; never affects new emails).
   */
  async login(input: LoginInput): Promise<AuthSessionResponse> {
    const normalizedEmail = input.email.trim().toLowerCase();
    this.rateLimiter.checkAndRecord('login', normalizedEmail);

    const authClient = this.createEphemeralAuthClient();
    const { data, error } = await authClient.auth.signInWithPassword({
      email: normalizedEmail,
      password: input.password,
    });

    if (error || !data.session || !data.user) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: error?.message || 'Invalid email or password.',
      });
    }

    const metadata = (data.user.user_metadata ?? {}) as {
      display_name?: string;
      full_name?: string;
      name?: string;
      avatar_url?: string | null;
    };
    const displayName =
      metadata.display_name ||
      metadata.full_name ||
      metadata.name ||
      normalizedEmail.split('@')[0] ||
      'Reader';

    const appUser = await this.ensureUserFromClaims({
      sub: data.user.id,
      email: data.user.email ?? normalizedEmail,
      displayName,
      avatarUrl: metadata.avatar_url ?? null,
    });

    return {
      user: appUser,
      session: {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at ?? null,
      },
    };
  }

  /**
   * Ensures an application user row exists for a verified Supabase Auth UUID.
   */
  async ensureUserFromClaims(claims: SupabaseVerifiedClaims): Promise<AuthenticatedUser> {
    if (!this.prisma.isDatabaseConfigured()) {
      return {
        id: claims.sub,
        email: claims.email,
        displayName: claims.displayName,
        avatarUrl: claims.avatarUrl,
      };
    }

    const user = await this.prisma.user.upsert({
      where: { id: claims.sub },
      create: {
        id: claims.sub,
        email: claims.email,
        displayName: claims.displayName,
        avatarUrl: claims.avatarUrl,
      },
      update: {},
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
      },
    });

    return user;
  }

  async getCurrentProfile(currentUser: AuthenticatedUser): Promise<AuthenticatedUser> {
    if (!this.prisma.isDatabaseConfigured()) {
      return currentUser;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: currentUser.id },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
      },
    });

    return user ?? currentUser;
  }

  async updateCurrentProfile(
    userId: string,
    input: UpdateProfileInput,
  ): Promise<AuthenticatedUser> {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarUrl: true,
      },
    });
  }
}
