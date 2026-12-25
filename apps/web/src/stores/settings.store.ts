import { create } from "zustand";
import type { ThemeMode } from "@/types";

interface SettingsStoreState {
  displayName: string;
  email: string;
  language: string;
  defaultNarratorId: string;
  companionPersonality: string;
  companionVoiceId: string;
  narrationSpeed: number;
  autoContinue: boolean;
  theme: ThemeMode;
  setDisplayName: (name: string) => void;
  setLanguage: (language: string) => void;
  setDefaultNarratorId: (narratorId: string) => void;
  setCompanionPersonality: (personality: string) => void;
  setCompanionVoiceId: (voiceId: string) => void;
  setNarrationSpeed: (speed: number) => void;
  setAutoContinue: (enabled: boolean) => void;
  setTheme: (theme: ThemeMode) => void;
}

export const useSettingsStore = create<SettingsStoreState>((set) => ({
  displayName: "Aryan",
  email: "aryan@example.com",
  language: "English",
  defaultNarratorId: "narrator-aarohi",
  companionPersonality: "Friendly & Curious",
  companionVoiceId: "narrator-meera",
  narrationSpeed: 1.0,
  autoContinue: true,
  theme: "light",
  setDisplayName: (displayName) => set({ displayName }),
  setLanguage: (language) => set({ language }),
  setDefaultNarratorId: (defaultNarratorId) => set({ defaultNarratorId }),
  setCompanionPersonality: (companionPersonality) => set({ companionPersonality }),
  setCompanionVoiceId: (companionVoiceId) => set({ companionVoiceId }),
  setNarrationSpeed: (narrationSpeed) => set({ narrationSpeed }),
  setAutoContinue: (autoContinue) => set({ autoContinue }),
  setTheme: (theme) => {
    if (typeof document !== "undefined") {
      const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
      const shouldBeDark = theme === "dark" || (theme === "system" && prefersDark);
      document.documentElement.classList.toggle("dark", shouldBeDark);
    }
    set({ theme });
  },
}));
