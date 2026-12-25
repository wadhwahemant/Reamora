"use client";

import { ArrowRight, BookOpen, Check, Loader2, ShieldCheck, Sparkles, UserCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AuthGuard } from "@/components/shared/auth-session-provider";
import { Logo } from "@/components/shared/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROUTES } from "@/constants";
import { NARRATORS_MOCK } from "@/features/narrators";
import { cn } from "@/lib/utils";
import { services } from "@/services";
import { useAuthStore, useSettingsStore } from "@/stores";
import type { CompanionMode, SpoilerMode } from "@/types";

const LANGUAGES = [
  { value: "en-IN", label: "English (India)" },
  { value: "hi-IN", label: "Hindi" },
  { value: "ta-IN", label: "Tamil" },
  { value: "te-IN", label: "Telugu" },
  { value: "bn-IN", label: "Bengali" },
  { value: "mr-IN", label: "Marathi" },
];

const COMPANION_MODES: Array<{ value: CompanionMode; label: string; description: string }> = [
  { value: "SILENT", label: "Silent", description: "Ultra-concise factual answers only when asked." },
  { value: "BALANCED", label: "Balanced", description: "Thoughtful insights grounded in what you read." },
  { value: "TALKATIVE", label: "Talkative", description: "Warm discussion with reflection prompts." },
];

