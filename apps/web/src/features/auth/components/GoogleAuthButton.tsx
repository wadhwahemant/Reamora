"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { useMagicTransition } from "@/components/shared/ReamoraMagicTransition";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants";
import { cn } from "@/lib/utils";
import { services } from "@/services";

interface GoogleAuthButtonProps {
  nextPath?: string;
  mode?: "login" | "signup" | "link";
  disabled?: boolean;
  label?: string;
  className?: string;
  onNavigate?: (url: string) => void;
}

export function GoogleAuthButton({
  nextPath = ROUTES.APP_HOME,
  mode = "login",
  disabled = false,
  label = "Continue with Google",
  className,
  onNavigate,
}: GoogleAuthButtonProps) {
  const [isRedirecting, setIsRedirecting] = useState(false);
  const { startRedirectMagic } = useMagicTransition();

  const handleClick = () => {
    if (isRedirecting || disabled) return;
    setIsRedirecting(true);
    const authUrl = services.auth.getGoogleAuthUrl(nextPath, mode);
    if (onNavigate) {
      onNavigate(authUrl);
      return;
    }
    startRedirectMagic("Connecting to Google...");
    window.location.assign(authUrl);
  };

  return (
    <Button
      type="button"
      variant="outline"
      disabled={disabled || isRedirecting}
      onClick={handleClick}
      aria-busy={isRedirecting}
      className={cn(
        "h-11 w-full rounded-full border-border bg-background text-sm font-medium text-foreground shadow-sm transition-all hover:border-primary/40 hover:bg-muted/70 hover:text-foreground",
        className
      )}
    >
      {isRedirecting ? (
        <>
          <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-primary" />
          <span>Connecting to Google...</span>
        </>
      ) : (
        <>
          <svg
            aria-hidden="true"
            className="mr-2.5 h-4 w-4 shrink-0"
            viewBox="0 0 24 24"
          >
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.05 21.22 7.21 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.02 14.03c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.17H1.01C.37 7.45 0 8.88 0 10.37c0 1.49.37 2.92 1.01 4.2l4.01-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.78 1.01 6.86l4.01 3.14C6 6.94 8.75 4.75 12 4.75Z"
            />
          </svg>
          <span>{label}</span>
        </>
      )}
    </Button>
  );
}
