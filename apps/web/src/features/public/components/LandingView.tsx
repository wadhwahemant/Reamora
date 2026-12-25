"use client";

import Link from "next/link";
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  FileText,
  Languages,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { ROUTES } from "@/constants";
import { NARRATORS_MOCK } from "@/features/narrators";
import { useAuthStore } from "@/stores";
import { PublicFooter, PublicHeader } from "./PublicChrome";

const CORE_PILLARS = [
  {
    number: "01",
    icon: FileText,
    title: "Layout-Aware PDF Extraction",
    description:
      "Sarvam Document AI transforms your personal books and papers into clean chapters, page boundaries, and narration-ready segments stored privately in Supabase Storage.",
  },
  {
    number: "02",
    icon: AudioLines,
    title: "Neural Voices Cached Server-Side",
    description:
      "Listen with six natural Indian English and Hindi narrators via Bulbul neural speech synthesis. Generated audio is cached safely so replaying chapters is instant.",
  },
  {
    number: "03",
    icon: ShieldCheck,
    title: "Spoiler-Shield Story Companion",
    description:
      "Ask about themes, characters, or vocabulary as you listen. pgvector retrieval is strictly capped by your persisted reading progress unless you invite spoilers.",
  },
];

export function LandingView() {
  const { isAuthenticated, hasCheckedSession } = useAuthStore();

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <PublicHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto grid max-w-[1160px] grid-cols-1 items-center gap-10 px-5 pb-16 pt-12 sm:px-8 lg:grid-cols-[1.2fr_0.9fr] lg:py-20">
          <div className="space-y-6">
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-muted-foreground">
              AI AUDIOBOOKS · SPOILER-FREE COMPANION
            </p>

            <h1 className="font-serif text-4xl font-medium leading-[1.06] tracking-[-0.02em] text-foreground sm:text-5xl lg:text-[56px]">
              Turn any book into a quiet, intelligent listening sanctuary.
            </h1>

            <p className="max-w-[54ch] text-base leading-relaxed text-muted-foreground sm:text-[17px]">
              Upload your PDFs, follow synchronised reading passages alongside expressive neural
              narration, and converse with an AI companion that only knows up to the exact chapter
              you have heard.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                href={hasCheckedSession && isAuthenticated ? ROUTES.APP_HOME : ROUTES.SIGNUP}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-[var(--reamora-accent-hover)]"
              >
                <span>
                  {hasCheckedSession && isAuthenticated
                    ? "Continue to Library"
                    : "Start Listening Free"}
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                href={ROUTES.FEATURES}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-6 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                <span>Explore Features</span>
              </Link>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-5">
            <div className="aspect-[4/3] overflow-hidden rounded-lg border border-border/70 bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/welcome-artwork.jpg"
                alt="Reamora literary arch and botanical artwork"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-border/80 pt-3.5">
              <div>
                <p className="font-serif text-lg font-medium text-foreground">
                  Listen to more. Remember more.
                </p>
                <p className="text-xs text-muted-foreground">
                  Private library vault · Synchronised reading position & audio offset
                </p>
              </div>
              <BookOpen className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.6} />
            </div>
          </div>
        </section>

        {/* Three Editorial Pillars */}
        <section className="border-y border-border bg-card/50 py-14 sm:py-16">
          <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
            <div className="mb-10 max-w-[54ch] space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
                DESIGNED FOR DEEP READING
              </p>
              <h2 className="font-serif text-3xl font-medium tracking-[-0.01em] text-foreground sm:text-4xl">
                Built around comprehension, not clutter.
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {CORE_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <article
                    key={pillar.number}
                    className="flex flex-col rounded-xl border border-border bg-card p-6"
                  >
                    <div className="mb-4 flex items-center justify-between">
                      <span className="font-serif text-sm italic text-primary">
                        {pillar.number}
                      </span>
                      <Icon className="h-4 w-4 text-primary" strokeWidth={1.75} />
                    </div>
                    <h3 className="font-serif text-xl font-medium text-foreground">
                      {pillar.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {pillar.description}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Voice Showcase */}
        <section className="mx-auto max-w-[1160px] px-5 py-14 sm:px-8 sm:py-16">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
                CURATED NARRATORS & COMPANION VOICES
              </p>
              <h2 className="font-serif text-3xl font-medium tracking-[-0.01em] text-foreground">
                Voices tailored to every genre
              </h2>
            </div>

            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Languages className="h-3.5 w-3.5 text-primary" /> English & Hindi
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-primary" /> Spoken Companion replies
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {NARRATORS_MOCK.map((n) => (
              <div
                key={n.id}
                className="flex items-center gap-3.5 rounded-xl border border-border bg-card p-4"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={n.portraitUrl}
                  alt={n.name}
                  className="h-12 w-12 shrink-0 rounded-full border border-border object-cover"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-serif text-lg font-medium text-foreground">
                      {n.name}
                    </p>
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground">
                      {n.languageCode}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-xs text-muted-foreground">{n.description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
