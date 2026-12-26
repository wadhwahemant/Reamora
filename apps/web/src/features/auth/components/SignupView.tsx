"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2 } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROUTES } from "@/constants";
import { services } from "@/services";
import { useAuthStore } from "@/stores";
import { AuthCardShell } from "./AuthCardShell";
import { GoogleAuthButton } from "./GoogleAuthButton";

const signupSchema = z.object({
  displayName: z.string().trim().min(2, "Display name must be at least 2 characters.").max(100),
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
});

type SignupFormValues = z.infer<typeof signupSchema>;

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

export function SignupView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, hasCheckedSession } = useAuthStore();
  const [serverError, setServerError] = useState<string | null>(null);

  const safeNext = sanitizeNextPath(searchParams.get("next"));

  useEffect(() => {
    if (hasCheckedSession && isAuthenticated) {
      router.replace(safeNext);
    }
  }, [hasCheckedSession, isAuthenticated, router, safeNext]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { displayName: "", email: "", password: "" },
  });

  const onSubmit = async (values: SignupFormValues) => {
    setServerError(null);
    try {
      await services.auth.signup(values);
      await hydrateAuthenticatedSession();
      notifyAuthBroadcast("signed_in");
      toast.success("Account created! Let us personalise your reading room.");
      router.replace(ROUTES.ONBOARDING);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not create account.";
      setServerError(msg);
      toast.error(msg);
    }
  };

  if (hasCheckedSession && isAuthenticated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
        <p className="text-sm">Opening your library...</p>
      </div>
    );
  }

  return (
    <AuthCardShell
      title="Create your library"
      subtitle="Begin your reading journey with expressive narration and a spoiler-shield companion."
      footer={
        <p className="text-center text-xs text-muted-foreground">
          Already have an account?{" "}
          <Link href={ROUTES.LOGIN} className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </p>
      }
    >
      <div className="space-y-4">
        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        <GoogleAuthButton
          nextPath={safeNext}
          mode="signup"
          label="Continue with Google"
          disabled={isSubmitting}
        />

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-border" />
          <span className="mx-3 shrink-0 text-[11px] uppercase tracking-wider text-muted-foreground">
            or sign up with email
          </span>
          <div className="flex-grow border-t border-border" />
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="signup-name" className="text-xs font-medium text-foreground">
              Display name
            </label>
            <Input
              id="signup-name"
              type="text"
              autoComplete="name"
              placeholder="Your name"
              {...register("displayName")}
            />
            {errors.displayName && (
              <p className="text-xs text-destructive">{errors.displayName.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-email" className="text-xs font-medium text-foreground">
              Email address
            </label>
            <Input
              id="signup-email"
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
            <label htmlFor="signup-password" className="text-xs font-medium text-foreground">
              Password
            </label>
            <Input
              id="signup-password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 6 characters"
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
                <span>Creating account...</span>
              </>
            ) : (
              <span>Create account</span>
            )}
          </Button>
        </form>
      </div>
    </AuthCardShell>
  );
}
