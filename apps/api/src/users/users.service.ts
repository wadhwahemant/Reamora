import { Injectable, NotFoundException } from '@nestjs/common';
import type { UserPreference } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  UpdatePreferencesInput,
  UserPreferencesResponse,
} from './users.schemas.js';

function toPreferencesResponse(row: UserPreference): UserPreferencesResponse {
  return {
    id: row.id,
    userId: row.userId,
    narrationSpeed: Number(row.narrationSpeed),
    narratorId: row.narratorId,
    companionPersonality: row.companionPersonality,
    companionMode: row.companionMode,
    companionVoiceEnabled: row.companionVoiceEnabled,
    narratorChattiness: row.narratorChattiness ?? 'MEDIUM',
    spoilerMode: row.spoilerMode,
    language: row.language,
    theme: row.theme,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getPreferences(userId: string): Promise<UserPreferencesResponse> {
    this.prisma.ensureConfigured();

    const prefs = await this.prisma.userPreference.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });

    return toPreferencesResponse(prefs);
  }

  async updatePreferences(
    userId: string,
    input: UpdatePreferencesInput,
  ): Promise<UserPreferencesResponse> {
    this.prisma.ensureConfigured();

    if (input.narratorId) {
      const narrator = await this.prisma.narrator.findUnique({
        where: { id: input.narratorId },
        select: { id: true },
      });
      if (!narrator) {
        throw new NotFoundException({
          code: 'NARRATOR_NOT_FOUND',
          message: 'Selected narrator was not found.',
        });
      }
    }

    const data = {
      ...(input.narrationSpeed !== undefined ? { narrationSpeed: input.narrationSpeed } : {}),
      ...(input.narratorId !== undefined ? { narratorId: input.narratorId } : {}),
      ...(input.companionPersonality !== undefined
        ? { companionPersonality: input.companionPersonality }
        : {}),
      ...(input.companionMode !== undefined ? { companionMode: input.companionMode } : {}),
      ...(input.companionVoiceEnabled !== undefined
        ? { companionVoiceEnabled: input.companionVoiceEnabled }
        : {}),
      ...(input.narratorChattiness !== undefined
        ? { narratorChattiness: input.narratorChattiness }
        : {}),
      ...(input.spoilerMode !== undefined ? { spoilerMode: input.spoilerMode } : {}),
      ...(input.language !== undefined ? { language: input.language } : {}),
      ...(input.theme !== undefined ? { theme: input.theme } : {}),
    };

    const prefs = await this.prisma.userPreference.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });

    return toPreferencesResponse(prefs);
  }
}
