"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/shared/Logo";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { ROUTES } from "@/constants";

interface AuthCardShellProps {
  title: string;
  subtitle: string;
  tagline?: string;
  showBrandLogo?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthCardShell({
  title,
  subtitle,
  tagline = "Your stories. Your world.",
  showBrandLogo = true,
  children,
  footer,
}: AuthCardShellProps) {
  return (
    <div
      className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-background px-4 py-6 text-foreground sm:px-8 sm:py-8"
      style={{
        backgroundImage:
          "radial-gradient(ellipse at 78% 8%, rgba(164, 128, 190, 0.22) 0%, transparent 52%), radial-gradient(ellipse at 14% 88%, rgba(188, 158, 206, 0.16) 0%, transparent 50%)",
      }}
    >
      <header className="relative z-10 mx-auto flex w-full max-w-[1040px] items-center justify-between gap-2">
        <Link
          href={ROUTES.HOME_PUBLIC}
          className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>
            <span className="hidden min-[380px]:inline">Back to Reamora</span>
            <span className="min-[380px]:hidden">Home</span>
          </span>
        </Link>
        <div className="flex items-center gap-3 text-xs font-medium text-muted-foreground sm:gap-5">
          <Link href={ROUTES.FEATURES} className="transition-colors hover:text-foreground">
            Features
          </Link>
          <Link href={ROUTES.ABOUT} className="transition-colors hover:text-foreground">
            About
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="relative z-10 mx-auto my-6 w-full max-w-[440px] sm:my-8">
        <div className="rounded-2xl border border-border/90 bg-card/95 p-5 shadow-[0_18px_48px_rgba(24,13,34,0.09)] backdrop-blur-md sm:p-8">
          {showBrandLogo && (
            <div className="mb-5 flex flex-col items-center border-b border-border/60 pb-4 text-center sm:mb-6 sm:pb-5">
              <Logo href={ROUTES.HOME_PUBLIC} />
              <p className="mt-2 font-serif text-sm italic text-primary">{tagline}</p>
            </div>
          )}

          <div className="mb-5 space-y-1.5 text-center sm:mb-6 sm:text-left">
            <h1 className="font-serif text-2xl font-medium leading-tight tracking-[-0.015em] text-foreground sm:text-[28px]">
              {title}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
          </div>

          {children}

          {footer && <div className="mt-6 border-t border-border/80 pt-4">{footer}</div>}
        </div>
      </main>

      <footer className="relative z-10 mx-auto w-full max-w-[1040px] text-center text-xs text-muted-foreground">
        Listen to more. Remember more.
      </footer>
    </div>
  );
}
