"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, ExternalLink } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { ROUTES } from "@/constants";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores";

const HEADER_NAV = [
  { label: "Home", href: ROUTES.HOME_PUBLIC },
  { label: "Explore", href: ROUTES.EXPLORE },
  { label: "Features", href: ROUTES.FEATURES },
  { label: "About", href: ROUTES.ABOUT },
];

export function PublicHeader() {
  const pathname = usePathname();
  const { isAuthenticated, hasCheckedSession } = useAuthStore();

  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-8">
        <Logo compact href={ROUTES.HOME_PUBLIC} className="shrink-0" />

        <nav
          aria-label="Public navigation"
          className="hidden items-center gap-1 rounded-full border border-border/70 bg-card/85 p-1 shadow-sm md:flex"
        >
          {HEADER_NAV.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-full px-4 py-1.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary/12 text-primary"
                    : "text-foreground/75 hover:bg-muted/70 hover:text-foreground"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <ThemeToggle />

          {hasCheckedSession && isAuthenticated ? (
            <Link
              href={ROUTES.APP_HOME}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-[var(--reamora-accent-hover)]"
            >
              <span>Open Library</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <>
              <Link
                href={ROUTES.LOGIN}
                className="rounded-full px-4 py-1.5 text-sm font-medium text-foreground/85 transition-colors hover:bg-muted hover:text-foreground"
              >
                Sign in
              </Link>
              <Link
                href={ROUTES.SIGNUP}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-[var(--reamora-accent-hover)]"
              >
                <span>Get started</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-border/70 bg-card/50 backdrop-blur-sm">
      <div className="mx-auto max-w-[1200px] px-5 py-12 sm:px-8 lg:py-14">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div className="space-y-4">
            <Logo compact href={ROUTES.HOME_PUBLIC} />
            <p className="max-w-[34ch] text-sm leading-relaxed text-muted-foreground">
              Every book has a voice. Every reader has a companion. An AI-powered reading and
              audiobook sanctuary built for deep, spoiler-free immersion.
            </p>
            <div className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-background/80 px-3 py-1 text-xs text-muted-foreground">
              <span className="h-2 w-2 rounded-full bg-primary" />
              <span>Powered by Sarvam AI &amp; Supabase</span>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-foreground">
              Product
            </h3>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              <li>
                <Link href={ROUTES.FEATURES} className="transition-colors hover:text-primary">
                  Features
                </Link>
              </li>
              <li>
                <Link href={ROUTES.EXPLORE} className="transition-colors hover:text-primary">
                  Explore Books
                </Link>
              </li>
              <li>
                <Link href={ROUTES.NARRATORS} className="transition-colors hover:text-primary">
                  Explore Narrators
                </Link>
              </li>
              <li>
                <Link href={ROUTES.LIBRARY} className="transition-colors hover:text-primary">
                  My Library
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-foreground">
              Platform
            </h3>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              <li>
                <Link href={ROUTES.ABOUT} className="transition-colors hover:text-primary">
                  About Reamora
                </Link>
              </li>
              <li>
                <Link href={ROUTES.E_COLLECTION} className="transition-colors hover:text-primary">
                  E-Collection
                </Link>
              </li>
              <li>
                <Link href={ROUTES.LOGIN} className="transition-colors hover:text-primary">
                  Sign In
                </Link>
              </li>
              <li>
                <Link href={ROUTES.SIGNUP} className="transition-colors hover:text-primary">
                  Create Account
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-foreground">
              Resources
            </h3>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              <li>
                <a
                  href="https://github.com/wadhwahemant/Reamora"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-primary"
                >
                  <span>GitHub</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/wadhwahemant/Reamora#readme"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-primary"
                >
                  <span>Documentation</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </li>
              <li>
                <Link href={ROUTES.SETTINGS} className="transition-colors hover:text-primary">
                  Reader Preferences
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-border/60 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} Reamora. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-5">
            <Link href={ROUTES.ABOUT} className="transition-colors hover:text-foreground">
              Privacy &amp; Ownership
            </Link>
            <Link href={ROUTES.FEATURES} className="transition-colors hover:text-foreground">
              AI Architecture
            </Link>
            <a
              href="https://github.com/wadhwahemant/Reamora"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-foreground"
            >
              Open Source
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
