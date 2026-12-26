"use client";

import Link from "next/link";
import {
  ArrowRight,
  AudioLines,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Compass,
  Globe,
  Headphones,
  Heart,
  Home,
  Hourglass,
  Library,
  Maximize2,
  MessageSquare,
  Play,
  Settings,
  ShieldCheck,
  Sparkles,
  Volume2,
} from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { ROUTES } from "@/constants";
import { useAuthStore } from "@/stores";
import { PublicFooter, PublicHeader } from "./PublicChrome";

const FEATURE_CARDS = [
  {
    icon: Headphones,
    title: "AI Narration",
    description: "Listen to books with natural, emotion-aware voices.",
  },
  {
    icon: MessageSquare,
    title: "Ask Your Narrator",
    description: "Get answers, ask questions, and explore deeper.",
  },
  {
    icon: Sparkles,
    title: "Living Narrator",
    description: "A narrator that reacts, responds and engages.",
  },
  {
    icon: BarChart3,
    title: "Predictive Story Intelligence",
    description: "Discover what happens next, even before you do.",
  },
  {
    icon: ShieldCheck,
    title: "Spoiler Shield",
    description: "Explore freely without spoilers.",
  },
  {
    icon: Globe,
    title: "Multilingual Support",
    description: "Read and listen in your preferred language.",
  },
];

const EXPERIENCE_HIGHLIGHTS = [
  "Emotion-aware voice modulation",
  "Context-based Story Companion",
  "Seamless reading & listening",
];

const VALUE_POINTS = [
  {
    icon: Hourglass,
    label: "Save Time, Read Smarter",
  },
  {
    icon: Heart,
    label: "Understand Deeper",
  },
  {
    icon: BookOpen,
    label: "Experience More",
  },
];

const WAVEFORM_BARS = [
  28, 46, 72, 40, 88, 62, 95, 54, 78, 36, 84, 92, 48, 70, 60, 86, 42, 74, 52, 66, 38, 78, 50, 32,
];

