"use client";

import Link from "next/link";
import { ArrowRight, BookMarked, Lock, Sparkles } from "lucide-react";
import { ROUTES } from "@/constants";
import { PublicFooter, PublicHeader } from "./PublicChrome";

export function AboutView() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <PublicHeader />

      <main className="mx-auto w-full max-w-[920px] flex-1 space-y-10 px-5 py-14 sm:px-8">
        <section className="space-y-3 border-b border-border pb-8">
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-muted-foreground">
            ABOUT REAMORA
          </p>
          <h1 className="font-serif text-4xl font-medium tracking-[-0.02em] text-foreground sm:text-5xl">
            A calm literary companion in the age of noise.
          </h1>
          <p className="font-serif text-xl italic text-primary">
            Listen to more. Remember more.
          </p>
        </section>

        <section className="space-y-5 text-base leading-relaxed text-foreground/90">
          <p>
            Long-form books deserve space, rhythm, and focus. Reamora pairs typographic restraint
            with neural narration and context-aware AI so you can read effortlessly with your eyes
            or ears—and pause anytime to unpack a difficult paragraph, character lineage, or subtle
            theme without risking spoilers from later chapters.
          </p>
          <p className="text-muted-foreground">
            Every PDF, narration audio segment, and Story Companion conversation in your Reamora
            library lives inside your private server-verified account powered by Supabase Auth,
            PostgreSQL with <code className="rounded bg-muted px-1.5 py-0.5 text-xs">pgvector</code>
            , Supabase Storage, and Sarvam AI models.
          </p>
        </section>

        <section className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-card p-5">
            <BookMarked className="mb-3 h-5 w-5 text-primary" />
            <h2 className="font-serif text-xl font-medium">Faithful to the Text</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Translations and companion citations never overwrite or alter the original author’s
              words.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <Lock className="mb-3 h-5 w-5 text-primary" />
            <h2 className="font-serif text-xl font-medium">Private by Architecture</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Authenticated REST APIs keep keys server-side and scope storage access strictly per
              reader.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <Sparkles className="mb-3 h-5 w-5 text-primary" />
            <h2 className="font-serif text-xl font-medium">Built for Indic Voices</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Powered end-to-end by Sarvam Document AI, Bulbul narration, Saaras voice, Mayura, and
              Sarvam-105B.
            </p>
          </div>
        </section>

        <div className="flex items-center gap-3 pt-2">
          <Link
            href={ROUTES.SIGNUP}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
          >
            <span>Join Reamora</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href={ROUTES.FEATURES}
            className="rounded-full border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
          >
            Explore Features
          </Link>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
