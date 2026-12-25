import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { SupabaseVerifiedClaims } from './supabase-jwt.service.js';

export const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(255).optional(),
    avatarUrl: z.url().nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'At least one profile field must be provided.');

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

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
