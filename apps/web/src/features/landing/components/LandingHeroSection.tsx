"use client";

import { ArrowRight, Pause, Play, ShieldCheck, Volume2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ROUTES } from "@/constants";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useAuthStore } from "@/stores";
import { scrollToLandingSection } from "./LandingNavigation";

interface LandingHeroSectionProps {
  bookIdByTitle: Record<string, string>;
}

const PREVIEW_MODES = [
  {
    id: "narration",
    label: "Emotion narration",
    emotion: "Quiet suspense",
    pace: "0.92x",
    narrator: "Aarohi Sharma",
    language: "English (en-IN)",
    chapter: "Chapter IV · The Secret Garden",
    before: "She stood quite still inside the doorway, listening to the hush of the ivy.",
    active: "It was the sweetest, most mysterious-looking place anyone could imagine.",
    after: "The high walls were draped in sleeping stems, waiting for spring.",
    timecode: "01:42 / 03:18",
    progressPct: "54%",
  },
  {
    id: "companion",
    label: "Ask your narrator",
    emotion: "Spoiler-safe",
    pace: "1.00x",
    narrator: "Rohan Mehta",
    language: "English (en-IN)",
    chapter: "Chapter V · Frankenstein",
    before: "I saw the dull yellow eye of the creature open; it breathed hard,",
    active: "and a convulsive motion agitated its limbs.",
    after: "How can I describe my emotions at this catastrophe?",
    timecode: "02:08 / 04:05",
    progressPct: "62%",
  },
] as const;

export function LandingHeroSection({ bookIdByTitle }: LandingHeroSectionProps) {
  const prefersReducedMotion = useReducedMotion();
  const { isAuthenticated, hasCheckedSession } = useAuthStore();
  const [isPlayingPreview, setIsPlayingPreview] = useState(true);
  const [previewModeIdx, setPreviewModeIdx] = useState(0);

  const startReadingHref =
    hasCheckedSession && isAuthenticated ? ROUTES.APP_HOME : ROUTES.SIGNUP;
  const frankensteinId = bookIdByTitle["frankenstein"];
  const previewPlayerHref = frankensteinId ? ROUTES.PLAYER(frankensteinId) : ROUTES.EXPLORE;
  const activePreview = PREVIEW_MODES[previewModeIdx];

  return (
    <section
      id="home"
      aria-label="Reamora introduction"
      className="bg-[var(--landing-bg)] px-4 pb-16 pt-24 text-[var(--landing-fg)] sm:px-8 sm:pb-24 sm:pt-32"
    >
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-12">
        {/* Editorial Left Column */}
        <div className="space-y-6 lg:col-span-5">
          <p className="text-[13px] font-medium text-[var(--landing-accent)]">
            AI-narrated books and story companion
          </p>

          <div className="space-y-3">
            <h1 className="font-serif text-[42px] font-normal leading-[1.04] tracking-[-0.02em] text-[var(--landing-fg)] sm:text-[56px] lg:text-[62px]">
              Listen to more.
              <br />
              Remember more.
            </h1>

            <p className="max-w-[44ch] text-[15px] leading-relaxed text-[var(--landing-fg-muted)] sm:text-base">
              Reamora turns your uploaded PDFs, EPUBs, and public-domain classics into
              emotion-aware audio—with a narrator who understands the story and answers questions
              without spoiling what comes next.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href={startReadingHref}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--landing-accent)] px-5 text-sm font-medium text-white transition-colors duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-accent)] focus-visible:ring-offset-2"
            >
              <span>Start reading</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </Link>

            <a
              href="#library"
              onClick={(e) => {
                e.preventDefault();
                scrollToLandingSection("library", Boolean(prefersReducedMotion));
              }}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--landing-border)] bg-[var(--landing-surface)] px-5 text-sm font-medium text-[var(--landing-fg)] transition-colors duration-150 hover:border-[var(--landing-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-accent)]"
            >
              <span>Explore classics</span>
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[var(--landing-border)] pt-5 text-xs text-[var(--landing-fg-muted)]">
            <span>11 Indian languages</span>
            <span>PDF, EPUB, and TXT</span>
            <span>Spoiler-bounded Q&amp;A</span>
          </div>
        </div>

        {/* Coded Reamora Reader & Narration Preview (Right Column) */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-[var(--landing-border)] bg-[var(--landing-surface)] p-3 shadow-[0_8px_24px_rgba(28,21,32,0.06)] sm:p-4">
            {/* Window Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--landing-border)] px-2 pb-3 text-xs text-[var(--landing-fg-muted)]">
              <div className="flex items-center gap-2">
                <span className="font-medium text-[var(--landing-fg)]">
                  {activePreview.chapter}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {PREVIEW_MODES.map((mode, idx) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setPreviewModeIdx(idx)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${previewModeIdx === idx
                      ? "bg-[var(--landing-accent-soft)] text-[var(--landing-accent)]"
                      : "text-[var(--landing-fg-muted)] hover:text-[var(--landing-fg)]"
                      }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Open Book Reading Surface */}
            <div className="mt-3 rounded-xl border border-[var(--landing-border)] bg-[var(--landing-bg)] p-5 sm:p-7">
              <p className="font-serif text-[17px] leading-[1.78] text-[var(--landing-fg)] sm:text-[19px]">
                {activePreview.before}{" "}
                <mark className="rounded-sm bg-[#cbb7d4]/60 px-1 py-0.5 text-[#1c1520]">
                  {activePreview.active}
                </mark>{" "}
                {activePreview.after}
              </p>
            </div>

            {/* Integrated Narrator & Playback Strip */}
            <div className="mt-3 flex flex-col gap-3 rounded-xl border border-[var(--landing-border)] bg-[var(--landing-surface-elevated)] p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsPlayingPreview((prev) => !prev)}
                  aria-label={isPlayingPreview ? "Pause narration preview" : "Play narration preview"}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--landing-accent)] text-white transition-opacity duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-accent)]"
                >
                  {isPlayingPreview ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 fill-current translate-x-0.5" />
                  )}
                </button>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-[var(--landing-fg)]">
                      {activePreview.narrator}
                    </span>
                    <span className="text-xs text-[var(--landing-fg-muted)]">
                      {activePreview.emotion}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-3 font-mono text-[11px] tabular-nums text-[var(--landing-fg-muted)]">
                    <span>{activePreview.language}</span>
                    <span>{activePreview.pace}</span>
                    <span>{activePreview.timecode}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <span className="inline-flex items-center gap-1.5 text-xs text-[var(--landing-fg-muted)]">
                  {previewModeIdx === 1 ? (
                    <>
                      <ShieldCheck className="h-4 w-4 text-[var(--landing-accent)]" strokeWidth={1.5} />
                      <span>Chapters 1–5 only</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-4 w-4 text-[var(--landing-accent)]" strokeWidth={1.5} />
                      <span>Bulbul v4 Flash</span>
                    </>
                  )}
                </span>

                <Link
                  href={previewPlayerHref}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--landing-accent)] hover:underline"
                >
                  <span>Open in reader</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </Link>
              </div>
            </div>

            {/* Quiet Progress Track */}
            <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[var(--landing-border)]">
              <div
                className="h-full rounded-full bg-[var(--landing-accent)] transition-[width] duration-300"
                style={{ width: activePreview.progressPct }}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
