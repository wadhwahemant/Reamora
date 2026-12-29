"use client";

import { ArrowRight, ExternalLink } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { ROUTES } from "@/constants";
import { DEVELOPERS, DeveloperSocialLinks } from "./DeveloperSocialLinks";
import { scrollToLandingSection } from "./LandingNavigation";

interface FooterLinkItem {
  label: string;
  href: string;
  sectionId?: string;
  external?: boolean;
}

interface FooterColumn {
  heading: string;
  links: readonly FooterLinkItem[];
}

const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    heading: "Landing",
    links: [
      { label: "Home", href: "#home", sectionId: "home" },
      { label: "About", href: "#about", sectionId: "about" },
      { label: "Features", href: "#features", sectionId: "features" },
      { label: "Library", href: "#library", sectionId: "library" },
      { label: "Story World", href: "#story-world", sectionId: "story-world" },
      { label: "How It Works", href: "#how-it-works", sectionId: "how-it-works" },
      { label: "Developers", href: "#developers", sectionId: "developers" },
    ],
  },
  {
    heading: "Application",
    links: [
      { label: "Discover Books", href: ROUTES.EXPLORE },
      { label: "My Library", href: ROUTES.LIBRARY },
      { label: "AI Narrators", href: ROUTES.NARRATORS },
      { label: "Reading Sanctuary", href: ROUTES.APP_HOME },
      { label: "Reader Preferences", href: ROUTES.SETTINGS },
    ],
  },
  {
    heading: "Resources",
    links: [
      {
        label: "GitHub Repository",
        href: "https://github.com/wadhwahemant/Reamora",
        external: true,
      },
      {
        label: "Documentation",
        href: "https://github.com/wadhwahemant/Reamora#readme",
        external: true,
      },
      { label: "Sign In", href: ROUTES.LOGIN },
      { label: "Create Account", href: ROUTES.SIGNUP },
    ],
  },
] as const;

