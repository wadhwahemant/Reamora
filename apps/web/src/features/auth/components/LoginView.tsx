"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  hydrateAuthenticatedSession,
  notifyAuthBroadcast,
} from "@/components/shared/auth-session-provider";
import { ReamoraMagicScreen } from "@/components/shared/ReamoraMagicScreen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROUTES } from "@/constants";
import { services } from "@/services";
import { useAuthStore } from "@/stores";
import { AuthCardShell } from "./AuthCardShell";
import { GoogleAuthButton } from "./GoogleAuthButton";

const DEMO_EMAIL = "demo@reamora.app";
const DEMO_PASSWORD = "ReamoraDemo2026!";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const linkPasswordSchema = z.object({
  password: z.string().min(6, "Enter your existing account password."),
});

type LinkPasswordValues = z.infer<typeof linkPasswordSchema>;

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

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  GOOGLE_OAUTH_NOT_CONFIGURED:
    "Google sign-in is not configured on the API server yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to apps/api/.env.",
  google_cancelled: "Google sign-in was cancelled. You can try again whenever you are ready.",
  session_expired: "Your reading session has expired. Please sign in again to continue.",
  oauth_state_invalid:
    "Your Google sign-in verification state expired or was invalid. Please try again.",
  oauth_code_replayed:
    "This Google sign-in link was already used or expired. Please start a fresh sign-in.",
  google_email_unverified:
    "Your Google account must have a verified email address to sign in to Reamora.",
  oauth_account_conflict:
    "This email is already linked to a different Google account.",
  google_token_verification_failed:
    "Google authentication tokens could not be verified. Please try again.",
  oauth_provider_error:
    "Google returned an authentication error. Please try signing in again.",
  google_auth_failed: "Google sign-in failed. Please try again.",
  unauthenticated: "Please sign in first to link your Google account.",
};

function formatOAuthError(rawError: string | null): string | null {
  if (!rawError) return null;
  return OAUTH_ERROR_MESSAGES[rawError] ?? rawError;
}

