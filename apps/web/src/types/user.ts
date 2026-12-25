export type CompanionMode = "SILENT" | "BALANCED" | "TALKATIVE";

export type SpoilerMode = "STRICT" | "ASK_BEFORE_REVEALING" | "ALLOW_SPOILERS";

export type ThemeMode = "light" | "dark" | "system";

export interface User {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferences {
  id: string;
  userId: string;
  narrationSpeed: number;
  narratorId: string | null;
  companionPersonality: string;
  companionMode: CompanionMode;
  companionVoiceEnabled: boolean;
  spoilerMode: SpoilerMode;
  language: string;
  theme: ThemeMode;
  updatedAt: string;
}
