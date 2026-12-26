"use client";

import {
  ArrowRight,
  AudioLines,
  BookOpen,
  Check,
  Loader2,
  ShieldCheck,
  Sparkles,
  Square,
  UserCheck,
  Volume2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AuthGuard } from "@/components/shared/auth-session-provider";
import { Logo } from "@/components/shared/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROUTES } from "@/constants";
import {
  getNarratorProfileById,
  NARRATORS_MOCK,
  type NarratorProfile,
} from "@/features/narrators";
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
  const [narrators, setNarrators] = useState<NarratorProfile[]>(NARRATORS_MOCK);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
  const [playingPreviewId, setPlayingPreviewId] = useState<string | null>(null);
  const [activePreviewId, setActivePreviewId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewUrlCacheRef = useRef<Record<string, string>>({});
  const previewRequestSeqRef = useRef(0);

  const stopVoicePreview = useCallback(() => {
    previewRequestSeqRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setLoadingPreviewId(null);
    setPlayingPreviewId(null);
  }, []);

  useEffect(() => {
    let active = true;
    void services.narrators
      .listNarrators()
      .then((remote) => {
        if (!active || remote.length === 0) return;
        const merged: NarratorProfile[] = remote.map((r) => {
          const base = getNarratorProfileById(r.id);
          return {
            ...base,
            id: r.id,
            dbId: r.id,
            name: r.name,
            description: r.description || base.description,
          };
        });
        setNarrators(merged);
      })
      .catch(() => {
        // Fallback smoothly to NARRATORS_MOCK
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const audioEl = audioRef.current;
    return () => {
      if (audioEl) {
        audioEl.pause();
      }
    };
  }, []);

  const handleToggleVoicePreview = useCallback(
    async (narrator: NarratorProfile) => {
      if (playingPreviewId === narrator.id || loadingPreviewId === narrator.id) {
        stopVoicePreview();
        return;
      }

      stopVoicePreview();
      const requestSeq = previewRequestSeqRef.current;
      setActivePreviewId(narrator.id);
      setLoadingPreviewId(narrator.id);

      try {
        let audioUrl = previewUrlCacheRef.current[narrator.id];
        if (!audioUrl) {
          const preview = await services.narrators.generatePreview(narrator.dbId, {
            languageCode: narrator.languageCode,
          });
          audioUrl = preview.audioUrl;
          previewUrlCacheRef.current[narrator.id] = audioUrl;
        }

        if (previewRequestSeqRef.current !== requestSeq) {
          return;
        }

        setLoadingPreviewId(null);
        const el = audioRef.current;
        if (!el) return;

        el.src = audioUrl;
        el.currentTime = 0;
        const playResult = el.play();
        if (playResult && typeof playResult.then === "function") {
          await playResult;
        }
        if (previewRequestSeqRef.current === requestSeq) {
          setPlayingPreviewId(narrator.id);
        }
      } catch (err) {
        if (previewRequestSeqRef.current === requestSeq) {
          setLoadingPreviewId(null);
          setPlayingPreviewId(null);
          toast.error(err instanceof Error ? err.message : "Could not play voice preview.");
        }
      }
    },
    [loadingPreviewId, playingPreviewId, stopVoicePreview]
  );

  const handleStepChange = (nextStep: 1 | 2 | 3) => {
    stopVoicePreview();
    setStep(nextStep);
  };

  const handleFinish = async () => {
    stopVoicePreview();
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
                  Listen to each voice introducing Reamora, then pick your default narrator.
                </p>
              </div>

              {(() => {
                const spotlightNarrator =
                  narrators.find((n) => n.id === (playingPreviewId ?? loadingPreviewId ?? activePreviewId ?? narratorId)) ??
                  narrators[0];
                const isAuditioning = Boolean(playingPreviewId || loadingPreviewId);
                return spotlightNarrator ? (
                  <div className="rounded-xl border border-border/80 bg-background/80 px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
                        <AudioLines className="h-3.5 w-3.5" />
                        <span>
                          {isAuditioning
                            ? `Speaking as ${spotlightNarrator.name}`
                            : `${spotlightNarrator.name} · Reamora statement`}
                        </span>
                      </span>
                      <span className="rounded-full bg-secondary px-2 py-0.5 font-mono text-[10px] text-foreground/80">
                        {spotlightNarrator.languageCode}
                      </span>
                    </div>
                    <p className="mt-1.5 font-serif text-sm italic leading-relaxed text-foreground/90">
                      &ldquo;{spotlightNarrator.sampleLine}&rdquo;
                    </p>
                  </div>
                ) : null;
              })()}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {narrators.map((n) => {
                  const selected = narratorId === n.id;
                  const isLoadingThis = loadingPreviewId === n.id;
                  const isPlayingThis = playingPreviewId === n.id;
                  return (
                    <div
                      key={n.id}
                      className={cn(
                        "flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors",
                        selected
                          ? "border-primary bg-secondary/70"
                          : "border-border bg-background hover:bg-muted/40"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setNarratorId(n.id)}
                        aria-pressed={selected}
                        className="flex w-full items-start gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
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

                      <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleVoicePreview(n)}
                          aria-label={
                            isPlayingThis
                              ? `Stop ${n.name} voice preview`
                              : `Listen to ${n.name} voice preview`
                          }
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-medium transition-colors",
                            isPlayingThis
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-card text-foreground hover:border-primary/60 hover:text-primary"
                          )}
                        >
                          {isLoadingThis ? (
                            <>
                              <Loader2 className="h-3 w-3 animate-spin" />
                              <span>Loading voice...</span>
                            </>
                          ) : isPlayingThis ? (
                            <>
                              <Square className="h-3 w-3 fill-current" />
                              <span>Stop sample</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3 w-3" />
                              <span>Listen sample</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setNarratorId(n.id)}
                          className="inline-flex items-center gap-1 text-[11.5px] font-medium text-muted-foreground hover:text-foreground"
                        >
                          {selected ? (
                            <span className="inline-flex items-center gap-1 text-primary">
                              <Check className="h-3 w-3" /> Selected
                            </span>
                          ) : (
                            <span>Select</span>
                          )}
                        </button>
                      </div>
                    </div>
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
                      {narrators.find((n) => n.id === companionVoiceId)?.name ?? "Meera Iyer"}.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Companion Voice"
                      value={companionVoiceId}
                      onChange={(e) => setCompanionVoiceId(e.target.value)}
                      className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground"
                    >
                      {narrators.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name} ({n.languageCode})
                        </option>
                      ))}
                    </select>
                    {(() => {
                      const activeCompanionNarrator =
                        narrators.find((n) => n.id === companionVoiceId) ?? narrators[0];
                      const isPlayingCompanion =
                        Boolean(activeCompanionNarrator) &&
                        playingPreviewId === activeCompanionNarrator.id;
                      const isLoadingCompanion =
                        Boolean(activeCompanionNarrator) &&
                        loadingPreviewId === activeCompanionNarrator.id;
                      return activeCompanionNarrator ? (
                        <button
                          type="button"
                          onClick={() => void handleToggleVoicePreview(activeCompanionNarrator)}
                          aria-label={`Preview ${activeCompanionNarrator.name} companion voice`}
                          className="inline-flex h-8 items-center gap-1 rounded-full border border-border bg-card px-2.5 text-xs font-medium text-foreground hover:border-primary/60 hover:text-primary"
                        >
                          {isLoadingCompanion ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : isPlayingCompanion ? (
                            <Square className="h-3 w-3 fill-current" />
                          ) : (
                            <Volume2 className="h-3 w-3" />
                          )}
                          <span>{isPlayingCompanion ? "Stop" : "Test"}</span>
                        </button>
                      ) : null;
                    })()}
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

          <audio
            ref={audioRef}
            onEnded={() => setPlayingPreviewId(null)}
            onPause={() => setPlayingPreviewId(null)}
            onError={() => {
              setLoadingPreviewId(null);
              setPlayingPreviewId(null);
            }}
            className="hidden"
          />

          <div className="mt-8 flex items-center justify-between border-t border-border/80 pt-5">
            {step > 1 ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => handleStepChange(step === 3 ? 2 : 1)}
                className="rounded-full"
              >
                Back
              </Button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  stopVoicePreview();
                  settings.setHasCompletedOnboarding(true);
                  router.replace(ROUTES.APP_HOME);
                }}
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Skip for now
              </button>
            )}

            {step < 3 ? (
              <Button
                type="button"
                onClick={() => handleStepChange(step === 1 ? 2 : 3)}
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