export function LoginView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, hasCheckedSession } = useAuthStore();
  const [serverError, setServerError] = useState<string | null>(null);
  const [linkEmailHint, setLinkEmailHint] = useState<string | null>(null);
  const [linkContextLoaded, setLinkContextLoaded] = useState(false);

  const safeNext = sanitizeNextPath(searchParams.get("next"));
  const linkRequired = searchParams.get("link_required") === "google";
  const checkingLinkContext = linkRequired && !linkContextLoaded;
  const oauthError = formatOAuthError(searchParams.get("error"));
  const displayedError = serverError ?? oauthError;

  useEffect(() => {
    if (hasCheckedSession && isAuthenticated) {
      router.replace(safeNext);
    }
  }, [hasCheckedSession, isAuthenticated, router, safeNext]);

  useEffect(() => {
    if (!linkRequired) {
      return;
    }

    let active = true;
    void services.auth
      .getGoogleLinkContext()
      .then((ctx) => {
        if (!active) return;
        if (ctx.required) {
          setLinkEmailHint(ctx.emailHint);
        } else {
          setServerError(
            "Your Google linking session has expired. Click Continue with Google to start again."
          );
        }
      })
      .catch(() => {
        if (active) {
          setServerError("Could not load account linking details.");
        }
      })
      .finally(() => {
        if (active) setLinkContextLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [linkRequired]);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const linkForm = useForm<LinkPasswordValues>({
    resolver: zodResolver(linkPasswordSchema),
    defaultValues: { password: "" },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await services.auth.login(values);
      await hydrateAuthenticatedSession();
      notifyAuthBroadcast("signed_in");
      toast.success("Welcome back to Reamora.");
      router.replace(safeNext);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to sign in.";
      setServerError(msg);
      toast.error(msg);
    }
  };

  const handleExploreDemo = async () => {
    setValue("email", DEMO_EMAIL, { shouldValidate: true, shouldDirty: true });
    setValue("password", DEMO_PASSWORD, { shouldValidate: true, shouldDirty: true });
    await handleSubmit(onSubmit)();
  };

  const onVerifyAndLink = async (values: LinkPasswordValues) => {
    setServerError(null);
    try {
      await services.auth.linkGoogleAccount(values.password);
      await hydrateAuthenticatedSession();
      notifyAuthBroadcast("signed_in");
      toast.success("Google account verified and linked.");
      router.replace(safeNext);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Could not verify account ownership.";
      setServerError(msg);
      toast.error(msg);
    }
  };

  if (hasCheckedSession && isAuthenticated) {
    return (
      <ReamoraMagicScreen
        message="Opening your library..."
        submessage="Restoring your reading position."
      />
    );
  }

  return (
    <AuthCardShell
      title={linkRequired ? "Verify account ownership" : "Welcome back"}
      subtitle={
        linkRequired
          ? "Confirm your existing Reamora password once to securely link Google Sign-In."
          : "Continue your reading journey."
      }
      footer={
        <p className="text-center text-xs text-muted-foreground">
          New to Reamora?{" "}
          <Link href={ROUTES.SIGNUP} className="font-medium text-primary hover:underline">
            Create an account
          </Link>
        </p>
      }
    >
      <div className="space-y-4">
        {displayedError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{displayedError}</span>
          </div>
        )}

        {linkRequired ? (
          checkingLinkContext ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>Checking account linking challenge...</span>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-xl border border-primary/30 bg-primary/5 p-3.5 text-xs text-foreground">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div className="space-y-1">
                  <p className="font-medium">Existing email account detected</p>
                  <p className="leading-relaxed text-muted-foreground">
                    {linkEmailHint
                      ? `Account ${linkEmailHint} uses email & password sign-in. For your security, verify ownership before linking Google.`
                      : "Enter your existing password to verify ownership before linking Google."}
                  </p>
                </div>
              </div>

              <form
                onSubmit={linkForm.handleSubmit(onVerifyAndLink)}
                className="space-y-4"
                noValidate
              >
                <div className="space-y-1.5">
                  <label
                    htmlFor="link-password"
                    className="text-xs font-medium text-foreground"
                  >
                    Existing account password
                  </label>
                  <Input
                    id="link-password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter your Reamora password"
                    {...linkForm.register("password")}
                  />
                  {linkForm.formState.errors.password && (
                    <p className="text-xs text-destructive">
                      {linkForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  disabled={linkForm.formState.isSubmitting}
                  className="h-10 w-full rounded-full bg-primary text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
                >
                  {linkForm.formState.isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      <span>Verifying &amp; linking...</span>
                    </>
                  ) : (
                    <span>Verify &amp; Link Google</span>
                  )}
                </Button>

                <div className="text-center">
                  <Link
                    href={ROUTES.LOGIN}
                    className="text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    Cancel and return to Sign in
                  </Link>
                </div>
              </form>
            </div>
          )
        ) : (
          <>
            <GoogleAuthButton nextPath={safeNext} mode="login" disabled={isSubmitting} />

            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => void handleExploreDemo()}
              className="h-10 w-full rounded-full border-primary/35 bg-primary/10 text-xs font-medium text-primary hover:bg-primary/15 hover:text-primary"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  <span>Signing in to Demo...</span>
                </>
              ) : (
                <>
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  <span>Use Demo Account</span>
                </>
              )}
            </Button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-border" />
              <span className="mx-3 shrink-0 text-[11px] uppercase tracking-wider text-muted-foreground">
                or continue with email
              </span>
              <div className="flex-grow border-t border-border" />
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="text-xs font-medium text-foreground">
                  Email address
                </label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="reader@example.com"
                  {...register("email")}
                />
                {errors.email && (
                  <p className="text-xs text-destructive">{errors.email.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="login-password" className="text-xs font-medium text-foreground">
                    Password
                  </label>
                  <Link
                    href={ROUTES.FORGOT_PASSWORD}
                    className="text-[11px] font-medium text-primary hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  {...register("password")}
                />
                {errors.password && (
                  <p className="text-xs text-destructive">{errors.password.message}</p>
                )}
              </div>

              <Button
                type="submit"
                disabled={isSubmitting}
                className="h-10 w-full rounded-full bg-primary text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <span>Sign in</span>
                )}
              </Button>
            </form>
          </>
        )}
      </div>
    </AuthCardShell>
  );
}
