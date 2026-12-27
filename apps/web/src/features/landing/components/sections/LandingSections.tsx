"use client";

import {
  ArrowRight,
  AudioLines,
  BookmarkCheck,
  BookmarkPlus,
  BookMarked,
  Compass,
  FolderOpen,
  Loader2,
  Lock,
  MessageSquare,
  Mic,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useMagicTransition } from "@/components/shared/ReamoraMagicTransition";
import { ROUTES } from "@/constants";
import { services } from "@/services";
import type { CatalogueBookItem } from "@/services/rest/catalogue.rest";
import { useAuthStore } from "@/stores";
import { TUNNEL_BOOKS } from "../../data/tunnel-books";
import { LandingFooter } from "../LandingFooter";
import { StoryWorldScene } from "../scenes/StoryWorldScene";

const PLATFORM_CAPABILITIES = [
  {
    number: "01",
    icon: AudioLines,
    title: "AI-Powered Narration",
    subtitle: "Natural voices · English & Hindi",
    description:
      "Listen to expressive multi-voice narration powered by Bulbul v4 Flash with adjustable playback speed (0.75x–2x) and server-side caching in Supabase Storage for instant resume.",
  },
  {
    number: "02",
    icon: BookMarked,
    title: "Intelligent Reader Studio",
    subtitle: "Structured prose · Custom typography",
    description:
      "Multi-format PDF, EPUB, and TXT ingestion extracts clean chapters and pages, paired with customizable reading presets, chapter Table of Contents, and second-level progress saving.",
  },
  {
    number: "03",
    icon: MessageSquare,
    title: "AI Story Companion",
    subtitle: "Context-aware · Spoiler-protected",
    description:
      "Ask questions about characters, plot threads, and motifs powered by Sarvam 105B and PostgreSQL pgvector retrieval—strictly bounded to chapters you have already reached.",
  },
  {
    number: "04",
    icon: Mic,
    title: "Voice Interaction",
    subtitle: "English · Hindi · Hinglish",
    description:
      "Speak naturally to your Story Companion via Saaras v4 speech-to-text, edit your transcript if needed, and hear replies spoken aloud in your preferred Companion Voice.",
  },
  {
    number: "05",
    icon: FolderOpen,
    title: "Personal Library",
    subtitle: "Upload · Organize · Track",
    description:
      "Upload your own books and documents into your private per-user vault, organize custom collections and playlists, and keep reading positions synchronized across devices.",
  },
  {
    number: "06",
    icon: Compass,
    title: "Discover and Explore",
    subtitle: "Curated public catalogue",
    description:
      "Browse Reamora's public catalogue by genre or featured collection and add timeless works straight into your personal reading sanctuary.",
  },
] as const;

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    label: "DISCOVER",
    description:
      "Find a book in Reamora's curated public catalogue or upload your own PDF, EPUB, or TXT document.",
  },
  {
    step: "02",
    label: "EXPERIENCE",
    description:
      "Read inside a calm, customizable Reader Studio and listen effortlessly with AI-powered Bulbul v4 Flash narration.",
  },
  {
    step: "03",
    label: "EXPLORE",
    description:
      "Ask your Story Companion questions by text or voice about characters and events—always protected from future spoilers.",
  },
  {
    step: "04",
    label: "REMEMBER",
    description:
      "Build a deeper understanding of the books you experience, revisit chapters anytime, and retain every story.",
  },
] as const;

const DEVELOPERS = [
  {
    name: "Hemant Wadhwa",
    initials: "HW",
    role: "Developer",
  },
  {
    name: "Tathagat Aryan",
    initials: "TA",
    role: "Developer",
  },
] as const;

interface LibraryShowcaseProps {
  catalogueByTitle: Record<string, CatalogueBookItem>;
}

/**
 * Unified Landing Page Sections 02–09:
 * 02 About (#about) -> 03 Features (#features) -> 04 Explore Library (#library)
 * -> 05 Cinematic Story World (#story-world) -> 06 How It Works (#how-it-works)
 * -> 07 Developers (#developers) -> 08 Final CTA (#cta) -> 09 Footer (#contact).
 */
