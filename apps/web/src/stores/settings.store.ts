import { create } from "zustand";
import { persist } from "zustand/middleware";
import { resolveNarratorUuid } from "@/features/narrators/mocks/narrators.mock";
import type { CompanionMode, SpoilerMode, ThemeMode, UserPreferences } from "@/types";

function applyThemeToDom(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  const shouldBeDark = theme === "dark" || (theme === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", shouldBeDark);
}

interface SettingsStoreState {
  displayName: string;
  email: string;
  language: string;
  defaultNarratorId: string;
  companionPersonality: string;
  companionMode: CompanionMode;
  companionVoiceEnabled: boolean;
  companionVoiceId: string;
  spoilerMode: SpoilerMode;
  narrationSpeed: number;
  autoContinue: boolean;
  theme: ThemeMode;
  hasCompletedOnboarding: boolean;
  setDisplayName: (name: string) => void;
  setEmail: (email: string) => void;
  setLanguage: (language: string) => void;
  setDefaultNarratorId: (narratorId: string) => void;
  setCompanionPersonality: (personality: string) => void;
  setCompanionMode: (mode: CompanionMode) => void;
  setCompanionVoiceEnabled: (enabled: boolean) => void;
  setCompanionVoiceId: (voiceId: string) => void;
  setSpoilerMode: (mode: SpoilerMode) => void;
  setNarrationSpeed: (speed: number) => void;
  setAutoContinue: (enabled: boolean) => void;
  setTheme: (theme: ThemeMode) => void;
  setHasCompletedOnboarding: (completed: boolean) => void;
  hydrateFromServer: (params: {
    prefs?: UserPreferences | null;
    displayName?: string;
    email?: string;
  }) => void;
}

export const useSettingsStore = create<SettingsStoreState>()(
  persist(
    (set) => ({
      displayName: "Reader",
      email: "",
      language: "en-IN",
      defaultNarratorId: "11110000-0000-4000-8000-000000000001",
      companionPersonality: "Friendly & Curious",
      companionMode: "BALANCED",
      companionVoiceEnabled: true,
      companionVoiceId: "11110000-0000-4000-8000-000000000003",
      spoilerMode: "STRICT",
      narrationSpeed: 1.0,
      autoContinue: true,
      theme: "light",
      hasCompletedOnboarding: false,
      setDisplayName: (displayName) => set({ displayName }),
      setEmail: (email) => set({ email }),
      setLanguage: (language) => set({ language }),
      setDefaultNarratorId: (narratorId) =>
        set({ defaultNarratorId: resolveNarratorUuid(narratorId) }),
      setCompanionPersonality: (companionPersonality) => set({ companionPersonality }),
      setCompanionMode: (companionMode) => set({ companionMode }),
      setCompanionVoiceEnabled: (companionVoiceEnabled) => set({ companionVoiceEnabled }),
      setCompanionVoiceId: (voiceId) =>
        set({ companionVoiceId: resolveNarratorUuid(voiceId) }),
      setSpoilerMode: (spoilerMode) => set({ spoilerMode }),
      setNarrationSpeed: (narrationSpeed) => set({ narrationSpeed }),
      setAutoContinue: (autoContinue) => set({ autoContinue }),
      setTheme: (theme) => {
        applyThemeToDom(theme);
        set({ theme });
      },
      setHasCompletedOnboarding: (hasCompletedOnboarding) =>
        set({ hasCompletedOnboarding }),
      hydrateFromServer: ({ prefs, displayName, email }) =>
        set((state) => {
          const nextTheme = prefs?.theme ?? state.theme;
          applyThemeToDom(nextTheme);
          return {
            ...(displayName ? { displayName } : {}),
            ...(email ? { email } : {}),
            ...(prefs
              ? {
                  language: prefs.language,
                  defaultNarratorId: resolveNarratorUuid(
                    prefs.narratorId ?? state.defaultNarratorId
                  ),
                  companionPersonality: prefs.companionPersonality,
                  companionMode: prefs.companionMode,
                  companionVoiceEnabled: prefs.companionVoiceEnabled,
                  spoilerMode: prefs.spoilerMode,
                  narrationSpeed: prefs.narrationSpeed,
                  theme: prefs.theme,
                }
              : {}),
          };
        }),
    }),
    {
      name: "reamora-settings-v1",
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyThemeToDom(state.theme);
          if (state.defaultNarratorId.startsWith("narrator-")) {
            state.setDefaultNarratorId(resolveNarratorUuid(state.defaultNarratorId));
          }
          if (state.companionVoiceId.startsWith("narrator-")) {
            state.setCompanionVoiceId(resolveNarratorUuid(state.companionVoiceId));
          }
        }
      },
    }
  )
);