export function LandingView() {
  const { isAuthenticated, hasCheckedSession } = useAuthStore();
  const primaryHref = hasCheckedSession && isAuthenticated ? ROUTES.APP_HOME : ROUTES.SIGNUP;
  const primaryLabel =
    hasCheckedSession && isAuthenticated ? "Continue to Library" : "Start Reading Free";

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <PublicHeader />

      <main className="flex-1 overflow-x-clip">
        {/* Hero */}
        <section className="relative isolate">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,rgba(139,92,246,0.18),transparent_58%),radial-gradient(ellipse_at_bottom_left,rgba(109,40,217,0.10),transparent_55%)] dark:bg-[radial-gradient(ellipse_at_top_right,rgba(139,92,246,0.24),transparent_58%),radial-gradient(ellipse_at_bottom_left,rgba(109,40,217,0.16),transparent_55%)]"
          />

          <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-12 px-5 pb-16 pt-10 sm:px-8 lg:grid-cols-[1.08fr_0.92fr] lg:pb-20 lg:pt-14">
            <div className="space-y-6">
              <h1 className="font-serif text-[42px] font-semibold leading-[1.06] tracking-[-0.025em] text-foreground sm:text-[54px] lg:text-[62px]">
                Every book
                <br />
                has a voice.
                <span className="mt-1 block font-normal italic text-primary">
                  Every reader
                  <br />
                  has a companion.
                </span>
              </h1>

              <div
                aria-hidden="true"
                className="h-1 w-44 rounded-full bg-gradient-to-r from-primary/70 via-primary/35 to-transparent"
              />

              <p className="max-w-[48ch] text-base leading-relaxed text-muted-foreground sm:text-[17px]">
                Reamora is an AI-powered reading platform that brings stories to life with
                emotion-aware narration, intelligent conversations and more.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  href={primaryHref}
                  className="inline-flex items-center gap-2.5 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:-translate-y-0.5 hover:bg-[var(--reamora-accent-hover)]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{primaryLabel}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <Link
                  href={ROUTES.FEATURES}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-card/85 px-6 py-3 text-sm font-medium text-foreground shadow-sm backdrop-blur-sm transition-colors hover:bg-muted"
                >
                  <Sparkles className="h-4 w-4 text-primary" />
                  <span>Explore Features</span>
                </Link>
              </div>
            </div>

            {/* Atmospheric Arched Illustration + Floating Callouts */}
            <div className="relative mx-auto w-full max-w-[490px] py-4">
              <div
                aria-hidden="true"
                className="absolute -inset-6 -z-10 rounded-full bg-primary/15 blur-3xl dark:bg-primary/20"
              />

              <div className="relative overflow-hidden rounded-t-[180px] rounded-b-[28px] border border-primary/25 bg-card/80 p-2.5 shadow-2xl shadow-primary/15 backdrop-blur-sm">
                <div className="aspect-[4/4.2] overflow-hidden rounded-t-[170px] rounded-b-[20px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/welcome-artwork.jpg"
                    alt="Reamora atmospheric reading sanctuary"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>

              {/* Floating Pill 1 */}
              <div className="mt-4 flex flex-wrap justify-center gap-2.5 sm:mt-0">
                <div className="inline-flex items-center gap-2.5 rounded-2xl border border-primary/20 bg-card/90 px-3.5 py-2 text-xs font-medium text-foreground shadow-lg backdrop-blur-md sm:absolute sm:-left-6 sm:top-16">
                  <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-primary/15 text-primary">
                    <AudioLines className="h-4 w-4" />
                  </span>
                  <span>Emotion-Aware Narration</span>
                </div>

                {/* Floating Pill 2 */}
                <div className="inline-flex items-center gap-2.5 rounded-2xl border border-primary/20 bg-card/90 px-3.5 py-2 text-xs font-medium text-foreground shadow-lg backdrop-blur-md sm:absolute sm:-left-10 sm:top-44">
                  <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-primary/15 text-primary">
                    <MessageSquare className="h-4 w-4" />
                  </span>
                  <span>Ask Your Narrator</span>
                </div>

                {/* Floating Pill 3 */}
                <div className="inline-flex items-center gap-2.5 rounded-2xl border border-primary/20 bg-card/90 px-3.5 py-2 text-xs font-medium text-foreground shadow-lg backdrop-blur-md sm:absolute sm:-right-4 sm:bottom-16">
                  <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-primary/15 text-primary">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <span>Predictive Story Intelligence</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature Grid */}
        <section className="mx-auto max-w-[1200px] px-5 py-12 sm:px-8 lg:py-16">
          <div className="mb-10 flex items-center justify-center gap-4">
            <span className="hidden h-px w-20 bg-gradient-to-r from-transparent to-border sm:block" />
            <h2 className="text-center font-serif text-2xl font-semibold tracking-[-0.015em] text-foreground sm:text-3xl">
              Discover a Smarter Way to Read
            </h2>
            <span className="hidden h-px w-20 bg-gradient-to-l from-transparent to-border sm:block" />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
            {FEATURE_CARDS.map((feature) => {
              const Icon = feature.icon;
              return (
                <article
                  key={feature.title}
                  className="group rounded-2xl border border-primary/15 bg-card/75 p-6 text-center shadow-sm backdrop-blur-sm transition-all hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-md hover:shadow-primary/10"
                >
                  <div className="mx-auto mb-3.5 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary/15">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-semibold text-foreground">{feature.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {feature.description}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Interactive Preview Showcase */}
        <section className="relative mx-auto max-w-[1200px] px-5 py-14 sm:px-8 lg:py-20">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
            {/* Stylized App Preview Card */}
            <div className="relative">
              <div
                aria-hidden="true"
                className="absolute -inset-6 -z-10 rounded-3xl bg-primary/15 blur-2xl dark:bg-primary/20"
              />

              <div className="overflow-hidden rounded-3xl border border-primary/20 bg-card/90 p-4 shadow-2xl shadow-primary/15 backdrop-blur-md sm:p-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-[118px_1fr]">
                  {/* Mini Sidebar */}
                  <div className="hidden flex-col justify-between rounded-2xl border border-border/70 bg-background/70 p-3 sm:flex">
                    <div className="space-y-3">
                      <Logo compact />
                      <div className="space-y-1.5 text-xs">
                        <div className="flex items-center gap-2 rounded-lg bg-primary/12 px-2 py-1.5 font-medium text-primary">
                          <Home className="h-3.5 w-3.5" />
                          <span>Home</span>
                        </div>
                        <div className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-muted-foreground">
                          <Compass className="h-3.5 w-3.5" />
                          <span>Explore</span>
                        </div>
                        <div className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-muted-foreground">
                          <Library className="h-3.5 w-3.5" />
                          <span>Library</span>
                        </div>
                        <div className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-muted-foreground">
                          <Settings className="h-3.5 w-3.5" />
                          <span>Settings</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Book Preview Panel */}
                  <div className="flex flex-col justify-between rounded-2xl border border-border/70 bg-background/75 p-4">
                    <div className="flex flex-col gap-4 sm:flex-row">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/images/covers/dune.svg"
                        alt="Dune book cover preview"
                        className="h-36 w-24 shrink-0 rounded-xl border border-border object-cover shadow-md"
                      />
                      <div className="min-w-0 flex-1 space-y-2">
                        <div>
                          <h3 className="font-serif text-lg font-semibold text-foreground">Dune</h3>
                          <p className="text-xs text-muted-foreground">Frank Herbert</p>
                        </div>
                        <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                          A beginning is the time for taking the most delicate care that the
                          balances are correct across Arrakis.
                        </p>
                        <div className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground shadow-sm">
                          <Play className="h-3 w-3 fill-current" />
                          <span>Play Narration</span>
                        </div>
                        <div
                          aria-hidden="true"
                          className="flex h-6 items-end gap-1 pt-1"
                        >
                          {WAVEFORM_BARS.map((height, idx) => (
                            <span
                              key={idx}
                              className="w-1 rounded-full bg-primary/45"
                              style={{ height: `${Math.max(20, height)}%` }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2 border-t border-border/70 pt-3">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div className="h-full w-[38%] rounded-full bg-primary" />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>12:34 / 45:20</span>
                        <div className="flex items-center gap-3 font-medium text-foreground/80">
                          <span>1x</span>
                          <Volume2 className="h-3.5 w-3.5" />
                          <Maximize2 className="h-3.5 w-3.5" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Experience Copy */}
            <div className="space-y-5">
              <span className="inline-flex rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-medium text-primary">
                More Than Just Reading
              </span>

              <h2 className="font-serif text-3xl font-semibold leading-tight tracking-[-0.02em] text-foreground sm:text-4xl">
                An Interactive
                <br />
                Reading Experience
              </h2>

              <p className="max-w-[46ch] text-base leading-relaxed text-muted-foreground">
                Dive into stories with expressive narration, ask questions, and experience the
                magic of AI-powered storytelling.
              </p>

              <ul className="space-y-2.5">
                {EXPERIENCE_HIGHLIGHTS.map((item) => (
                  <li key={item} className="flex items-center gap-2.5 text-sm font-medium text-foreground">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-2">
                <Link
                  href={ROUTES.EXPLORE}
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground shadow-md shadow-primary/20 transition-colors hover:bg-[var(--reamora-accent-hover)]"
                >
                  <span>Explore Books</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Why Reamora Section */}
        <section className="mx-auto max-w-[1200px] px-5 py-14 sm:px-8 lg:py-20">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[0.95fr_1.05fr]">
            <div className="space-y-5">
              <span className="inline-flex rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-medium text-primary">
                Why Reamora?
              </span>

              <h2 className="font-serif text-3xl font-semibold leading-tight tracking-[-0.02em] text-foreground sm:text-4xl">
                Because Stories
                <br />
                Deserve More
              </h2>

              <p className="max-w-[44ch] text-base leading-relaxed text-muted-foreground">
                In a world of endless content, Reamora helps you truly connect with what you read.
              </p>

              <ul className="space-y-3 pt-1">
                {VALUE_POINTS.map((point) => {
                  const Icon = point.icon;
                  return (
                    <li key={point.label} className="flex items-center gap-3 text-sm font-medium text-foreground">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span>{point.label}</span>
                    </li>
                  );
                })}
              </ul>

              <div className="pt-2">
                <Link
                  href={primaryHref}
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground shadow-md shadow-primary/20 transition-colors hover:bg-[var(--reamora-accent-hover)]"
                >
                  <span>Join the Journey</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            {/* Fanned Real Book Covers */}
            <div className="relative flex items-center justify-center py-8">
              <div
                aria-hidden="true"
                className="absolute h-64 w-80 rounded-full bg-primary/18 blur-3xl dark:bg-primary/25"
              />
              <div className="relative flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/covers/1984.svg"
                  alt="1984 cover"
                  className="-mr-6 h-48 w-32 -rotate-6 rounded-xl border border-border/80 object-cover shadow-xl sm:h-56 sm:w-40"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/covers/alchemist.svg"
                  alt="The Alchemist cover"
                  className="z-10 -translate-y-3 h-52 w-36 rounded-xl border border-border/80 object-cover shadow-2xl sm:h-60 sm:w-44"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/covers/dune.svg"
                  alt="Dune cover"
                  className="-ml-6 h-48 w-32 rotate-6 rounded-xl border border-border/80 object-cover shadow-xl sm:h-56 sm:w-40"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Bottom CTA Banner */}
        <section className="mx-auto max-w-[1200px] px-5 pb-16 sm:px-8 lg:pb-20">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#2c1944] via-[#4a2b6e] to-[#7448a4] px-7 py-10 text-white shadow-2xl shadow-primary/25 sm:px-12 sm:py-12">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/15 blur-3xl"
            />
            <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
              <div className="space-y-2">
                <h2 className="font-serif text-2xl font-semibold tracking-[-0.015em] sm:text-3xl">
                  Ready to experience the future of reading?
                </h2>
                <p className="text-sm text-white/80 sm:text-base">
                  Join Reamora today and let stories come alive.
                </p>
              </div>

              <Link
                href={primaryHref}
                className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#2c1944] shadow-lg transition-transform hover:-translate-y-0.5"
              >
                <span>Get Started Free</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
