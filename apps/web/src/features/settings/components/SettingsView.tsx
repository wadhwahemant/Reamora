"use client";

import {
  AudioLines,
  Bot,
  Check,
  ChevronRight,
  Globe,
  Info,
  Languages,
  MessageSquareHeart,
  Monitor,
  Palette,
  Play,
  Shield,
  Sparkles,
  Trash2,
  User as UserIcon,
  Volume2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { NARRATORS_MOCK, SUPPORTED_NARRATOR_LANGUAGES } from "@/features/narrators";
import { cn } from "@/lib/utils";
import { services } from "@/services";
import type { BookTranslationVersionSummary } from "@/services/rest/translation.rest";
import { useAuthStore, useLibraryStore, usePlayerStore, useSettingsStore } from "@/stores";
import type { NarratorChattiness, ThemeMode } from "@/types";
import { SettingsCard } from "./SettingsCard";
import { VoiceSelector } from "./VoiceSelector";

const LANGUAGE_OPTIONS = SUPPORTED_NARRATOR_LANGUAGES.map((l) => ({
  value: l.code,
  label: l.label === l.nativeLabel ? l.label : `${l.label} (${l.nativeLabel})`,
}));

const PERSONALITY_OPTIONS = [
  { value: "Friendly & Curious", label: "Friendly & Curious" },
  { value: "Concise & Analytical", label: "Concise & Analytical" },
  { value: "Literary Scholar", label: "Literary Scholar" },
];

const NARRATOR_OPTIONS = NARRATORS_MOCK.map((n) => ({
  value: n.id,
  label: n.name,
}));

export function SettingsView() {
  const [profileOpen, setProfileOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);

  const {
    displayName,
    email,
    language,
    preferredReadingLanguage,
    preferredNarrationLanguage,
    defaultTranslationLanguage,
    translationRecommendationsEnabled,
    defaultNarratorId,
    companionPersonality,
    companionVoiceId,
    narratorChattiness,
    spoilerMode,
    narrationSpeed,
    autoContinue,
    theme,
    setDisplayName,
    setLanguage,
    setPreferredReadingLanguage,
    setPreferredNarrationLanguage,
    setDefaultTranslationLanguage,
    setTranslationRecommendationsEnabled,
    setDefaultNarratorId,
    setCompanionPersonality,
    setCompanionVoiceId,
    setNarratorChattiness,
    setSpoilerMode,
    setNarrationSpeed,
    setAutoContinue,
    setTheme,
  } = useSettingsStore();

  const [draftName, setDraftName] = useState(displayName);
  const { volume, setVolume, setPlaybackSpeed } = usePlayerStore();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const setUser = useAuthStore((s) => s.setUser);
  const currentUser = useAuthStore((s) => s.user);

  const persistRemotePreference = (patch: Parameters<typeof services.settings.updatePreferences>[0]) => {
    if (!isAuthenticated) return;
    void services.settings.updatePreferences(patch).catch(() => {
      // Settings remain persisted in local storage via zustand persist
    });
  };

  const volumePercent = Math.round(volume * 100);
  const resolvedEmail = currentUser?.email || email;
  const resolvedName = currentUser?.displayName || displayName;
  const initial = resolvedName.trim().charAt(0).toUpperCase() || "R";
  const books = useLibraryStore((s) => s.books);
  const [translatedVersions, setTranslatedVersions] = useState<
    Array<{ bookId: string; bookTitle: string; version: BookTranslationVersionSummary }>
  >([]);

  useEffect(() => {
    if (!isAuthenticated || books.length === 0) return;
    let active = true;
    void Promise.all(
      books.slice(0, 12).map(async (b) => {
        const sum = await services.translation.getBookSummary(b.id).catch(() => null);
        if (!sum) return [];
        return sum.versions.map((v) => ({
          bookId: b.id,
          bookTitle: b.title,
          version: v,
        }));
      })
    ).then((nested) => {
      if (active) setTranslatedVersions(nested.flat());
    });
    return () => {
      active = false;
    };
  }, [isAuthenticated, books]);

  const handleDeleteTranslatedVersion = async (bookId: string, targetLanguage: string) => {
    try {
      await services.translation.deleteBookTranslation(bookId, targetLanguage);
      setTranslatedVersions((prev) =>
        prev.filter(
          (item) => !(item.bookId === bookId && item.version.targetLanguage === targetLanguage)
        )
      );
      toast.success("Deleted translated version without touching the original book.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete translation.");
    }
  };

  const handleSpeedChange = (speed: number) => {
    setNarrationSpeed(speed);
    setPlaybackSpeed(speed);
    persistRemotePreference({ narrationSpeed: speed });
  };

  return (
    <AppShell>
      <div className="space-y-6 pt-1">
        {/* Editorial Header */}
        <section className="relative overflow-hidden rounded-2xl border border-border/70 bg-gradient-to-br from-card/90 via-card/75 to-primary/10 p-6 backdrop-blur-md shadow-[0_12px_36px_rgba(24,13,34,0.06)]">
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-primary">
              Preferences
            </p>
            <h1 className="font-serif text-3xl font-medium tracking-[-0.015em] text-foreground sm:text-[36px]">
              Settings
            </h1>
            <p className="font-serif text-base italic text-muted-foreground sm:text-[18px]">
              Personalize your experience, from voices to playback.
            </p>
          </div>
        </section>

        {/* Settings Cards 2-Column Grid */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Account */}
          <SettingsCard
            icon={<UserIcon className="h-4 w-4" />}
            title="Account"
            description="Manage your account and preferences."
          >
            <button
              type="button"
              onClick={() => {
                setDraftName(displayName);
                setProfileOpen(true);
              }}
              className="flex w-full items-center justify-between gap-3 py-3 text-left transition-opacity hover:opacity-85"
            >
              <span className="text-[13px] font-medium text-foreground">Profile</span>
              <div className="flex items-center gap-3">
                <Avatar className="h-8 w-8 bg-[#171414] text-[#faf6f2]">
                  {currentUser?.avatarUrl ? (
                    <AvatarImage
                      src={currentUser.avatarUrl}
                      alt={resolvedName}
                      referrerPolicy="no-referrer"
                    />
                  ) : null}
                  <AvatarFallback className="bg-[#171414] text-xs text-[#faf6f2]">
                    {initial}
                  </AvatarFallback>
                </Avatar>
                <div className="text-left">
                  <p className="text-[13px] font-medium text-foreground">{resolvedName}</p>
                  <p className="text-[11.5px] text-muted-foreground">{resolvedEmail}</p>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </div>
            </button>

            <div className="flex items-center justify-between gap-3 py-3">
              <div className="flex items-center gap-2.5 text-[13px] font-medium text-foreground">
                <Globe className="h-4 w-4 text-muted-foreground" />
                <label htmlFor="settings-language">Language</label>
              </div>
              <VoiceSelector
                id="settings-language"
                value={language}
                options={LANGUAGE_OPTIONS}
                onChange={(val) => {
                  setLanguage(val);
                  persistRemotePreference({ language: val });
                  toast.success(`Language updated to ${val}.`);
                }}
              />
            </div>
          </SettingsCard>

          {/* Voice Settings */}
          <SettingsCard
            icon={<Volume2 className="h-4 w-4" />}
            title="Voice Settings"
            description="Customize voices for your experience."
          >
            <div className="flex items-center justify-between gap-3 py-3">
              <div className="flex items-center gap-2.5 text-[13px] font-medium text-foreground">
                <AudioLines className="h-4 w-4 text-muted-foreground" />
                <label htmlFor="settings-narrator-voice">Narrator Voice</label>
              </div>
              <VoiceSelector
                id="settings-narrator-voice"
                value={defaultNarratorId}
                options={NARRATOR_OPTIONS}
                onChange={(val) => {
                  setDefaultNarratorId(val);
                  persistRemotePreference({ narratorId: val });
                  const found = NARRATORS_MOCK.find((n) => n.id === val);
                  toast.success(`Narrator voice set to ${found?.name ?? "selected voice"}.`);
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-3 py-3">
              <div className="flex items-center gap-2.5 text-[13px] font-medium text-foreground">
                <Sparkles className="h-4 w-4 text-muted-foreground" />
                <label htmlFor="settings-companion-personality">Companion Personality</label>
              </div>
              <VoiceSelector
                id="settings-companion-personality"
                value={companionPersonality}
                options={PERSONALITY_OPTIONS}
                onChange={(val) => {
                  setCompanionPersonality(val);
                  persistRemotePreference({ companionPersonality: val });
                  toast.success(`Companion personality set to ${val}.`);
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-3 py-3">
              <div className="flex items-center gap-2.5 text-[13px] font-medium text-foreground">
                <Bot className="h-4 w-4 text-muted-foreground" />
                <label htmlFor="settings-companion-voice">Companion Voice</label>
              </div>
              <VoiceSelector
                id="settings-companion-voice"
                value={companionVoiceId}
                options={NARRATOR_OPTIONS}
                onChange={(val) => {
                  setCompanionVoiceId(val);
                  const found = NARRATORS_MOCK.find((n) => n.id === val);
                  toast.success(`Companion voice set to ${found?.name ?? "selected voice"}.`);
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-3 py-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2.5 text-[13px] font-medium text-foreground">
                  <Shield className="h-4 w-4 text-muted-foreground" />
                  <span>Spoiler Protection</span>
                </div>
                <p className="pl-6.5 text-[11.5px] text-muted-foreground">
                  Prevent Story Companion from revealing chapters you haven&apos;t read yet.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={spoilerMode !== "ALLOW_SPOILERS"}
                aria-label="Toggle default spoiler protection"
                onClick={() => {
                  const nextMode =
                    spoilerMode === "ALLOW_SPOILERS" ? "STRICT" : "ALLOW_SPOILERS";
                  setSpoilerMode(nextMode);
                  persistRemotePreference({ spoilerMode: nextMode });
                  toast.success(
                    nextMode === "ALLOW_SPOILERS"
                      ? "Spoiler Protection turned off."
                      : "Spoiler Protection turned on."
                  );
                }}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  spoilerMode !== "ALLOW_SPOILERS"
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:bg-muted"
                }`}
              >
                {spoilerMode !== "ALLOW_SPOILERS" ? "ON" : "OFF"}
              </button>
            </div>

            <div className="space-y-2.5 pt-3" role="region" aria-label="Living Narrator AI Chattiness">
              <div className="flex items-center gap-2.5 text-[13px] font-medium text-foreground">
                <MessageSquareHeart className="h-4 w-4 text-muted-foreground" />
                <span>AI Chattiness (Living Narrator)</span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(
                  [
                    {
                      value: "NONE",
                      label: "None",
                      desc: "No interruptions. Your narrator only speaks when you ask.",
                    },
                    {
                      value: "MEDIUM",
                      label: "Medium",
                      desc: "Occasional reactions to interesting moments in the story.",
                    },
                    {
                      value: "MORE",
                      label: "More",
                      desc: "An expressive companion that reacts more frequently.",
                    },
                  ] as const
                ).map((option) => {
                  const selected = narratorChattiness === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        const nextLevel: NarratorChattiness = option.value;
                        setNarratorChattiness(nextLevel);
                        persistRemotePreference({ narratorChattiness: nextLevel });
                        toast.success(`Living Narrator chattiness set to ${option.label}.`);
                      }}
                      className={cn(
                        "flex flex-col items-start gap-1 rounded-lg border px-3 py-2 text-left transition-colors",
                        selected
                          ? "border-primary bg-secondary/55 shadow-sm"
                          : "border-border bg-background/70 hover:bg-muted/70"
                      )}
                    >
                      <span className="flex w-full items-center justify-between text-xs font-medium text-foreground">
                        <span>{option.label}</span>
                        {selected && <Check className="h-3.5 w-3.5 text-primary" />}
                      </span>
                      <span className="text-[10.5px] leading-snug text-muted-foreground">
                        {option.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </SettingsCard>

          {/* Playback Settings */}
          <SettingsCard
            icon={<Play className="h-4 w-4" />}
            title="Playback Settings"
            description="Control how your books play."
          >
            <div className="flex items-center justify-between gap-4 py-3">
              <div className="flex items-center gap-2.5 text-[13px] font-medium text-foreground">
                <Play className="h-4 w-4 text-muted-foreground" />
                <span>Narration Speed</span>
              </div>
              <div className="flex flex-1 max-w-[230px] items-center gap-3">
                <Slider
                  aria-label="Narration Speed"
                  value={[Number.isFinite(narrationSpeed) ? narrationSpeed : 1.0]}
                  min={0.75}
                  max={2.0}
                  step={0.25}
                  onValueChange={(val) => {
                    const next = Array.isArray(val) ? val[0] : val;
                    if (typeof next === "number" && Number.isFinite(next)) {
                      handleSpeedChange(next);
                    }
                  }}
                />
                <span className="w-10 text-right text-[12px] font-medium tabular-nums text-muted-foreground">
                  {narrationSpeed.toFixed(narrationSpeed % 1 === 0 ? 1 : 2)}x
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 py-3">
              <div className="flex items-center gap-2.5 text-[13px] font-medium text-foreground">
                <AudioLines className="h-4 w-4 text-muted-foreground" />
                <label htmlFor="settings-default-narrator">Default Narrator</label>
              </div>
              <VoiceSelector
                id="settings-default-narrator"
                value={defaultNarratorId}
                options={NARRATOR_OPTIONS}
                onChange={(val) => {
                  setDefaultNarratorId(val);
                  persistRemotePreference({ narratorId: val });
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-3 py-3">
              <div className="flex items-center gap-2.5 text-[13px] font-medium text-foreground">
                <Bot className="h-4 w-4 text-muted-foreground" />
                <label htmlFor="settings-default-companion">Default Companion Voice</label>
              </div>
              <VoiceSelector
                id="settings-default-companion"
                value={companionVoiceId}
                options={NARRATOR_OPTIONS}
                onChange={setCompanionVoiceId}
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-3">
              <div className="flex items-center gap-2.5">
                <Info className="h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-[13px] font-medium text-foreground">Auto-Continue</p>
                  <p className="text-[11.5px] text-muted-foreground">
                    Resume from where you left off
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoContinue}
                aria-label="Toggle Auto-Continue"
                onClick={() => setAutoContinue(!autoContinue)}
                className={cn(
                  "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors",
                  autoContinue ? "border-primary bg-primary" : "border-border bg-secondary"
                )}
              >
                <span
                  className={cn(
                    "inline-block h-4 w-4 rounded-full bg-card transition-transform",
                    autoContinue ? "translate-x-6" : "translate-x-1"
                  )}
                />
              </button>
            </div>
          </SettingsCard>

          {/* Audio & Display + About */}
          <div className="flex flex-col gap-5">
            <SettingsCard
              icon={<Monitor className="h-4 w-4" />}
              title="Audio & Display"
              description="Visual and audio preferences."
            >
              <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-2.5 text-[13px] font-medium text-foreground">
                  <Palette className="h-4 w-4 text-muted-foreground" />
                  <span>Theme</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {(["light", "dark", "system"] as ThemeMode[]).map((mode) => {
                    const active = theme === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setTheme(mode);
                          persistRemotePreference({ theme: mode });
                        }}
                        className={cn(
                          "rounded-full border px-3.5 py-1 text-[12px] font-medium capitalize transition-colors",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-foreground/80 hover:bg-muted"
                        )}
                      >
                        {mode}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 pt-3">
                <div className="flex items-center gap-2.5 text-[13px] font-medium text-foreground">
                  <Volume2 className="h-4 w-4 text-muted-foreground" />
                  <span>Volume</span>
                </div>
                <div className="flex flex-1 max-w-[230px] items-center gap-3">
                  <Slider
                    aria-label="Master Volume"
                    value={[Number.isFinite(volumePercent) ? volumePercent : 100]}
                    min={0}
                    max={100}
                    step={5}
                    onValueChange={(val) => {
                      const next = Array.isArray(val) ? val[0] : val;
                      if (typeof next === "number" && Number.isFinite(next)) {
                        setVolume(next / 100);
                      }
                    }}
                  />
                  <span className="w-10 text-right text-[12px] font-medium tabular-nums text-muted-foreground">
                    {volumePercent}%
                  </span>
                </div>
              </div>
            </SettingsCard>

            {/* Language & Translation */}
            <SettingsCard
              icon={<Languages className="h-4 w-4" />}
              title="Language & Translation"
              description="Preferred languages for reading, narration, and Sarvam Mayura translations."
            >
              <div className="space-y-3 divide-y divide-border/60">
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label htmlFor="pref-reading-lang" className="text-[13px] font-medium text-foreground">
                    Preferred reading language
                  </label>
                  <select
                    id="pref-reading-lang"
                    value={preferredReadingLanguage}
                    onChange={(e) => setPreferredReadingLanguage(e.target.value)}
                    className="h-8 rounded-full border border-border bg-background px-3 text-xs text-foreground"
                  >
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
                  <label htmlFor="pref-narration-lang" className="text-[13px] font-medium text-foreground">
                    Preferred narration language
                  </label>
                  <select
                    id="pref-narration-lang"
                    value={preferredNarrationLanguage}
                    onChange={(e) => setPreferredNarrationLanguage(e.target.value)}
                    className="h-8 rounded-full border border-border bg-background px-3 text-xs text-foreground"
                  >
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
                  <label htmlFor="default-translation-lang" className="text-[13px] font-medium text-foreground">
                    Default translation language
                  </label>
                  <select
                    id="default-translation-lang"
                    value={defaultTranslationLanguage}
                    onChange={(e) => setDefaultTranslationLanguage(e.target.value)}
                    className="h-8 rounded-full border border-border bg-background px-3 text-xs text-foreground"
                  >
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between gap-3 pt-3">
                  <span className="text-[13px] font-medium text-foreground">
                    Translation recommendations
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={translationRecommendationsEnabled}
                    aria-label="Toggle translation recommendations"
                    onClick={() =>
                      setTranslationRecommendationsEnabled(!translationRecommendationsEnabled)
                    }
                    className={cn(
                      "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors",
                      translationRecommendationsEnabled
                        ? "border-primary bg-primary"
                        : "border-border bg-secondary"
                    )}
                  >
                    <span
                      className={cn(
                        "inline-block h-4 w-4 rounded-full bg-card transition-transform",
                        translationRecommendationsEnabled ? "translate-x-6" : "translate-x-1"
                      )}
                    />
                  </button>
                </div>

                <div className="space-y-2 pt-3">
                  <p className="text-[12px] font-medium text-foreground">
                    Manage Translated Book Versions
                  </p>
                  {translatedVersions.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No translated book versions saved yet. Use Translate Book inside the reader.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {translatedVersions.map((item) => (
                        <div
                          key={`${item.bookId}:${item.version.targetLanguage}`}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/60 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">
                              {item.bookTitle}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {item.version.languageName} · {item.version.status} (
                              {item.version.progressPercentage}%)
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void handleDeleteTranslatedVersion(
                                item.bookId,
                                item.version.targetLanguage
                              )
                            }
                            aria-label={`Delete ${item.version.languageName} translation for ${item.bookTitle}`}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </SettingsCard>

            <section className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-5">
              <div className="flex items-center gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary/75 text-foreground">
                  <Info className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-serif text-[18px] font-medium text-foreground">
                    About Reamora
                  </h2>
                  <p className="text-[12px] text-muted-foreground">
                    Version 1.0.0 • Made with ♡ for book lovers.
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDocsOpen(true)}
                className="rounded-full"
              >
                View Docs ↗
              </Button>
            </section>
          </div>
        </div>
      </div>

      {/* Edit Profile Dialog */}
      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent className="border-border bg-card sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl font-medium">Edit Profile</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Update your display name for this local session.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <label htmlFor="profile-display-name" className="text-xs font-medium text-foreground">
                Display Name
              </label>
              <Input
                id="profile-display-name"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                disabled={Boolean(currentUser?.isDemo)}
                className="bg-background"
              />
              {currentUser?.isDemo && (
                <p className="text-[11px] text-muted-foreground">
                  Profile changes are disabled for the shared demo account.
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setProfileOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={Boolean(currentUser?.isDemo)}
              onClick={async () => {
                if (currentUser?.isDemo) return;
                const clean = draftName.trim();
                if (clean) {
                  setDisplayName(clean);
                  if (isAuthenticated) {
                    const updated = await services.auth
                      .updateProfile({ displayName: clean })
                      .catch(() => null);
                    if (updated) setUser(updated);
                  }
                  toast.success("Profile updated.");
                }
                setProfileOpen(false);
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Docs Info Dialog */}
      <Dialog open={docsOpen} onOpenChange={setDocsOpen}>
        <DialogContent className="border-border bg-card sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl font-medium">
              Reamora Documentation
            </DialogTitle>
            <DialogDescription className="text-muted-foreground">
              AI-Powered Literary Reading &amp; Narration Platform
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-sm text-muted-foreground">
            <p>
              Reamora transforms uploaded PDFs into immersive listening experiences with natural AI
              narration and an intelligent Story Companion.
            </p>
            <p>
              Project specifications, database schema, API contracts, and UI/UX guidelines are
              stored in the repository&apos;s <span className="font-mono text-foreground">docs/</span>{" "}
              directory.
            </p>
          </div>
          <DialogFooter>
            <Button type="button" onClick={() => setDocsOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