export function LandingSections({ catalogueByTitle }: LibraryShowcaseProps) {
  const router = useRouter();
  const { startRedirectMagic } = useMagicTransition();
  const { isAuthenticated, hasCheckedSession } = useAuthStore();
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const startReadingHref =
    hasCheckedSession && isAuthenticated ? ROUTES.APP_HOME : ROUTES.SIGNUP;

  const handleAddToLibrary = async (title: string, fallbackId: string) => {
    const matched = catalogueByTitle[title.toLowerCase()];

    if (!isAuthenticated) {
      toast.info("Sign in to save books to your personal Reamora library.");
      startRedirectMagic("Opening your reading door...");
      router.push(`${ROUTES.LOGIN}?next=${encodeURIComponent(ROUTES.EXPLORE)}`);
      return;
    }

    if (!matched) {
      startRedirectMagic("Entering the public catalogue...");
      router.push(`${ROUTES.EXPLORE}?search=${encodeURIComponent(title)}`);
      return;
    }

    setBusyId(fallbackId);
    try {
      await services.catalogue.addToLibrary(matched.id);
      setAddedIds((prev) => ({ ...prev, [fallbackId]: true }));
      toast.success(`Added "${title}" to your library.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add book to library.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      {/* SECTION 02 — ABOUT REAMORA */}
      <section
        id="about"
        className="reamora-landing-section border-t border-[var(--landing-border)] bg-[var(--landing-bg-secondary)] px-4 py-16 text-[var(--landing-fg)] transition-colors duration-200 sm:px-8 sm:py-24 lg:py-32"
      >
        <div className="mx-auto max-w-[1200px]">
          <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="space-y-6">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--landing-accent)]">
                02 — About Reamora
              </p>
              <h2 className="font-serif text-4xl font-semibold leading-[1.08] tracking-[-0.02em] text-[var(--landing-fg)] sm:text-5xl lg:text-6xl">
                READING, REIMAGINED.
              </h2>
              <p className="max-w-[56ch] text-base leading-relaxed text-[var(--landing-fg-muted)] sm:text-lg">
                Reamora transforms books and documents into immersive, narrated experiences. Read,
                listen, explore and interact with your stories through AI-powered technology.
              </p>
              <p className="max-w-[56ch] text-sm leading-relaxed text-[var(--landing-fg-muted)] sm:text-base">
                Built on a listening-first philosophy, Reamora gives long-form books the space,
                rhythm, and calm focus they deserve—pairing typographic clarity with expressive
                neural narration and spoiler-bounded AI dialogue so you can read with your eyes or
                ears and never lose the thread of a story.
              </p>
            </div>

            <div
              className="space-y-6 rounded-2xl border border-[var(--landing-border)] bg-[var(--landing-surface)] p-7 sm:p-9"
              style={{ boxShadow: "var(--landing-card-shadow)" }}
            >
              <p className="font-serif text-xl italic leading-relaxed text-[var(--landing-fg)] sm:text-2xl">
                &ldquo;A calm literary sanctuary in the age of noise—listen to more, remember
                more.&rdquo;
              </p>

              <div className="space-y-4 border-t border-[var(--landing-border)] pt-6 text-sm">
                <div className="flex items-start gap-3">
                  <BookMarked className="mt-0.5 h-4 w-4 shrink-0 text-[var(--landing-accent)]" />
                  <div>
                    <p className="font-medium text-[var(--landing-fg)]">Faithful to the Text</p>
                    <p className="text-xs leading-relaxed text-[var(--landing-fg-muted)]">
                      Translations and companion answers never alter or overwrite the author&apos;s
                      original words.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--landing-accent)]" />
                  <div>
                    <p className="font-medium text-[var(--landing-fg)]">Private by Architecture</p>
                    <p className="text-xs leading-relaxed text-[var(--landing-fg-muted)]">
                      Books, audio caches, and conversations stay isolated per authenticated reader
                      via Supabase Auth and private storage.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--landing-accent)]" />
                  <div>
                    <p className="font-medium text-[var(--landing-fg)]">
                      End-to-End Sarvam AI Pipeline
                    </p>
                    <p className="text-xs leading-relaxed text-[var(--landing-fg-muted)]">
                      Document AI, Bulbul v4 Flash, Sarvam 105B, embeddinggemma-2, and Saaras v4
                      working seamlessly together.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 03 — FEATURES (ACTUAL IMPLEMENTED CAPABILITIES) */}
      <section
        id="features"
        className="reamora-landing-section border-t border-[var(--landing-border)] bg-[var(--landing-bg)] px-4 py-16 text-[var(--landing-fg)] transition-colors duration-200 sm:px-8 sm:py-24 lg:py-28"
      >
        <div className="mx-auto max-w-[1200px]">
          <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[var(--landing-border)] pb-10">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--landing-accent)]">
                03 — Features
              </p>
              <h2 className="font-serif text-3xl font-semibold leading-[1.1] tracking-[-0.015em] text-[var(--landing-fg)] sm:text-5xl">
                Every capability built for attentive reading and listening.
              </h2>
            </div>
            <Link
              href={startReadingHref}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--landing-border)] bg-[var(--landing-surface)] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--landing-fg)] transition-colors hover:border-[var(--landing-accent)] hover:text-[var(--landing-accent)]"
            >
              <span>Experience Reamora</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="divide-y divide-[var(--landing-border)]">
            {PLATFORM_CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <article
                  key={cap.number}
                  className="grid grid-cols-1 items-start gap-4 py-8 transition-colors md:grid-cols-[90px_1fr_1.4fr] md:items-center md:gap-8"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-semibold tracking-widest text-[var(--landing-accent)]">
                      {cap.number}
                    </span>
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--landing-border)] bg-[var(--landing-surface)] text-[var(--landing-accent)]">
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>

                  <div>
                    <h3 className="font-serif text-2xl font-medium text-[var(--landing-fg)]">
                      {cap.title}
                    </h3>
                    <p className="mt-1 text-xs font-medium uppercase tracking-[0.14em] text-[var(--landing-accent)]">
                      {cap.subtitle}
                    </p>
                  </div>

                  <p className="text-sm leading-relaxed text-[var(--landing-fg-muted)] sm:text-base">
                    {cap.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 04 — EXPLORE THE LIBRARY */}
      <section
        id="library"
        className="reamora-landing-section border-t border-[var(--landing-border)] bg-[var(--landing-bg-secondary)] px-4 py-16 text-[var(--landing-fg)] transition-colors duration-200 sm:px-8 sm:py-24 lg:py-28"
      >
        <div className="mx-auto max-w-[1200px]">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--landing-accent)]">
                04 — Explore the Library
              </p>
              <h2 className="font-serif text-3xl font-semibold tracking-[-0.015em] text-[var(--landing-fg)] sm:text-5xl">
                Timeless classics, alive in audio.
              </h2>
            </div>

            <Link
              href={ROUTES.EXPLORE}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--landing-border)] bg-[var(--landing-surface)] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--landing-fg)] transition-colors hover:border-[var(--landing-accent)] hover:text-[var(--landing-accent)]"
            >
              <span>Browse Full Catalogue</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 sm:mt-12 sm:grid-cols-3 sm:gap-5 lg:grid-cols-5">
            {TUNNEL_BOOKS.map((book) => {
              const matched = catalogueByTitle[book.title.toLowerCase()];
              const readHref = matched ? ROUTES.PLAYER(matched.id) : ROUTES.EXPLORE;
              const isAdded = Boolean(addedIds[book.id] || matched?.inMyLibrary);
              const isBusy = busyId === book.id;

              return (
                <article
                  key={book.id}
                  className="group flex flex-col justify-between rounded-xl border border-[var(--landing-border)] bg-[var(--landing-surface)] p-3 transition-all duration-200 hover:-translate-y-1 hover:border-[var(--landing-accent)] sm:p-3.5"
                  style={{ boxShadow: "var(--landing-card-shadow)" }}
                >
                  <div>
                    <Link
                      href={readHref}
                      className="relative block aspect-[2/3] overflow-hidden rounded-[6px] bg-[#191920] shadow-[3px_4px_0px_#dfd4bc]"
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-0 z-10 w-2.5 bg-gradient-to-r from-black/35 to-transparent"
                      />
                      <img
                        src={book.coverSrc}
                        alt={`${book.title} by ${book.author}`}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </Link>

                    <div className="mt-3 space-y-0.5">
                      <h3 className="line-clamp-2 font-serif text-sm font-semibold leading-snug text-[var(--landing-fg)]">
                        {book.title}
                      </h3>
                      <p className="truncate text-xs text-[var(--landing-fg-muted)]">
                        {book.author}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3.5 flex flex-col gap-1.5">
                    <Link
                      href={readHref}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--landing-fg)] px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--landing-bg)] transition-opacity hover:opacity-90"
                    >
                      <span>Read Now</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>

                    <button
                      type="button"
                      disabled={isBusy || isAdded}
                      onClick={() => void handleAddToLibrary(book.title, book.id)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--landing-border)] bg-[var(--landing-bg-secondary)] px-3 py-1.5 text-[11px] font-medium text-[var(--landing-fg)] transition-colors hover:border-[var(--landing-accent)] disabled:opacity-70"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : isAdded ? (
                        <BookmarkCheck className="h-3 w-3 text-[var(--landing-accent)]" />
                      ) : (
                        <BookmarkPlus className="h-3 w-3" />
                      )}
                      <span>{isAdded ? "In Library" : "Add to Library"}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 05 — CINEMATIC STORY WORLD (#story-world) */}
      <StoryWorldScene />

      {/* SECTION 06 — HOW IT WORKS (4-STAGE EDITORIAL TIMELINE) */}
      <section
        id="how-it-works"
        className="reamora-landing-section border-t border-[var(--landing-border)] bg-[var(--landing-bg)] px-4 py-16 text-[var(--landing-fg)] transition-colors duration-200 sm:px-8 sm:py-24 lg:py-28"
      >
        <div className="mx-auto max-w-[1200px]">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--landing-accent)]">
              06 — How It Works
            </p>
            <h2 className="font-serif text-3xl font-semibold tracking-[-0.015em] text-[var(--landing-fg)] sm:text-5xl">
              From the first page to lasting understanding.
            </h2>
          </div>

          <div className="mt-14 grid grid-cols-1 gap-8 md:grid-cols-4 md:gap-6">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div
                key={item.step}
                className="relative border-t-2 border-[var(--landing-accent)]/55 pt-6"
              >
                <span className="font-mono text-xs font-semibold tracking-widest text-[var(--landing-accent)]">
                  {item.step} — {item.label}
                </span>
                <p className="mt-3 text-sm leading-relaxed text-[var(--landing-fg-muted)] sm:text-base">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 07 — DEVELOPER INTRODUCTION */}
      <section
        id="developers"
        className="reamora-landing-section border-t border-[var(--landing-border)] bg-[var(--landing-bg-secondary)] px-4 py-16 text-[var(--landing-fg)] transition-colors duration-200 sm:px-8 sm:py-24 lg:py-28"
      >
        <div className="mx-auto max-w-[1200px]">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1fr_1.35fr]">
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--landing-accent)]">
                07 — The Minds Behind Reamora
              </p>
              <h2 className="font-serif text-3xl font-semibold tracking-[-0.015em] text-[var(--landing-fg)] sm:text-4xl">
                Built with care for readers everywhere.
              </h2>
              <p className="max-w-[44ch] text-sm leading-relaxed text-[var(--landing-fg-muted)] sm:text-base">
                Designed and developed with a shared passion for reading, technology and meaningful
                digital experiences.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              {DEVELOPERS.map((dev) => (
                <div
                  key={dev.name}
                  className="group flex items-center gap-4 rounded-2xl border border-[var(--landing-border)] bg-[var(--landing-surface)] px-6 py-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--landing-accent)]"
                  style={{ boxShadow: "var(--landing-card-shadow)" }}
                >
                  <div
                    aria-hidden="true"
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[var(--landing-accent)]/40 bg-[var(--landing-accent-soft)] font-serif text-base font-semibold tracking-wider text-[var(--landing-accent)]"
                  >
                    {dev.initials}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-serif text-xl font-medium text-[var(--landing-fg)]">
                      {dev.name}
                    </h3>
                    <p className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--landing-fg-muted)]">
                      {dev.role}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 08 — FINAL CALL TO ACTION */}
      <section
        id="cta"
        className="reamora-landing-section border-t border-[var(--landing-border)] bg-[var(--landing-bg)] px-4 py-16 text-center text-[var(--landing-fg)] transition-colors duration-200 sm:px-8 sm:py-24 lg:py-32"
      >
        <div className="mx-auto max-w-2xl space-y-5 sm:space-y-6">
          <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[var(--landing-accent)]">
            Reamora
          </p>
          <h2 className="font-serif text-3xl font-semibold tracking-[-0.02em] text-[var(--landing-fg)] sm:text-5xl lg:text-6xl">
            THERE&apos;S ALWAYS ANOTHER STORY.
          </h2>
          <p className="mx-auto max-w-md text-base text-[var(--landing-fg-muted)]">
            Open a book. Discover a world. Let Reamora take you further.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
            <Link
              href={startReadingHref}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--landing-fg)] px-8 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--landing-bg)] transition-all hover:-translate-y-0.5 hover:opacity-90"
              style={{ boxShadow: "var(--landing-card-shadow)" }}
            >
              <span>
                {hasCheckedSession && isAuthenticated ? "Open Your Library" : "Start Reading"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href={ROUTES.EXPLORE}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--landing-border)] bg-[var(--landing-surface)] px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--landing-fg)] transition-colors hover:border-[var(--landing-accent)] hover:text-[var(--landing-accent)]"
            >
              <span>Explore the Library</span>
            </Link>
          </div>
        </div>
      </section>

      {/* SECTION 09 — EDITORIAL FOOTER (#contact) */}
      <LandingFooter />
    </>
  );
}
