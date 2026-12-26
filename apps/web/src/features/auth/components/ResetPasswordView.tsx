"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROUTES } from "@/constants";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { AuthCardShell } from "./AuthCardShell";

const resetPasswordSchema = z
  .object({
    password: z.string().min(6, "Password must be at least 6 characters.").max(128),
    confirmPassword: z.string().min(6, "Please confirm your new password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

export function ResetPasswordView() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(() =>
    getSupabaseBrowserClient() ? null : "Supabase Auth is not configured on this client."
  );
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [checkingRecovery, setCheckingRecovery] = useState(() => Boolean(getSupabaseBrowserClient()));
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return;
    }

    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session) {
        setRecoveryReady(true);
      }
      setCheckingRecovery(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) {
        setRecoveryReady(true);
        setCheckingRecovery(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = async (values: ResetPasswordValues) => {
    setServerError(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setServerError("Supabase Auth is not configured on this client.");
      return;
    }

    const { error } = await supabase.auth.updateUser({
      password: values.password,
    });

    if (error) {
      const msg = error.message || "Unable to update password.";
      setServerError(msg);
      toast.error(msg);
      return;
    }

    setUpdated(true);
    toast.success("Your password has been updated.");
    setTimeout(() => {
      router.replace(ROUTES.LOGIN);
    }, 1200);
  };

  return (
    <AuthCardShell
      title="Set a new password"
      subtitle="Choose a strong password for your Reamora reading room."
      footer={
        <p className="text-center text-xs text-muted-foreground">
          Remembered your password?{" "}
          <Link href={ROUTES.LOGIN} className="font-medium text-primary hover:underline">
            Back to Sign in
          </Link>
        </p>
      }
    >
      {checkingRecovery ? (
        <div className="flex flex-col items-center justify-center gap-3 py-6 text-center">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <p className="text-xs text-muted-foreground">Verifying recovery link...</p>
        </div>
      ) : updated ? (
        <div className="space-y-4 rounded-xl border border-border bg-background/70 p-4 text-sm">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div>
              <p className="font-medium text-foreground">Password updated</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Redirecting you to sign in with your new password...
              </p>
            </div>
          </div>
        </div>
      ) : !recoveryReady ? (
        <div className="space-y-4">
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              {serverError ??
                "This password recovery link is invalid or has expired. Request a new link."}
            </span>
          </div>
          <Link
            href={ROUTES.FORGOT_PASSWORD}
            className="inline-flex h-10 w-full items-center justify-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-[var(--reamora-accent-hover)]"
          >
            Request new reset link
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="new-password" className="text-xs font-medium text-foreground">
              New password
            </label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 6 characters"
              {...register("password")}
            />
            {errors.password && (
              <p className="text-xs text-destructive">{errors.password.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="confirm-password" className="text-xs font-medium text-foreground">
              Confirm new password
            </label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              {...register("confirmPassword")}
            />
            {errors.confirmPassword && (
              <p className="text-xs text-destructive">{errors.confirmPassword.message}</p>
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
                <span>Updating password...</span>
              </>
            ) : (
              <span>Update password</span>
            )}
          </Button>
        </form>
      )}
    </AuthCardShell>
  );
}
