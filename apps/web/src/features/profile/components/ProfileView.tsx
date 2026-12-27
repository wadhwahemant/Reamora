"use client";

import {
  BookOpen,
  CheckCircle2,
  Loader2,
  LogOut,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout";
import { notifyAuthBroadcast } from "@/components/shared/auth-session-provider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROUTES } from "@/constants";
import { GoogleAuthButton } from "@/features/auth";
import { getNarratorProfileById } from "@/features/narrators";
import { clearCsrfToken } from "@/lib/api/client";
import { services } from "@/services";
import { useAuthStore, useLibraryStore, useSettingsStore } from "@/stores";

export function ProfileView() {
  const router = useRouter();
  const { user, setUser, clearAuth } = useAuthStore();
  const {
    displayName,
    email,
    language,
    defaultNarratorId,
    companionVoiceId,
    companionMode,
    spoilerMode,
    setDisplayName,
  } = useSettingsStore();
  const { books, playlists, readingPositions, resetLibrary } = useLibraryStore();

  const resolvedName = user?.displayName || displayName || "Reader";
  const resolvedEmail = user?.email || email || "";
  const [draftName, setDraftName] = useState(resolvedName);
  const [isSaving, setIsSaving] = useState(false);

  const defaultNarrator = getNarratorProfileById(defaultNarratorId);
  const companionNarrator = getNarratorProfileById(companionVoiceId);
  const activeListeningCount = Object.keys(readingPositions).length;
  const initial = resolvedName.trim().charAt(0).toUpperCase() || "R";
  const hasGoogleLinked = Boolean(user?.authProvider?.includes("google"));

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    const clean = draftName.trim();
    if (clean.length < 2) {
      toast.error("Display name must be at least 2 characters.");
      return;
    }

    setIsSaving(true);
    try {
      const updated = await services.auth.updateProfile({ displayName: clean });
      setUser(updated);
      setDisplayName(updated.displayName);
      toast.success("Profile updated.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not update profile.";
      toast.error(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    await services.auth.logout();
    clearCsrfToken();
    clearAuth();
    resetLibrary();
    notifyAuthBroadcast("signed_out");
    toast.success("Signed out.");
    router.replace(ROUTES.LOGIN);
  };

  const handleLogoutAll = async () => {
    await services.auth.logoutAll();
    clearCsrfToken();
    clearAuth();
    resetLibrary();
    notifyAuthBroadcast("signed_out");
    toast.success("Signed out from all devices.");
    router.replace(ROUTES.LOGIN);
  };

  return (
    <AppShell>
      <div className="space-y-6 pt-1">
        <section className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-serif text-3xl font-medium tracking-[-0.015em] text-foreground sm:text-[34px]">
                Profile
              </h1>
              {user?.role === "ADMIN" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>ADMIN</span>
                </span>
              )}
            </div>
            <p className="font-serif text-base italic text-primary sm:text-[18px]">
              {user?.role === "ADMIN"
                ? "Logged in as Administrator"
                : "Your account details and reading footprint."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {user?.role === "ADMIN" && (
              <Link
                href={ROUTES.ADMIN}
                className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-4 py-2 text-xs font-medium text-primary hover:bg-primary/20"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Admin Dashboard</span>
              </Link>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleLogoutAll()}
              className="rounded-full text-xs"
            >
              Sign out everywhere
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleLogout()}
              className="rounded-full"
            >
              <LogOut className="mr-1.5 h-4 w-4" />
              <span>Sign out</span>
            </Button>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.2fr_1fr]">
          {/* Account Edit Card */}
          <section className="rounded-xl border border-border bg-card p-6">
            <div className="mb-6 flex items-center gap-4">
              <Avatar className="h-14 w-14 bg-[#171414] text-[#faf6f2]">
                {user?.avatarUrl ? (
                  <AvatarImage
                    src={user.avatarUrl}
                    alt={resolvedName}
                    referrerPolicy="no-referrer"
                  />
                ) : null}
                <AvatarFallback className="bg-[#171414] text-lg font-medium text-[#faf6f2]">
                  {initial}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <h2 className="truncate font-serif text-2xl font-medium text-foreground">
                  {resolvedName}
                </h2>
                <p className="truncate text-sm text-muted-foreground">{resolvedEmail}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {hasGoogleLinked && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-secondary-foreground">
                      <CheckCircle2 className="h-3 w-3 text-primary" />
                      Google Linked
                    </span>
                  )}
                  {user?.emailVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-[11px] text-muted-foreground">
                      <ShieldCheck className="h-3 w-3 text-primary" />
                      Verified Email
                    </span>
                  )}
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="profile-name" className="text-xs font-medium text-foreground">
                  Display name
                </label>
                <Input
                  id="profile-name"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Your name"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-email" className="text-xs font-medium text-foreground">
                  Email address
                </label>
                <Input id="profile-email" value={resolvedEmail} disabled />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-full bg-primary text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Save className="mr-1.5 h-4 w-4" />
                      <span>Save Changes</span>
                    </>
                  )}
                </Button>

                <Link
                  href={ROUTES.SETTINGS}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-4 py-2 text-xs font-medium text-foreground hover:bg-muted"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span>Voice &amp; Player Settings</span>
                </Link>
              </div>
            </form>

            {!hasGoogleLinked && (
              <div className="mt-6 border-t border-border/80 pt-5">
                <p className="mb-2 text-xs font-medium text-foreground">
                  Link Google Sign-In
                </p>
                <p className="mb-3 text-xs text-muted-foreground">
                  Add one-click Google sign-in to your existing Reamora account.
                </p>
                <GoogleAuthButton
                  nextPath={ROUTES.PROFILE}
                  mode="link"
                  label="Link Google Account"
                />
              </div>
            )}
          </section>

          {/* Reading & Voice Summary */}
          <section className="space-y-4 rounded-xl border border-border bg-card p-6">
            <h2 className="font-serif text-xl font-medium text-foreground">
              Reading Sanctuary Summary
            </h2>

            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
              <div className="rounded-lg border border-border bg-background p-3.5">
                <p className="font-serif text-2xl font-medium tabular-nums text-foreground">
                  {books.length}
                </p>
                <p className="text-[11px] text-muted-foreground">Books Uploaded</p>
              </div>
              <div className="rounded-lg border border-border bg-background p-3.5">
                <p className="font-serif text-2xl font-medium tabular-nums text-foreground">
                  {activeListeningCount}
                </p>
                <p className="text-[11px] text-muted-foreground">Active Reads</p>
              </div>
              <div className="rounded-lg border border-border bg-background p-3.5">
                <p className="font-serif text-2xl font-medium tabular-nums text-foreground">
                  {playlists.length}
                </p>
                <p className="text-[11px] text-muted-foreground">Playlists</p>
              </div>
            </div>

            <div className="divide-y divide-border/80 rounded-lg border border-border bg-background/60 px-4">
              <div className="flex items-center justify-between py-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <BookOpen className="h-3.5 w-3.5 text-primary" /> Default Narrator
                </span>
                <span className="font-medium text-foreground">{defaultNarrator.name}</span>
              </div>
              <div className="flex items-center justify-between py-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <Sparkles className="h-3.5 w-3.5 text-primary" /> Companion Voice
                </span>
                <span className="font-medium text-foreground">
                  {companionNarrator.name} · {companionMode}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5 text-xs">
                <span className="text-muted-foreground">Language &amp; Spoiler Shield</span>
                <span className="font-medium text-foreground">
                  {language} · {spoilerMode === "STRICT" ? "Protected" : "Open"}
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
