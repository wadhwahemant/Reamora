"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { ReamoraFooter } from "@/components/shared/ReamoraFooter";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { ROUTES } from "@/constants";
import { useAuthStore } from "@/stores";

export function PublicHeader() {
  const { isAuthenticated, hasCheckedSession } = useAuthStore();

  return (
    <header className="sticky top-0 z-30 border-b border-border/80 bg-background/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1160px] items-center justify-between gap-6 px-5 sm:px-8">
        <Logo compact href={ROUTES.HOME_PUBLIC} className="shrink-0" />

        <nav aria-label="Public navigation" className="hidden items-center gap-7 sm:flex">
          <Link
            href={ROUTES.FEATURES}
            className="text-sm font-medium text-foreground/80 transition-colors hover:text-primary"
          >
            Features
          </Link>
          <Link
            href={ROUTES.ABOUT}
            className="text-sm font-medium text-foreground/80 transition-colors hover:text-primary"
          >
            About
          </Link>
        </nav>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <ThemeToggle />

          {hasCheckedSession && isAuthenticated ? (
            <Link
              href={ROUTES.APP_HOME}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-[var(--reamora-accent-hover)]"
            >
              <span>Open Library</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <>
              <Link
                href={ROUTES.LOGIN}
                className="rounded-full px-4 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                Log in
              </Link>
              <Link
                href={ROUTES.SIGNUP}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-[var(--reamora-accent-hover)]"
              >
                <span>Get started</span>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return <ReamoraFooter />;
}
