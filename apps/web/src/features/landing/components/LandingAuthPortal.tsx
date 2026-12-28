"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, ArrowRight, Loader2, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  hydrateAuthenticatedSession,
  notifyAuthBroadcast,
} from "@/components/shared/auth-session-provider";
import { Input } from "@/components/ui/input";
import { ROUTES } from "@/constants";
import { GoogleAuthButton } from "@/features/auth/components/GoogleAuthButton";
import { services } from "@/services";
import { useAuthStore } from "@/stores";

const returningReaderSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

const newReaderSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(60, "Display name must be at most 60 characters."),
  email: z.string().trim().email("Enter a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password must be at most 72 characters."),
});

type ReturningReaderValues = z.infer<typeof returningReaderSchema>;
type NewReaderValues = z.infer<typeof newReaderSchema>;

/**
 * Editorial authentication portal embedded on the landing page.
 * Integrates directly with Reamora's backend auth endpoints (login, signup, Google OAuth)
 * while preserving the landing page's literary tone.
 */
export function LandingAuthPortal() {
  const router = useRouter();
  const { isAuthenticated, hasCheckedSession, user } = useAuthStore();
  const [mode, setMode] = useState<"returning" | "new">("returning");
  const [serverError, setServerError] = useState<string | null>(null);

  const returningForm = useForm<ReturningReaderValues>({
    resolver: zodResolver(returningReaderSchema),
    defaultValues: { email: "", password: "" },
  });

  const newReaderForm = useForm<NewReaderValues>({
    resolver: zodResolver(newReaderSchema),
    defaultValues: { displayName: "", email: "", password: "" },
  });

  const isSubmitting =
    mode === "returning"
      ? returningForm.formState.isSubmitting
      : newReaderForm.formState.isSubmitting;

  const handleModeSwitch = (nextMode: "returning" | "new") => {
    setMode(nextMode);
    setServerError(null);
  };

  const handleReturningSubmit = async (values: ReturningReaderValues) => {
    setServerError(null);
    try {
      await services.auth.login(values);
      await hydrateAuthenticatedSession();
      notifyAuthBroadcast("signed_in");
      toast.success("Welcome back to your reading room.");
      router.replace(ROUTES.APP_HOME);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to open your reading room.";
      setServerError(msg);
      toast.error(msg);
    }
  };

  const handleNewReaderSubmit = async (values: NewReaderValues) => {
    setServerError(null);
    try {
      await services.auth.signup(values);
      await hydrateAuthenticatedSession();
      notifyAuthBroadcast("signed_in");
      toast.success("Your reading room is ready.");
      router.replace(ROUTES.ONBOARDING);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not create your reading room.";
      setServerError(msg);
      toast.error(msg);
    }
  };

  if (hasCheckedSession && isAuthenticated) {
    return (
      <div
        className="mx-auto mt-6 max-w-md rounded-3xl border border-[var(--landing-border)] bg-[var(--landing-surface)] p-7 text-center sm:p-8"
        style={{ boxShadow: "var(--landing-card-shadow)" }}
      >
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-[var(--landing-border)] bg-[var(--landing-accent-soft)] px-3.5 py-1 text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--landing-accent)]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Session Active</span>
        </div>
        <h3 className="mt-4 font-serif text-2xl font-medium text-[var(--landing-fg)]">
          Welcome back{user?.displayName ? `, ${user.displayName}` : ""}
        </h3>
        <p className="mt-2 text-sm text-[var(--landing-fg-muted)]">
          Your books, narration progress, and Story Companion are waiting inside.
        </p>
        <Link
          href={ROUTES.APP_HOME}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--landing-fg)] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--landing-bg)] transition-opacity hover:opacity-90"
        >
          <span>Continue Reading</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div
      className="mx-auto mt-6 max-w-md rounded-3xl border border-[var(--landing-border)] bg-[var(--landing-surface)] p-6 text-left sm:p-8"
      style={{ boxShadow: "var(--landing-card-shadow)" }}
    >
      <div
        role="tablist"
        aria-label="Reader access mode"
        className="grid grid-cols-2 gap-1.5 rounded-full border border-[var(--landing-border)] bg-[var(--landing-bg)] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "returning"}
          onClick={() => handleModeSwitch("returning")}
          className={`rounded-full px-3 py-2 text-xs font-semibold tracking-wide transition-colors ${
            mode === "returning"
              ? "bg-[var(--landing-fg)] text-[var(--landing-bg)]"
              : "text-[var(--landing-fg-muted)] hover:text-[var(--landing-fg)]"
          }`}
        >
          Returning Reader
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "new"}
          onClick={() => handleModeSwitch("new")}
          className={`rounded-full px-3 py-2 text-xs font-semibold tracking-wide transition-colors ${
            mode === "new"
              ? "bg-[var(--landing-fg)] text-[var(--landing-bg)]"
              : "text-[var(--landing-fg-muted)] hover:text-[var(--landing-fg)]"
          }`}
        >
          New Reader
        </button>
      </div>

      <div className="mt-5 space-y-4">
        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        <GoogleAuthButton
          nextPath={ROUTES.APP_HOME}
          mode={mode === "returning" ? "login" : "signup"}
          label="Continue with Google"
          disabled={isSubmitting}
          className="h-10 border-[var(--landing-border)] bg-[var(--landing-bg)] text-xs text-[var(--landing-fg)] hover:border-[var(--landing-accent)] hover:bg-[var(--landing-bg-secondary)] hover:text-[var(--landing-fg)]"
        />

        <div className="relative flex items-center py-0.5">
          <div className="grow border-t border-[var(--landing-border)]" />
          <span className="mx-3 shrink-0 text-[10px] font-medium uppercase tracking-[0.2em] text-[var(--landing-fg-muted)]">
            Or with email
          </span>
          <div className="grow border-t border-[var(--landing-border)]" />
        </div>

        {mode === "returning" ? (
          <form
            onSubmit={returningForm.handleSubmit(handleReturningSubmit)}
            className="space-y-3.5"
            noValidate
          >
            <div className="space-y-1.5">
              <label
                htmlFor="landing-login-email"
                className="text-xs font-medium text-[var(--landing-fg)]"
              >
                Email address
              </label>
              <Input
                id="landing-login-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                disabled={isSubmitting}
                className="border-[var(--landing-border)] bg-[var(--landing-bg)] text-[var(--landing-fg)] placeholder:text-[var(--landing-fg-muted)]"
                {...returningForm.register("email")}
              />
              {returningForm.formState.errors.email && (
                <p className="text-[11px] text-destructive">
                  {returningForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="landing-login-password"
                  className="text-xs font-medium text-[var(--landing-fg)]"
                >
                  Password
                </label>
                <Link
                  href={ROUTES.FORGOT_PASSWORD}
                  className="text-[11px] text-[var(--landing-accent)] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <Input
                id="landing-login-password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                disabled={isSubmitting}
                className="border-[var(--landing-border)] bg-[var(--landing-bg)] text-[var(--landing-fg)] placeholder:text-[var(--landing-fg-muted)]"
                {...returningForm.register("password")}
              />
              {returningForm.formState.errors.password && (
                <p className="text-[11px] text-destructive">
                  {returningForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[var(--landing-fg)] px-5 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--landing-bg)] transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Entering library...</span>
                </>
              ) : (
                <>
                  <span>Enter Your Library</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </form>
        ) : (
          <form
            onSubmit={newReaderForm.handleSubmit(handleNewReaderSubmit)}
            className="space-y-3.5"
            noValidate
          >
            <div className="space-y-1.5">
              <label
                htmlFor="landing-signup-name"
                className="text-xs font-medium text-[var(--landing-fg)]"
              >
                Display name
              </label>
              <Input
                id="landing-signup-name"
                type="text"
                autoComplete="name"
                placeholder="Elena Vance"
                disabled={isSubmitting}
                className="border-[var(--landing-border)] bg-[var(--landing-bg)] text-[var(--landing-fg)] placeholder:text-[var(--landing-fg-muted)]"
                {...newReaderForm.register("displayName")}
              />
              {newReaderForm.formState.errors.displayName && (
                <p className="text-[11px] text-destructive">
                  {newReaderForm.formState.errors.displayName.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="landing-signup-email"
                className="text-xs font-medium text-[var(--landing-fg)]"
              >
                Email address
              </label>
              <Input
                id="landing-signup-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                disabled={isSubmitting}
                className="border-[var(--landing-border)] bg-[var(--landing-bg)] text-[var(--landing-fg)] placeholder:text-[var(--landing-fg-muted)]"
                {...newReaderForm.register("email")}
              />
              {newReaderForm.formState.errors.email && (
                <p className="text-[11px] text-destructive">
                  {newReaderForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="landing-signup-password"
                className="text-xs font-medium text-[var(--landing-fg)]"
              >
                Password
              </label>
              <Input
                id="landing-signup-password"
                type="password"
                autoComplete="new-password"
                placeholder="At least 8 characters"
                disabled={isSubmitting}
                className="border-[var(--landing-border)] bg-[var(--landing-bg)] text-[var(--landing-fg)] placeholder:text-[var(--landing-fg-muted)]"
                {...newReaderForm.register("password")}
              />
              {newReaderForm.formState.errors.password && (
                <p className="text-[11px] text-destructive">
                  {newReaderForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[var(--landing-fg)] px-5 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--landing-bg)] transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Preparing your shelf...</span>
                </>
              ) : (
                <>
                  <span>Begin Your Journey</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
