"use client";

import { AlertCircle, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  hydrateAuthenticatedSession,
  notifyAuthBroadcast,
} from "@/components/shared/auth-session-provider";
import { ROUTES } from "@/constants";
import { services } from "@/services";
import { AuthCardShell } from "./AuthCardShell";

function sanitizeNextPath(nextParam: string | null): string {
  if (!nextParam) return ROUTES.APP_HOME;
  const trimmed = nextParam.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return ROUTES.APP_HOME;
  }
  if (trimmed === ROUTES.LOGIN || trimmed === ROUTES.SIGNUP) {
    return ROUTES.APP_HOME;
  }
  return trimmed;
}

export function OAuthCallbackView() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const errorParam = searchParams.get("error");
  const oauthParam = searchParams.get("oauth");
  const safeNext = sanitizeNextPath(searchParams.get("next"));

  const initialError =
    errorParam ||
    (oauthParam !== "google"
      ? "Google sign-in could not be verified. Please try again."
      : null);

  const [asyncError, setAsyncError] = useState<string | null>(null);
  const displayError = initialError ?? asyncError;

  useEffect(() => {
    if (initialError) {
      return;
    }

    let cancelled = false;

    const rawHash =
      typeof window !== "undefined" && window.location.hash
        ? window.location.hash.slice(1)
        : "";
    const exchangeCode = rawHash ? new URLSearchParams(rawHash).get("code") ?? undefined : undefined;
    if (exchangeCode && typeof window !== "undefined") {
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}`
      );
    }

    void (async () => {
      try {
        const result = await services.auth.completeGoogleSession(exchangeCode);
        const hydrated = await hydrateAuthenticatedSession();
        if (cancelled) return;

        if (!hydrated) {
          throw new Error("Could not restore your authenticated Reamora session.");
        }

        notifyAuthBroadcast("signed_in");
        toast.success(
          result.isNewUser
            ? "Welcome to Reamora! Let us personalise your reading room."
            : "Signed in with Google."
        );
        router.replace(result.isNewUser ? ROUTES.ONBOARDING : safeNext);
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error
            ? err.message
            : "Google authentication failed. Please try signing in again.";
        setAsyncError(message);
        toast.error(message);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialError, router, safeNext]);

  return (
    <AuthCardShell
      title={displayError ? "Sign-in interrupted" : "Signing you in"}
      subtitle={
        displayError
          ? "We could not complete your Google sign-in."
          : "Securing your private Reamora library and preferences."
      }
    >
      {displayError ? (
        <div className="space-y-4">
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{displayError}</span>
          </div>

          <Link
            href={ROUTES.LOGIN}
            className="inline-flex h-10 w-full items-center justify-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-[var(--reamora-accent-hover)]"
          >
            Back to Sign In
          </Link>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 py-6 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-xs text-muted-foreground">
            Synchronizing your Google profile and reading progress...
          </p>
        </div>
      )}
    </AuthCardShell>
  );
}
