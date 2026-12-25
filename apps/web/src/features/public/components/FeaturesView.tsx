"use client";

import Link from "next/link";
import {
  ArrowRight,
  AudioLines,
  BookmarkCheck,
  Database,
  FileText,
  Languages,
  Mic,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { ROUTES } from "@/constants";
import { PublicFooter, PublicHeader } from "./PublicChrome";

const FEATURES = [
  {
    icon: FileText,
    title: "Sarvam Document AI Ingestion",
    badge: "Parsing",
    description:
      "Multi-page PDFs uploaded to your private Supabase Storage bucket are parsed into structured chapters, pages, and sentence-aligned narration segments.",
  },
  {
    icon: AudioLines,
    title: "Cached Server-Side Bulbul Narration",
    badge: "Playback",
    description:
      "Audio segments are generated once on the NestJS API via Bulbul v4 Flash and stored securely in Supabase Storage for instantaneous playback and resume.",
  },
  {
    icon: BookmarkCheck,
    title: "Chapter ToC & Second-Level Resume",
    badge: "Progress",
    description:
      "Jump seamlessly between chapters via the Table of Contents drawer while Reamora saves and restores both segment position and exact audioOffsetSeconds.",
  },
  {
    icon: ShieldCheck,
    title: "PostgreSQL pgvector Spoiler Shield",
    badge: "Companion",
    description:
      "Semantic retrieval queries only segments inside your verified reading progress boundary—preventing accidental plot spoilers unless explicitly allowed.",
  },
  {
    icon: Sparkles,
    title: "Spoken Companion Replies",
    badge: "Dialogue",
    description:
      "Hear answers from your Story Companion read aloud in your chosen Companion Voice powered by Sarvam-105B and Bulbul speech synthesis.",
  },
  {
    icon: Languages,
    title: "Mayura Translation & Saaras Voice Input",
    badge: "Multilingual",
    description:
      "Translate excerpts without mutating original prose via Mayura, or dictate notes and voice questions through Saaras speech-to-text.",
  },
  {
    icon: Database,
    title: "Private Per-User Library Vault",
    badge: "Security",
    description:
      "Every book, conversation, reading progress state, and cached audio track is isolated per Supabase authenticated user on the API server.",
  },
  {
    icon: Mic,
    title: "Flexible Companion Personalities",
    badge: "Modes",
    description:
      "Switch smoothly between Silent, Balanced, and Talkative modes with persisted dark/light themes, speeds, and preferred voices.",
  },
];

export function FeaturesView() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <PublicHeader />

      <main className="mx-auto w-full max-w-[1160px] flex-1 px-5 py-14 sm:px-8">
        <section className="max-w-[64ch] space-y-3 pb-12">
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-muted-foreground">
            PLATFORM CAPABILITIES
          </p>
          <h1 className="font-serif text-4xl font-medium tracking-[-0.02em] text-foreground sm:text-5xl">
            Every detail built for attentive reading & listening.
          </h1>
          <p className="text-base leading-relaxed text-muted-foreground">
            Reamora connects private document storage, semantic vector indexing, neural speech, and
            literary AI conversation in one cohesive workflow.
          </p>
        </section>

        <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {FEATURES.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.title}
                className="rounded-xl border border-border bg-card p-6 transition-colors hover:border-foreground/25"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="rounded-full bg-secondary px-3 py-0.5 text-[11px] font-medium text-secondary-foreground">
                    {item.badge}
                  </span>
                  <Icon className="h-4 w-4 text-primary" strokeWidth={1.75} />
                </div>
                <h2 className="font-serif text-2xl font-medium text-foreground">{item.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </article>
            );
          })}
        </section>

        <section className="mt-12 flex flex-col items-start justify-between gap-4 rounded-xl border border-border bg-card p-7 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-serif text-2xl font-medium text-foreground">
              Ready to upload your first book?
            </h2>
            <p className="text-sm text-muted-foreground">
              Create your account and customize your narrator & companion preferences in under a
              minute.
            </p>
          </div>
          <Link
            href={ROUTES.SIGNUP}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
          >
            <span>Get started</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
