import { create } from "zustand";
import { persist } from "zustand/middleware";
import { resolveNarratorUuid } from "@/features/narrators/mocks/narrators.mock";
import {
  DEFAULT_READER_APPEARANCE,
  type ReaderAppearanceSettings,
} from "@/features/player/config/reader-appearance";
import {
  type ContentFilterPreferences,
  DEFAULT_CONTENT_FILTER_PREFERENCES,
  type SkipSectionCategory,
} from "@/features/player/utils/content-filtering";
import type {
  CompanionMode,
  NarratorChattiness,
  SpoilerMode,
  ThemeMode,
  UserPreferences,
} from "@/types";

let themeTransitionTimer: ReturnType<typeof setTimeout> | null = null;

export function resolveEffectiveTheme(theme: ThemeMode): "light" | "dark" {
  if (theme === "dark") return "dark";
  if (theme === "light") return "light";
  if (typeof window === "undefined") return "light";
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  return prefersDark ? "dark" : "light";
}

export function applyThemeToDom(theme: ThemeMode, animate = false): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const effective = resolveEffectiveTheme(theme);

  if (animate) {
    root.classList.add("theme-transitioning");
    if (themeTransitionTimer) {
      clearTimeout(themeTransitionTimer);
    }
    themeTransitionTimer = setTimeout(() => {
      root.classList.remove("theme-transitioning");
      themeTransitionTimer = null;
    }, 260);
  }

  root.classList.toggle("dark", effective === "dark");
  root.style.colorScheme = effective;
}

export const DEFAULT_NARRATOR_ID = "11110000-0000-4000-8000-000000000001";
export const DEFAULT_NARRATION_SPEED = 1.0;
export const DEFAULT_VOLUME = 0.7;

export interface SavedPreferencesSnapshot {
  narratorId?: string;
  narrationSpeed?: number;
  volume?: number;
  readerAppearance?: ReaderAppearanceSettings;
}