function ReamoraColophonEmblem() {
  return (
    <svg
      width="32"
      height="28"
      viewBox="0 0 36 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="h-6 w-7"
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

/**
 * Editorial, book-inspired closing footer (Section 09, `#contact`).
 * All landing section links scroll smoothly within `/` with zero redirects
 * to retired pages.
 */
export function LandingFooter() {
  const prefersReducedMotion = useReducedMotion();

  const content = (
    <div className="mx-auto max-w-[1200px] px-4 pb-10 pt-12 sm:px-8 sm:pb-12 sm:pt-16 lg:pt-20">
      {/* Ornamental Book Colophon Divider */}
      <div className="mb-10 flex items-center gap-4 sm:mb-14" aria-hidden="true">
        <div className="h-px flex-1 bg-[var(--landing-border)]" />
        <span className="text-[var(--landing-accent)]">
          <ReamoraColophonEmblem />
        </span>
        <div className="h-px flex-1 bg-[var(--landing-border)]" />
      </div>

      <div className="grid grid-cols-1 gap-12 lg:grid-cols-[1.25fr_1.75fr] lg:gap-16">
        <div className="space-y-5">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              scrollToLandingSection("home", Boolean(prefersReducedMotion));
            }}
            className="inline-flex items-center gap-2.5 text-[var(--landing-fg)]"
          >
            <span className="text-[var(--landing-accent)]">
              <ReamoraColophonEmblem />
            </span>
            <span className="font-serif text-xl font-semibold tracking-[0.12em] uppercase">
              Reamora
            </span>
          </a>

          <p className="font-serif text-2xl italic leading-snug text-[var(--landing-fg)] sm:text-[26px]">
            &ldquo;Every page holds a world.&rdquo;
          </p>

          <p className="max-w-[40ch] text-sm leading-relaxed text-[var(--landing-fg-muted)]">
            Discover books, experience expressive AI-powered narration and explore stories through
            your personal AI Story Companion.
          </p>

          <div className="pt-1">
            <a
              href="#enter-reamora"
              onClick={(e) => {
                e.preventDefault();
                scrollToLandingSection("enter-reamora", Boolean(prefersReducedMotion));
              }}
              className="group inline-flex items-center gap-2 rounded-full border border-[var(--landing-border)] bg-[var(--landing-footer-surface)] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--landing-fg)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--landing-accent)]"
            >
              <span>Enter Your Reading Room</span>
              <ArrowRight className="h-3.5 w-3.5 text-[var(--landing-accent)] transition-transform duration-200 group-hover:translate-x-0.5" />
            </a>
          </div>
        </div>

        <nav
          aria-label="Footer navigation"
          className="grid grid-cols-1 gap-8 sm:grid-cols-3 sm:gap-10"
        >
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.heading} className="space-y-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--landing-accent)]">
                {col.heading}
              </h3>
              <ul className="space-y-2.5 text-sm">
                {col.links.map((item) => (
                  <li key={item.label}>
                    {item.external ? (
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noreferrer"
                        className="group inline-flex items-center gap-1.5 text-[var(--landing-fg-muted)] transition-colors hover:text-[var(--landing-fg)]"
                      >
                        <span className="relative after:absolute after:bottom-0 after:left-0 after:h-px after:w-full after:origin-left after:scale-x-0 after:bg-[var(--landing-accent)] after:transition-transform after:duration-200 group-hover:after:scale-x-100">
                          {item.label}
                        </span>
                        <ExternalLink className="h-3 w-3 opacity-70" />
                      </a>
                    ) : item.sectionId ? (
                      <a
                        href={item.href}
                        onClick={(e) => {
                          e.preventDefault();
                          scrollToLandingSection(item.sectionId!, Boolean(prefersReducedMotion));
                        }}
                        className="group inline-block text-[var(--landing-fg-muted)] transition-colors hover:text-[var(--landing-fg)]"
                      >
                        <span className="relative after:absolute after:bottom-0 after:left-0 after:h-px after:w-full after:origin-left after:scale-x-0 after:bg-[var(--landing-accent)] after:transition-transform after:duration-200 group-hover:after:scale-x-100">
                          {item.label}
                        </span>
                      </a>
                    ) : (
                      <Link
                        href={item.href}
                        className="group inline-block text-[var(--landing-fg-muted)] transition-colors hover:text-[var(--landing-fg)]"
                      >
                        <span className="relative after:absolute after:bottom-0 after:left-0 after:h-px after:w-full after:origin-left after:scale-x-0 after:bg-[var(--landing-accent)] after:transition-transform after:duration-200 group-hover:after:scale-x-100">
                          {item.label}
                        </span>
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom Colophon: Copyright, Developers & Configured GitHub Link */}
      <div className="mt-14 flex flex-col items-start justify-between gap-5 border-t border-[var(--landing-border)] pt-7 text-xs text-[var(--landing-fg-muted)] sm:flex-row sm:items-center">
        <div className="space-y-2.5">
          <p>&copy; 2026 Reamora. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {DEVELOPERS.map((dev) => (
              <div key={dev.name} className="inline-flex items-center gap-2">
                <a
                  href="#developers"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToLandingSection("developers", Boolean(prefersReducedMotion));
                  }}
                  className="font-medium text-[var(--landing-fg)] underline-offset-4 hover:underline"
                >
                  {dev.name}
                </a>
                <DeveloperSocialLinks
                  developer={dev}
                  size="sm"
                  surfaceClassName="bg-[var(--landing-footer-surface)]"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <a
            href="#about"
            onClick={(e) => {
              e.preventDefault();
              scrollToLandingSection("about", Boolean(prefersReducedMotion));
            }}
            className="transition-colors hover:text-[var(--landing-fg)]"
          >
            About
          </a>
          <a
            href="#features"
            onClick={(e) => {
              e.preventDefault();
              scrollToLandingSection("features", Boolean(prefersReducedMotion));
            }}
            className="transition-colors hover:text-[var(--landing-fg)]"
          >
            Features
          </a>
          <a
            href="https://github.com/wadhwahemant/Reamora"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 transition-colors hover:text-[var(--landing-fg)]"
          >
            <span>GitHub</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );

  return (
    <footer
      id="contact"
      className="reamora-landing-section border-t border-[var(--landing-border)] bg-[var(--landing-footer-bg)] text-[var(--landing-fg)] transition-colors duration-200"
    >
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.45, ease: "easeOut" }}
      >
        {content}
      </motion.div>
    </footer>
  );
}
