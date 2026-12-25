"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { hydrateAuthenticatedSession } from "@/components/shared/auth-session-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROUTES } from "@/constants";
import { services } from "@/services";
import { useAuthStore } from "@/stores";
import { AuthCardShell } from "./AuthCardShell";
import { GoogleAuthButton } from "./GoogleAuthButton";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
});

type LoginFormValues = z.infer<typeof loginSchema>;

function sanitizeNextPath(nextParam: string | null): string {
  return nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
    ? nextParam
    : ROUTES.APP_HOME;
}

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  GOOGLE_OAUTH_NOT_CONFIGURED:
    "Google sign-in is not configured on the API server yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to apps/api/.env.",
  google_cancelled: "Google sign-in was cancelled. You can try again or sign in with email.",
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

  const safeNext = sanitizeNextPath(searchParams.get("next"));
  const oauthError = formatOAuthError(searchParams.get("error"));
  const displayedError = serverError ?? oauthError;

  useEffect(() => {
    if (hasCheckedSession && isAuthenticated) {
      router.replace(safeNext);
    }
  }, [hasCheckedSession, isAuthenticated, router, safeNext]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await services.auth.login(values);
      await hydrateAuthenticatedSession();
      toast.success("Welcome back to Reamora.");
      router.replace(safeNext);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to sign in.";
      setServerError(msg);
      toast.error(msg);
    }
  };

  return (
    <AuthCardShell
      title="Welcome back"
      subtitle="Sign in to open your private audiobook library and Story Companion."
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

        <GoogleAuthButton nextPath={safeNext} disabled={isSubmitting} />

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
          className="w-full rounded-full bg-primary text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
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
      </div>
    </AuthCardShell>
  );
}
