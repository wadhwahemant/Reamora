"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROUTES } from "@/constants";
import { services } from "@/services";
import { AuthCardShell } from "./AuthCardShell";

const forgotSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
});

type ForgotFormValues = z.infer<typeof forgotSchema>;

export function ForgotPasswordView() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotFormValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = async (values: ForgotFormValues) => {
    setServerError(null);
    try {
      await services.auth.requestPasswordReset(values.email);
      setSentTo(values.email);
      toast.success("Password reset email sent.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to send reset link.";
      setServerError(msg);
      toast.error(msg);
    }
  };

  return (
    <AuthCardShell
      title="Reset password"
      subtitle="Enter your email address and we will send you a password recovery link."
      footer={
        <p className="text-center text-xs text-muted-foreground">
          Remembered your password?{" "}
          <Link href={ROUTES.LOGIN} className="font-medium text-primary hover:underline">
            Back to Sign in
          </Link>
        </p>
      }
    >
      {sentTo ? (
        <div className="space-y-4 rounded-xl border border-border bg-background/70 p-4 text-sm">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div>
              <p className="font-medium text-foreground">Reset link dispatched</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                If an account exists for <span className="font-medium text-foreground">{sentTo}</span>,
                you will receive password reset instructions shortly.
              </p>
            </div>
          </div>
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
            <label htmlFor="reset-email" className="text-xs font-medium text-foreground">
              Email address
            </label>
            <Input
              id="reset-email"
              type="email"
              autoComplete="email"
              placeholder="reader@example.com"
              {...register("email")}
            />
            {errors.email && (
              <p className="text-xs text-destructive">{errors.email.message}</p>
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
                <span>Sending link...</span>
              </>
            ) : (
              <span>Send reset link</span>
            )}
          </Button>
        </form>
      )}
    </AuthCardShell>
  );
}
