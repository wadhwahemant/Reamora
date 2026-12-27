"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { AuthSessionProvider } from "@/components/shared/auth-session-provider";
import { MagicTransitionProvider } from "@/components/shared/ReamoraMagicTransition";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createQueryClient } from "@/lib/query-client";
import { useSettingsStore } from "@/stores";

interface AppProvidersProps {
  children: ReactNode;
}

export function AppProviders({ children }: AppProvidersProps) {
  const [queryClient] = useState(() => createQueryClient());
  const theme = useSettingsStore((s) => s.theme);

  useEffect(() => {
    const syncTheme = () => {
      const prefersDark =
        window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
      const shouldBeDark = theme === "dark" || (theme === "system" && prefersDark);
      document.documentElement.classList.toggle("dark", shouldBeDark);
    };

    syncTheme();

    const mediaQuery = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mediaQuery || typeof mediaQuery.addEventListener !== "function") {
      return;
    }

    const handleSystemChange = () => {
      if (theme === "system") {
        syncTheme();
      }
    };

    mediaQuery.addEventListener("change", handleSystemChange);
    return () => mediaQuery.removeEventListener("change", handleSystemChange);
  }, [theme]);

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <TooltipProvider>
          <AuthSessionProvider>
            <MagicTransitionProvider>{children}</MagicTransitionProvider>
          </AuthSessionProvider>
          <Toaster richColors position="bottom-right" />
        </TooltipProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}
