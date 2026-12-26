"use client";

import {
  AudioLines,
  Bot,
  ChevronRight,
  Globe,
  Info,
  Monitor,
  Palette,
  Play,
  Sparkles,
  User as UserIcon,
  Volume2,
} from "lucide-react";
import { useState } from "react";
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
import { NARRATORS_MOCK } from "@/features/narrators";
import { cn } from "@/lib/utils";
import { services } from "@/services";
import { useAuthStore, usePlayerStore, useSettingsStore } from "@/stores";
import type { ThemeMode } from "@/types";
import { SettingsCard } from "./SettingsCard";
import { VoiceSelector } from "./VoiceSelector";

const LANGUAGE_OPTIONS = [
  { value: "en-IN", label: "English (India)" },
  { value: "hi-IN", label: "Hindi" },
  { value: "ta-IN", label: "Tamil" },
  { value: "te-IN", label: "Telugu" },
];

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
    defaultNarratorId,
    companionPersonality,
    companionVoiceId,
    narrationSpeed,
    autoContinue,
    theme,
    setDisplayName,
    setLanguage,
    setDefaultNarratorId,
    setCompanionPersonality,
    setCompanionVoiceId,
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
                className="bg-background"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setProfileOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={async () => {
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