function OnboardingContent() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const settings = useSettingsStore();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [displayName, setDisplayName] = useState(
    user?.displayName || settings.displayName || "Reader"
  );
  const [language, setLanguage] = useState(settings.language || "en-IN");
  const [narratorId, setNarratorId] = useState(settings.defaultNarratorId);
  const [companionVoiceId, setCompanionVoiceId] = useState(settings.companionVoiceId);
  const [companionMode, setCompanionMode] = useState<CompanionMode>(settings.companionMode);
  const [spoilerMode, setSpoilerMode] = useState<SpoilerMode>(settings.spoilerMode);
  const [companionVoiceEnabled, setCompanionVoiceEnabled] = useState(
    settings.companionVoiceEnabled
  );
  const [isSaving, setIsSaving] = useState(false);

  const handleFinish = async () => {
    setIsSaving(true);
    try {
      const cleanName = displayName.trim() || "Reader";
      await Promise.all([
        services.auth.updateProfile({ displayName: cleanName }).catch(() => null),
        services.settings.updatePreferences({
          language,
          narratorId,
          companionMode,
          spoilerMode,
          companionVoiceEnabled,
        }),
      ]);

      settings.setDisplayName(cleanName);
      settings.setLanguage(language);
      settings.setDefaultNarratorId(narratorId);
      settings.setCompanionVoiceId(companionVoiceId);
      settings.setCompanionMode(companionMode);
      settings.setSpoilerMode(spoilerMode);
      settings.setCompanionVoiceEnabled(companionVoiceEnabled);
      settings.setHasCompletedOnboarding(true);

      toast.success("Your reading sanctuary is ready.");
      router.replace(ROUTES.APP_HOME);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not save onboarding preferences.";
      toast.error(msg);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-background px-5 py-8 text-foreground sm:px-8">
      <header className="mx-auto flex w-full max-w-[760px] items-center justify-between">
        <Logo compact />
        <span className="text-xs font-medium text-muted-foreground">Step {step} of 3</span>
      </header>

      <main className="mx-auto my-8 w-full max-w-[760px]">
        <div className="rounded-xl border border-border bg-card p-6 sm:p-9">
          {step === 1 && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
                  <UserCheck className="h-3.5 w-3.5 text-primary" /> STEP 1 · READER IDENTITY
                </p>
                <h1 className="font-serif text-3xl font-medium">How should we greet you?</h1>
                <p className="text-sm text-muted-foreground">
                  Set your reading name and primary narration language.
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="onboard-name" className="text-xs font-medium text-foreground">
                    Display name
                  </label>
                  <Input
                    id="onboard-name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                  />
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-medium text-foreground">Primary language</span>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {LANGUAGES.map((lang) => (
                      <button
                        key={lang.value}
                        type="button"
                        onClick={() => setLanguage(lang.value)}
                        className={cn(
                          "flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-colors",
                          language === lang.value
                            ? "border-primary bg-secondary text-foreground"
                            : "border-border bg-background hover:bg-muted"
                        )}
                      >
                        <span>{lang.label}</span>
                        {language === lang.value && <Check className="h-3.5 w-3.5 text-primary" />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
                  <BookOpen className="h-3.5 w-3.5 text-primary" /> STEP 2 · NARRATION VOICE
                </p>
                <h1 className="font-serif text-3xl font-medium">Choose your default narrator</h1>
                <p className="text-sm text-muted-foreground">
                  You can always preview or switch narrators inside the book player.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {NARRATORS_MOCK.map((n) => {
                  const selected = narratorId === n.id;
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => setNarratorId(n.id)}
                      className={cn(
                        "flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors",
                        selected
                          ? "border-primary bg-secondary/70"
                          : "border-border bg-background hover:bg-muted/60"
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={n.portraitUrl}
                        alt={n.name}
                        className="h-11 w-11 shrink-0 rounded-full border border-border object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-serif text-lg font-medium">{n.name}</span>
                          <span className="text-[10px] text-muted-foreground">{n.languageCode}</span>
                        </div>
                        <p className="line-clamp-2 text-xs text-muted-foreground">{n.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
                  <Sparkles className="h-3.5 w-3.5 text-primary" /> STEP 3 · STORY COMPANION
                </p>
                <h1 className="font-serif text-3xl font-medium">Tailor your Story Companion</h1>
                <p className="text-sm text-muted-foreground">
                  Configure how your AI partner speaks and protects future chapters.
                </p>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {COMPANION_MODES.map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => setCompanionMode(m.value)}
                      className={cn(
                        "rounded-xl border p-3.5 text-left transition-colors",
                        companionMode === m.value
                          ? "border-primary bg-secondary/70"
                          : "border-border bg-background hover:bg-muted/60"
                      )}
                    >
                      <p className="text-sm font-medium text-foreground">{m.label}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{m.description}</p>
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/70 p-4">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 text-primary" />
                    <div>
                      <p className="text-sm font-medium">Strict Spoiler Shield</p>
                      <p className="text-xs text-muted-foreground">
                        Only retrieve passages inside your verified reading progress.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSpoilerMode((prev) => (prev === "STRICT" ? "ALLOW_SPOILERS" : "STRICT"))
                    }
                    className={cn(
                      "rounded-full border px-3.5 py-1 text-xs font-medium",
                      spoilerMode === "STRICT"
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground"
                    )}
                  >
                    {spoilerMode === "STRICT" ? "Protected (Recommended)" : "Spoilers Allowed"}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/70 p-4">
                  <div>
                    <p className="text-sm font-medium">Companion Voice Replies (Bulbul)</p>
                    <p className="text-xs text-muted-foreground">
                      Speak answers aloud using{" "}
                      {NARRATORS_MOCK.find((n) => n.id === companionVoiceId)?.name ?? "Meera Iyer"}.
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <select
                      aria-label="Companion Voice"
                      value={companionVoiceId}
                      onChange={(e) => setCompanionVoiceId(e.target.value)}
                      className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground"
                    >
                      {NARRATORS_MOCK.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name} ({n.languageCode})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={companionVoiceEnabled}
                      onClick={() => setCompanionVoiceEnabled((v) => !v)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium",
                        companionVoiceEnabled
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground"
                      )}
                    >
                      {companionVoiceEnabled ? "Enabled" : "Text Only"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="mt-8 flex items-center justify-between border-t border-border/80 pt-5">
            {step > 1 ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="rounded-full"
              >
                Back
              </Button>
            ) : (
              <button
                type="button"
                onClick={() => router.replace(ROUTES.APP_HOME)}
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Skip for now
              </button>
            )}

            {step < 3 ? (
              <Button
                type="button"
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                className="rounded-full bg-primary px-6 text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
              >
                <span>Continue</span>
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            ) : (
              <Button
                type="button"
                disabled={isSaving}
                onClick={() => void handleFinish()}
                className="rounded-full bg-primary px-6 text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>Enter Reamora</span>
                )}
              </Button>
            )}
          </div>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-[760px] text-center text-xs text-muted-foreground">
        Listen to more. Remember more.
      </footer>
    </div>
  );
}

export function OnboardingView() {
  return (
    <AuthGuard>
      <OnboardingContent />
    </AuthGuard>
  );
}
