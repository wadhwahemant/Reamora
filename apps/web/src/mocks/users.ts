import type { User, UserPreferences } from "@/types";

export const mockUsers: User[] = [
  {
    id: "user-1",
    email: "aarav.sharma@example.com",
    displayName: "Aarav Sharma",
    avatarUrl: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-20T14:30:00.000Z",
  },
];

export const mockUserPreferences: UserPreferences = {
  id: "pref-1",
  userId: "user-1",
  narrationSpeed: 1.0,
  narratorId: "narrator-1",
  companionPersonality: "thoughtful",
  companionMode: "BALANCED",
  companionVoiceEnabled: false,
  spoilerMode: "STRICT",
  language: "en",
  theme: "system",
  updatedAt: "2026-12-20T14:30:00.000Z",
};
