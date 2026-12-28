"use client";

import { ArrowRight, Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { ROUTES } from "@/constants";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useAuthStore } from "@/stores";

interface LandingNavItem {
  id: string;
  label: string;
  href: string;
}

const PRIMARY_NAV_ITEMS: readonly LandingNavItem[] = [
  { id: "home", label: "Home", href: "#home" },
  { id: "about", label: "About", href: "#about" },
  { id: "features", label: "Features", href: "#features" },
  { id: "library", label: "Library", href: "#library" },
  { id: "how-it-works", label: "How It Works", href: "#how-it-works" },
  { id: "developers", label: "Developers", href: "#developers" },
  { id: "contact", label: "Contact", href: "#contact" },
] as const;

const OBSERVED_SECTION_IDS = [
  "home",
  "about",
  "features",
  "library",
  "story-world",
  "how-it-works",
  "developers",
  "contact",
] as const;

function ReamoraEmblemSvg({ className = "h-5 w-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M18 1.5L19.6 5.6L24 6L20.6 8.8L21.7 13L18 10.6L14.3 13L15.4 8.8L12 6L16.4 5.6L18 1.5Z"
        fill="currentColor"
      />
      <path
        d="M4.5 14.5C9.5 13.8 14.2 15.2 17.2 18.2V28.5C13.8 25.8 9.2 24.8 4.5 25.4V14.5Z"
        fill="currentColor"
      />
      <path
        d="M31.5 14.5C26.5 13.8 21.8 15.2 18.8 18.2V28.5C22.2 25.8 26.8 24.8 31.5 25.4V14.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function scrollToLandingSection(sectionId: string, reducedMotion = false): void {
  if (typeof window === "undefined") return;
  const target = document.getElementById(sectionId);
  if (!target) return;

  const headerOffset = 64;
  const targetTop = target.getBoundingClientRect().top + window.scrollY - headerOffset;
  window.scrollTo({
    top: Math.max(0, targetTop),
    behavior: reducedMotion ? "auto" : "smooth",
  });
  window.history.replaceState(null, "", `#${sectionId}`);
}

export function LandingNavigation() {
  const prefersReducedMotion = useReducedMotion();
  const { isAuthenticated, hasCheckedSession } = useAuthStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("home");

  useEffect(() => {
    if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const id = entry.target.id;
            setActiveSection(id === "story-world" ? "features" : id);
          }
        }
      },
      {
        rootMargin: "-25% 0px -60% 0px",
        threshold: 0.01,
      }
    );

    for (const id of OBSERVED_SECTION_IDS) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, []);

  const handleAnchorClick = (e: React.MouseEvent<HTMLAnchorElement>, sectionId: string) => {
    e.preventDefault();
    setMobileOpen(false);
    setActiveSection(sectionId);
    scrollToLandingSection(sectionId, prefersReducedMotion);
  };

  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-[var(--landing-border)] bg-[var(--landing-nav-bg)] backdrop-blur-md transition-colors duration-200">
      <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-3 px-4 sm:gap-4 sm:px-8">
        <a
          href="#home"
          onClick={(e) => handleAnchorClick(e, "home")}
          className="inline-flex items-center gap-2.5 text-[var(--landing-fg)] transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-accent)]"
        >
          <span className="text-[var(--landing-accent)]">
            <ReamoraEmblemSvg className="h-5 w-6" />
          </span>
          <span className="font-serif text-lg font-semibold tracking-[0.06em]">
            Reamora
          </span>
        </a>

        <nav
          aria-label="Landing navigation"
          className="hidden items-center gap-6 text-xs font-medium tracking-wide lg:flex"
        >
          {PRIMARY_NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => handleAnchorClick(e, item.id)}
                className={`relative py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-accent)] ${
                  isActive
                    ? "text-[var(--landing-fg)] after:absolute after:bottom-0 after:left-0 after:h-[1.5px] after:w-full after:bg-[var(--landing-accent)]"
                    : "text-[var(--landing-fg-muted)] hover:text-[var(--landing-fg)]"
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex">
          <ThemeToggle className="text-[var(--landing-fg-muted)] hover:border-[var(--landing-border)] hover:bg-[var(--landing-surface)] hover:text-[var(--landing-fg)]" />

          {hasCheckedSession && isAuthenticated ? (
            <Link
              href={ROUTES.APP_HOME}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--landing-fg)] px-4 py-2 text-xs font-semibold tracking-wide text-[var(--landing-bg)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-accent)]"
            >
              <span>Enter Library</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <>
              <Link
                href={ROUTES.LOGIN}
                className="rounded-full px-3.5 py-2 text-xs font-medium tracking-wide text-[var(--landing-fg-muted)] transition-colors hover:bg-[var(--landing-surface)] hover:text-[var(--landing-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-accent)]"
              >
                Sign In
              </Link>
              <Link
                href={ROUTES.SIGNUP}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--landing-fg)] px-4 py-2 text-xs font-semibold tracking-wide text-[var(--landing-bg)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-accent)]"
              >
                <span>Start Reading</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle className="text-[var(--landing-fg-muted)] hover:border-[var(--landing-border)] hover:bg-[var(--landing-surface)] hover:text-[var(--landing-fg)]" />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--landing-border)] text-[var(--landing-fg)]"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-[var(--landing-border)] bg-[var(--landing-bg)] px-4 py-4 backdrop-blur-lg sm:px-5 lg:hidden">
          <nav aria-label="Mobile landing navigation" className="grid grid-cols-2 gap-2 text-sm">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  onClick={(e) => handleAnchorClick(e, item.id)}
                  className={`rounded-lg px-2.5 py-2 transition-colors ${
                    isActive
                      ? "bg-[var(--landing-accent-soft)] font-medium text-[var(--landing-accent)]"
                      : "text-[var(--landing-fg-muted)] hover:text-[var(--landing-fg)]"
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
            <a
              href="#story-world"
              onClick={(e) => handleAnchorClick(e, "story-world")}
              className="rounded-lg px-2.5 py-2 text-[var(--landing-fg-muted)] hover:text-[var(--landing-fg)]"
            >
              Story World
            </a>
          </nav>

          <div className="mt-3 flex flex-wrap gap-2.5 border-t border-[var(--landing-border)] pt-3">
            {hasCheckedSession && isAuthenticated ? (
              <Link
                href={ROUTES.APP_HOME}
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--landing-fg)] px-4 py-2 text-xs font-semibold text-[var(--landing-bg)]"
              >
                <span>Enter Library</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href={ROUTES.LOGIN}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-full border border-[var(--landing-border)] px-4 py-2 text-xs font-medium text-[var(--landing-fg)]"
                >
                  Sign In
                </Link>
                <Link
                  href={ROUTES.SIGNUP}
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--landing-fg)] px-4 py-2 text-xs font-semibold text-[var(--landing-bg)]"
                >
                  <span>Start Reading</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
