import { apiFetch } from "@/lib/api/client";
import { resolveNarratorUuid } from "@/features/narrators/mocks/narrators.mock";
import type { CompanionMode, SpoilerMode, ThemeMode, UserPreferences } from "@/types";
import type { ISettingsService, UpdatePreferencesInput } from "../interfaces/settings.service";

interface ApiPreferencesResponse {
  id: string;
  userId: string;
  narrationSpeed: number;
  narratorId: string | null;
  companionPersonality: string;
  companionMode: CompanionMode;
  companionVoiceEnabled: boolean;
  spoilerMode: "PREVENT" | "ALLOW";
  language: string;
  theme: "LIGHT" | "DARK" | "SYSTEM";
  updatedAt: string;
}

function toFrontendSpoiler(mode: "PREVENT" | "ALLOW"): SpoilerMode {
  return mode === "ALLOW" ? "ALLOW_SPOILERS" : "STRICT";
}

function toBackendSpoiler(mode: SpoilerMode): "PREVENT" | "ALLOW" {
  return mode === "ALLOW_SPOILERS" ? "ALLOW" : "PREVENT";
}

function toFrontendTheme(theme: "LIGHT" | "DARK" | "SYSTEM"): ThemeMode {
  switch (theme) {
    case "DARK":
      return "dark";
    case "SYSTEM":
      return "system";
    default:
      return "light";
  }
}

function toBackendTheme(theme: ThemeMode): "LIGHT" | "DARK" | "SYSTEM" {
  switch (theme) {
    case "dark":
      return "DARK";
    case "system":
      return "SYSTEM";
    default:
      return "LIGHT";
  }
}

function mapApiPrefs(row: ApiPreferencesResponse): UserPreferences {
  return {
    id: row.id,
    userId: row.userId,
    narrationSpeed: row.narrationSpeed,
    narratorId: row.narratorId,
    companionPersonality: row.companionPersonality,
    companionMode: row.companionMode,
    companionVoiceEnabled: row.companionVoiceEnabled,
    spoilerMode: toFrontendSpoiler(row.spoilerMode),
    language: row.language,
    theme: toFrontendTheme(row.theme),
    updatedAt: row.updatedAt,
  };
}

export class SettingsRestService implements ISettingsService {
  async getPreferences(): Promise<UserPreferences> {
    const row = await apiFetch<ApiPreferencesResponse>("/users/preferences");
    return mapApiPrefs(row);
  }

  async updatePreferences(input: UpdatePreferencesInput): Promise<UserPreferences> {
    const payload: Record<string, unknown> = {};

    if (input.narrationSpeed !== undefined) {
      payload.narrationSpeed = input.narrationSpeed;
    }
    if (input.narratorId !== undefined) {
      payload.narratorId = input.narratorId ? resolveNarratorUuid(input.narratorId) : null;
    }
    if (input.companionPersonality !== undefined) {
      payload.companionPersonality = input.companionPersonality;
    }
    if (input.companionMode !== undefined) {
      payload.companionMode = input.companionMode;
    }
    if (input.companionVoiceEnabled !== undefined) {
      payload.companionVoiceEnabled = input.companionVoiceEnabled;
    }
    if (input.spoilerMode !== undefined) {
      payload.spoilerMode = toBackendSpoiler(input.spoilerMode);
    }
    if (input.language !== undefined) {
      payload.language = input.language;
    }
    if (input.theme !== undefined) {
      payload.theme = toBackendTheme(input.theme);
    }

    const row = await apiFetch<ApiPreferencesResponse>("/users/preferences", {
      method: "PATCH",
      body: payload,
    });
    return mapApiPrefs(row);
  }
}
