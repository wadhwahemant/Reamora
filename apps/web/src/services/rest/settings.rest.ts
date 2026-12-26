import { apiFetch } from "@/lib/api/client";
import { isDevPreviewSession } from "@/lib/dev-preview-session";
import { resolveNarratorUuid } from "@/features/narrators/mocks/narrators.mock";
import { useSettingsStore } from "@/stores/settings.store";
import type {
  CompanionMode,
  NarratorChattiness,
  SpoilerMode,
  ThemeMode,
  UserPreferences,
} from "@/types";
import type { ISettingsService, UpdatePreferencesInput } from "../interfaces/settings.service";

interface ApiPreferencesResponse {
  id: string;
  userId: string;
  narrationSpeed: number;
  narratorId: string | null;
  companionPersonality: string;
  companionMode: CompanionMode;
  companionVoiceEnabled: boolean;
  narratorChattiness?: NarratorChattiness;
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
    narratorChattiness: row.narratorChattiness ?? "MEDIUM",
    spoilerMode: toFrontendSpoiler(row.spoilerMode),
    language: row.language,
    theme: toFrontendTheme(row.theme),
    updatedAt: row.updatedAt,
  };
}

export class SettingsRestService implements ISettingsService {
  async getPreferences(): Promise<UserPreferences> {
    if (isDevPreviewSession()) {
      const s = useSettingsStore.getState();
      return {
        id: "preview-prefs",
        userId: "dev-preview",
        narrationSpeed: s.narrationSpeed,
        narratorId: s.defaultNarratorId,
        companionPersonality: s.companionPersonality,
        companionMode: s.companionMode,
        companionVoiceEnabled: s.companionVoiceEnabled,
        narratorChattiness: s.narratorChattiness,
        spoilerMode: "STRICT",
        language: s.language,
        theme: s.theme,
        updatedAt: new Date().toISOString(),
      };
    }
    const row = await apiFetch<ApiPreferencesResponse>("/users/preferences");
    return mapApiPrefs(row);
  }

  async updatePreferences(input: UpdatePreferencesInput): Promise<UserPreferences> {
    if (isDevPreviewSession()) {
      const s = useSettingsStore.getState();
      return {
        id: "preview-prefs",
        userId: "dev-preview",
        narrationSpeed: input.narrationSpeed ?? s.narrationSpeed,
        narratorId: input.narratorId ?? s.defaultNarratorId,
        companionPersonality: input.companionPersonality ?? s.companionPersonality,
        companionMode: input.companionMode ?? s.companionMode,
        companionVoiceEnabled: input.companionVoiceEnabled ?? s.companionVoiceEnabled,
        narratorChattiness: input.narratorChattiness ?? s.narratorChattiness,
        spoilerMode: input.spoilerMode ?? "STRICT",
        language: input.language ?? s.language,
        theme: input.theme ?? s.theme,
        updatedAt: new Date().toISOString(),
      };
    }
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
    if (input.narratorChattiness !== undefined) {
      payload.narratorChattiness = input.narratorChattiness;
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
