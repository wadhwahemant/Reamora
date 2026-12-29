export type CompanionMode = "SILENT" | "BALANCED" | "TALKATIVE";

export type NarratorChattiness = "NONE" | "MEDIUM" | "MORE";

export type SpoilerMode = "STRICT" | "ASK_BEFORE_REVEALING" | "ALLOW_SPOILERS";

export type ThemeMode = "light" | "dark" | "system";

export type UserRole = "USER" | "ADMIN";

export interface User {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  role?: UserRole;
  isDemo?: boolean;
  emailVerified?: boolean;
  authProvider?: string;
  lastLoginAt?: string | null;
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
  narratorChattiness?: NarratorChattiness;
  spoilerMode: SpoilerMode;
  language: string;
  theme: ThemeMode;
  updatedAt: string;
}
