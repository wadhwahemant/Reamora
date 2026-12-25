"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/shared/Logo";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { ROUTES } from "@/constants";

interface AuthCardShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthCardShell({ title, subtitle, children, footer }: AuthCardShellProps) {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-background px-5 py-8 text-foreground sm:px-8">
      <header className="mx-auto flex w-full max-w-[1040px] items-center justify-between">
        <Logo compact href={ROUTES.HOME_PUBLIC} />
        <div className="flex items-center gap-4 text-xs font-medium text-muted-foreground sm:gap-5">
          <Link href={ROUTES.FEATURES} className="hover:text-foreground">
            Features
          </Link>
          <Link href={ROUTES.ABOUT} className="hover:text-foreground">
            About
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto my-8 w-full max-w-[420px]">
        <div className="rounded-xl border border-border bg-card p-6 sm:p-8">
          <div className="mb-6 space-y-1.5">
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
              REAMORA LIBRARY
            </p>
            <h1 className="font-serif text-3xl font-medium tracking-[-0.015em] text-foreground">
              {title}
            </h1>
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          </div>

          {children}

          {footer && <div className="mt-6 border-t border-border/80 pt-4">{footer}</div>}
        </div>
      </main>

      <footer className="mx-auto w-full max-w-[1040px] text-center text-xs text-muted-foreground">
        Listen to more. Remember more.
      </footer>
    </div>
  );
}