interface SettingsStoreState {
  displayName: string;
  email: string;
  language: string;
  preferredReadingLanguage: string;
  preferredNarrationLanguage: string;
  defaultTranslationLanguage: string;
  translationRecommendationsEnabled: boolean;
  defaultNarratorId: string;
  companionPersonality: string;
  companionMode: CompanionMode;
  companionVoiceEnabled: boolean;
  companionVoiceId: string;
  narratorChattiness: NarratorChattiness;
  spoilerMode: SpoilerMode;
  narrationSpeed: number;
  volume: number;
  isMuted: boolean;
  lastNonZeroVolume: number;
  autoContinue: boolean;
  theme: ThemeMode;
  hasExplicitTheme: boolean;
  hasCompletedOnboarding: boolean;
  readerAppearance: ReaderAppearanceSettings;
  readerAppearanceByUser: Record<string, ReaderAppearanceSettings>;
  savedPreferencesSnapshot: SavedPreferencesSnapshot | null;
  contentFilterPreferences: ContentFilterPreferences;
  setDisplayName: (name: string) => void;
  setEmail: (email: string) => void;
  setLanguage: (language: string) => void;
  setPreferredReadingLanguage: (language: string) => void;
  setPreferredNarrationLanguage: (language: string) => void;
  setDefaultTranslationLanguage: (language: string) => void;
  setTranslationRecommendationsEnabled: (enabled: boolean) => void;
  setDefaultNarratorId: (narratorId: string) => void;
  setCompanionPersonality: (personality: string) => void;
  setCompanionMode: (mode: CompanionMode) => void;
  setCompanionVoiceEnabled: (enabled: boolean) => void;
  setCompanionVoiceId: (voiceId: string) => void;
  setNarratorChattiness: (chattiness: NarratorChattiness) => void;
  setSpoilerMode: (mode: SpoilerMode) => void;
  setNarrationSpeed: (speed: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  setAutoContinue: (enabled: boolean) => void;
  setTheme: (theme: ThemeMode) => void;
  setHasCompletedOnboarding: (completed: boolean) => void;
  setReaderAppearance: (
    patch: Partial<ReaderAppearanceSettings>,
    userId?: string | null
  ) => void;
  resetReaderAppearance: (userId?: string | null) => void;
  syncReaderAppearanceForUser: (userId?: string | null) => void;
  setContentFilterPreferences: (patch: Partial<ContentFilterPreferences>) => void;
  setContentFilterCategory: (
    category: Exclude<SkipSectionCategory, "main">,
    enabled: boolean
  ) => void;
  resetContentFilterPreferences: () => void;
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
      preferredReadingLanguage: "en-IN",
      preferredNarrationLanguage: "en-IN",
      defaultTranslationLanguage: "hi-IN",
      translationRecommendationsEnabled: true,
      defaultNarratorId: DEFAULT_NARRATOR_ID,
      companionPersonality: "Friendly & Curious",
      companionMode: "BALANCED",
      companionVoiceEnabled: true,
      companionVoiceId: "11110000-0000-4000-8000-000000000003",
      narratorChattiness: "MEDIUM",
      spoilerMode: "STRICT",
      narrationSpeed: DEFAULT_NARRATION_SPEED,
      volume: DEFAULT_VOLUME,
      isMuted: false,
      lastNonZeroVolume: DEFAULT_VOLUME,
      autoContinue: true,
      theme: "dark",
      hasExplicitTheme: false,
      hasCompletedOnboarding: false,
      readerAppearance: DEFAULT_READER_APPEARANCE,
      readerAppearanceByUser: {},
      savedPreferencesSnapshot: null,
      contentFilterPreferences: DEFAULT_CONTENT_FILTER_PREFERENCES,
      setDisplayName: (displayName) => set({ displayName }),
      setEmail: (email) => set({ email }),
      setLanguage: (language) => set({ language }),
      setPreferredReadingLanguage: (preferredReadingLanguage) =>
        set({ preferredReadingLanguage }),
      setPreferredNarrationLanguage: (preferredNarrationLanguage) =>
        set({ preferredNarrationLanguage }),
      setDefaultTranslationLanguage: (defaultTranslationLanguage) =>
        set({ defaultTranslationLanguage }),
      setTranslationRecommendationsEnabled: (translationRecommendationsEnabled) =>
        set({ translationRecommendationsEnabled }),
      setDefaultNarratorId: (narratorId) =>
        set({ defaultNarratorId: resolveNarratorUuid(narratorId) }),
      setCompanionPersonality: (companionPersonality) => set({ companionPersonality }),
      setCompanionMode: (companionMode) => set({ companionMode }),
      setCompanionVoiceEnabled: (companionVoiceEnabled) => set({ companionVoiceEnabled }),
      setCompanionVoiceId: (voiceId) =>
        set({ companionVoiceId: resolveNarratorUuid(voiceId) }),
      setNarratorChattiness: (narratorChattiness) => set({ narratorChattiness }),
      setSpoilerMode: (spoilerMode) => set({ spoilerMode }),
      setNarrationSpeed: (narrationSpeed) => set({ narrationSpeed }),
      setVolume: (nextVolume) =>
        set((state) => {
          if (!Number.isFinite(nextVolume)) return state;
          const clamped = Math.min(1, Math.max(0, nextVolume));
          return {
            volume: clamped,
            isMuted: clamped === 0,
            lastNonZeroVolume: clamped > 0 ? clamped : state.lastNonZeroVolume,
          };
        }),
      toggleMute: () =>
        set((state) => {
          if (state.isMuted || state.volume === 0) {
            const restored = state.lastNonZeroVolume > 0 ? state.lastNonZeroVolume : 0.7;
            return { isMuted: false, volume: restored };
          }
          return {
            isMuted: true,
            lastNonZeroVolume: state.volume > 0 ? state.volume : state.lastNonZeroVolume,
          };
        }),
      setAutoContinue: (autoContinue) => set({ autoContinue }),
      setTheme: (theme) => {
        applyThemeToDom(theme, true);
        set({ theme, hasExplicitTheme: true });
      },
      setHasCompletedOnboarding: (hasCompletedOnboarding) =>
        set({ hasCompletedOnboarding }),
      setReaderAppearance: (patch, userId) =>
        set((state) => {
          const next: ReaderAppearanceSettings = {
            ...state.readerAppearance,
            ...patch,
          };
          const key = userId?.trim();
          return {
            readerAppearance: next,
            ...(key
              ? {
                  readerAppearanceByUser: {
                    ...state.readerAppearanceByUser,
                    [key]: next,
                  },
                }
              : {}),
          };
        }),
      resetReaderAppearance: (userId) =>
        set((state) => {
          const key = userId?.trim();
          return {
            readerAppearance: { ...DEFAULT_READER_APPEARANCE },
            ...(key
              ? {
                  readerAppearanceByUser: {
                    ...state.readerAppearanceByUser,
                    [key]: { ...DEFAULT_READER_APPEARANCE },
                  },
                }
              : {}),
          };
        }),
      syncReaderAppearanceForUser: (userId) =>
        set((state) => {
          const key = userId?.trim();
          if (!key) return state;
          const saved = state.readerAppearanceByUser[key];
          return saved
            ? { readerAppearance: saved }
            : {
                readerAppearance: { ...DEFAULT_READER_APPEARANCE },
                readerAppearanceByUser: {
                  ...state.readerAppearanceByUser,
                  [key]: { ...DEFAULT_READER_APPEARANCE },
                },
              };
        }),
      setContentFilterPreferences: (patch) =>
        set((state) => ({
          contentFilterPreferences: {
            ...state.contentFilterPreferences,
            ...patch,
            categories: {
              ...state.contentFilterPreferences.categories,
              ...(patch.categories ?? {}),
            },
          },
        })),
      setContentFilterCategory: (category, enabled) =>
        set((state) => ({
          contentFilterPreferences: {
            ...state.contentFilterPreferences,
            categories: {
              ...state.contentFilterPreferences.categories,
              [category]: enabled,
            },
          },
        })),
      resetContentFilterPreferences: () =>
        set({ contentFilterPreferences: DEFAULT_CONTENT_FILTER_PREFERENCES }),
      hydrateFromServer: ({ prefs, displayName, email }) =>
        set((state) => {
          const nextTheme =
            state.hasExplicitTheme || !prefs?.theme ? state.theme : prefs.theme;
          applyThemeToDom(nextTheme, false);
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
                  narratorChattiness: prefs.narratorChattiness ?? state.narratorChattiness,
                  spoilerMode: prefs.spoilerMode,
                  narrationSpeed: prefs.narrationSpeed,
                  theme: nextTheme,
                  savedPreferencesSnapshot: {
                    narratorId: resolveNarratorUuid(
                      prefs.narratorId ?? state.defaultNarratorId
                    ),
                    narrationSpeed: prefs.narrationSpeed,
                    volume: state.volume,
                    readerAppearance: state.readerAppearance,
                  },
                }
              : {}),
          };
        }),
    }),
    {
      name: "reamora-settings-v1",
      version: 2,
      migrate: (persistedState: unknown, version: number) => {
        const state = (persistedState ?? {}) as Partial<SettingsStoreState>;
        if (version < 2 && (!state.theme || state.theme === "system")) {
          return { ...state, theme: "dark" as ThemeMode };
        }
        return state;
      },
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
