"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  Loader2,
  Maximize2,
  MessageSquare,
  Play,
  ShieldCheck,
  Sparkles,
  Square,
} from "lucide-react";
import { toast } from "sonner";
import { ROUTES } from "@/constants";
import { NARRATORS_MOCK } from "@/features/narrators";
import { services } from "@/services";
import { useAuthStore } from "@/stores";
import {
  AskNarratorMockupIllustration,
  EmotionListenerIllustration,
  HeroOpenBookIllustration,
  ImmersiveReaderShowcaseVisual,
  LivingNarratorPredictiveVisual,
  PredictiveTimelineVisual,
  RememberMoreCoversVisual,
} from "./LandingIllustrations";
import { PublicFooter, PublicHeader } from "./PublicChrome";

const PREVIEW_SAMPLE_TEXT =
  "The wind carried a quiet promise across the valley, and for the first time in years, she listened without fear.";

export function LandingView() {
  const { isAuthenticated, hasCheckedSession } = useAuthStore();
  const isSignedIn = hasCheckedSession && isAuthenticated;

  const openLibraryHref = isSignedIn
    ? ROUTES.APP_HOME
    : `${ROUTES.LOGIN}?next=${encodeURIComponent(ROUTES.APP_HOME)}`;
  const startReadingHref = isSignedIn ? ROUTES.APP_HOME : ROUTES.SIGNUP;
  const exploreCatalogueHref = isSignedIn
    ? ROUTES.EXPLORE
    : `${ROUTES.LOGIN}?next=${encodeURIComponent(ROUTES.EXPLORE)}`;

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);

  const handleListenPreview = async () => {
    const audio = previewAudioRef.current;
    if (!audio) return;

    if (isPlayingPreview) {
      audio.pause();
      setIsPlayingPreview(false);
      return;
    }

    if (previewUrl) {
      audio.src = previewUrl;
      await audio.play().catch(() => undefined);
      return;
    }

    setIsLoadingPreview(true);
    try {
      const defaultNarrator = NARRATORS_MOCK[0];
      const res = await services.narrators.generatePreview(defaultNarrator.dbId, {
        text: PREVIEW_SAMPLE_TEXT,
        languageCode: defaultNarrator.languageCode,
      });
      setPreviewUrl(res.audioUrl);
      audio.src = res.audioUrl;
      await audio.play();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not load live voice preview right now."
      );
    } finally {
      setIsLoadingPreview(false);
    }
  };

  return (
    <div className="flex flex-col bg-[#faf7fc] font-[family-name:var(--font-manrope)] text-[#231829] dark:bg-[#140e1b] dark:text-[#f5eef9]">
      {/* 1. Navbar */}
      <PublicHeader />

      <audio
        ref={previewAudioRef}
        onPlaying={() => setIsPlayingPreview(true)}
        onPause={() => setIsPlayingPreview(false)}
        onEnded={() => setIsPlayingPreview(false)}
        onError={() => setIsPlayingPreview(false)}
        className="hidden"
      />

      <main className="overflow-x-clip">
        {/* 2. Hero */}
        <section className="relative isolate">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_80%_70%_at_78%_20%,rgba(167,139,214,0.28),transparent_62%),radial-gradient(ellipse_60%_50%_at_15%_75%,rgba(232,198,224,0.26),transparent_60%)] dark:bg-[radial-gradient(ellipse_80%_70%_at_78%_20%,rgba(123,88,161,0.32),transparent_62%),radial-gradient(ellipse_60%_50%_at_15%_75%,rgba(91,63,99,0.22),transparent_60%)]"
          />

          <div className="mx-auto grid max-w-[1160px] grid-cols-1 items-center gap-10 px-5 pb-14 pt-10 sm:px-8 lg:grid-cols-[0.98fr_1.02fr] lg:pb-20 lg:pt-14">
            <div className="space-y-5">
              <h1 className="font-[family-name:var(--font-instrument-serif)] text-[48px] font-normal leading-[0.98] tracking-[-0.02em] text-[#1f1526] sm:text-[62px] lg:text-[72px] dark:text-[#faf5fd]">
                Reamora
                <span className="mt-1.5 block italic text-[#5c3c78] dark:text-[#cfaee8]">
                  Read More,
                  <br />
                  Remember More
                </span>
              </h1>

              <p className="font-[family-name:var(--font-instrument-serif)] text-[22px] leading-snug text-[#372742] sm:text-[26px] dark:text-[#e6d9f0]">
                With our Smart Narrators.
              </p>

              <p className="max-w-[44ch] text-[15px] leading-relaxed text-[#5c4c66] sm:text-base dark:text-[#bba9c9]">
                Transform PDFs, EPUBs, and classic literature into an expressive, interactive
                listening sanctuary with emotion-aware narration and spoiler-safe conversations.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <Link
                  href={openLibraryHref}
                  className="inline-flex items-center gap-2 rounded-full bg-[#4f3369] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[#4f3369]/25 transition-all hover:-translate-y-0.5 hover:bg-[#3f2855] dark:bg-[#8d67b3] dark:hover:bg-[#7b57a1]"
                >
                  <span>Open Library</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <Link
                  href="#features"
                  className="inline-flex items-center gap-2 rounded-full border border-[#d6c7e3] bg-white/85 px-6 py-3 text-sm font-medium text-[#2c1f36] shadow-xs transition-colors hover:bg-[#f2eaf8] dark:border-white/15 dark:bg-white/10 dark:text-[#f5eef9] dark:hover:bg-white/15"
                >
                  <span>Explore Features</span>
                </Link>
              </div>
            </div>

            <div className="relative">
              <HeroOpenBookIllustration />

              <div className="mt-2 flex flex-wrap justify-center gap-2 sm:mt-0">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#d9cbe6] bg-white/92 px-3.5 py-1.5 text-xs font-medium text-[#2b1e34] shadow-md sm:absolute sm:left-0 sm:top-14 dark:border-white/15 dark:bg-[#23182e]/92 dark:text-[#f5eef9]">
                  <AudioLines className="h-3.5 w-3.5 text-[#6b468c] dark:text-[#cfaee8]" />
                  <span>Emotion-Aware Narration</span>
                </div>

                <div className="inline-flex items-center gap-2 rounded-full border border-[#d9cbe6] bg-white/92 px-3.5 py-1.5 text-xs font-medium text-[#2b1e34] shadow-md sm:absolute sm:-left-3 sm:bottom-20 dark:border-white/15 dark:bg-[#23182e]/92 dark:text-[#f5eef9]">
                  <MessageSquare className="h-3.5 w-3.5 text-[#6b468c] dark:text-[#cfaee8]" />
                  <span>Ask Your Narrator</span>
                </div>

                <div className="inline-flex items-center gap-2 rounded-full border border-[#d9cbe6] bg-white/92 px-3.5 py-1.5 text-xs font-medium text-[#2b1e34] shadow-md sm:absolute sm:right-2 sm:bottom-8 dark:border-white/15 dark:bg-[#23182e]/92 dark:text-[#f5eef9]">
                  <Sparkles className="h-3.5 w-3.5 text-[#6b468c] dark:text-[#cfaee8]" />
                  <span>Predictive Story Intelligence</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-[1160px] space-y-8 px-5 pb-16 sm:px-8 lg:space-y-10">
          {/* 3. Public Discovery / Explore Section */}
          <section
            id="explore"
            className="grid scroll-mt-24 grid-cols-1 items-center gap-8 rounded-[28px] border border-[#e3d7ee] bg-white/85 p-5 shadow-[0_18px_48px_-20px_rgba(79,51,105,0.18)] sm:p-7 lg:grid-cols-[0.94fr_1.06fr] dark:border-white/10 dark:bg-[#1e1528]/90"
          >
            <div className="order-2 space-y-4 px-1 py-2 lg:order-1 lg:px-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6d4f8a] dark:text-[#c7a6e2]">
                Explore &amp; Discover
              </p>
              <h2 className="font-[family-name:var(--font-instrument-serif)] text-[34px] font-normal leading-[1.06] text-[#1f1526] sm:text-[42px] dark:text-[#faf5fd]">
                Curated Classics &amp; Your Personal Books
              </h2>
              <p className="text-[15px] leading-relaxed text-[#5c4c66] dark:text-[#bba9c9]">
                Read timeless public-domain literature from the Reamora catalogue or upload your own
                PDF, EPUB, and TXT files. Every book opens in a calm, distraction-free spread with
                your reading progress saved automatically.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={exploreCatalogueHref}
                  className="inline-flex items-center gap-2 rounded-full border border-[#cfc0de] bg-[#faf7fc] px-5 py-2.5 text-xs font-semibold text-[#362445] transition-colors hover:bg-[#efe6f7] dark:border-white/15 dark:bg-white/10 dark:text-[#f5eef9] dark:hover:bg-white/15"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#5c3c78] dark:text-[#cfaee8]" />
                  <span>{isSignedIn ? "Browse Catalogue" : "Sign in to Explore Catalogue"}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div className="order-1 lg:order-2">
              <RememberMoreCoversVisual />
            </div>
          </section>

          {/* 4. Emotion-Aware Narration */}
          <section
            id="features"
            className="grid scroll-mt-24 grid-cols-1 items-center gap-8 rounded-[28px] border border-[#e3d7ee] bg-white/85 p-5 shadow-[0_18px_48px_-20px_rgba(79,51,105,0.18)] sm:p-7 lg:grid-cols-[1.06fr_0.94fr] dark:border-white/10 dark:bg-[#1e1528]/90"
          >
            <EmotionListenerIllustration />

            <div className="space-y-4 px-1 py-2 lg:px-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6d4f8a] dark:text-[#c7a6e2]">
                Emotion-Aware Narration
              </p>
              <h2 className="font-[family-name:var(--font-instrument-serif)] text-[34px] font-normal leading-[1.06] text-[#1f1526] sm:text-[42px] dark:text-[#faf5fd]">
                Every Passage Read With Feeling
              </h2>
              <p className="text-[15px] leading-relaxed text-[#5c4c66] dark:text-[#bba9c9]">
                Reamora analyzes the emotional tone and narrative tension of each passage, subtly
                adapting pace, pitch, and pauses so whispered moments and dramatic turns feel alive
                while preserving your selected narrator&apos;s voice identity.
              </p>

              {isSignedIn ? (
                <button
                  type="button"
                  onClick={() => void handleListenPreview()}
                  disabled={isLoadingPreview}
                  className="inline-flex items-center gap-2 rounded-full border border-[#cfc0de] bg-[#faf7fc] px-5 py-2.5 text-xs font-semibold text-[#362445] transition-colors hover:bg-[#efe6f7] disabled:opacity-60 dark:border-white/15 dark:bg-white/10 dark:text-[#f5eef9] dark:hover:bg-white/15"
                >
                  {isLoadingPreview ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5c3c78]" />
                  ) : isPlayingPreview ? (
                    <Square className="h-3.5 w-3.5 fill-current text-[#5c3c78]" />
                  ) : (
                    <Play className="h-3.5 w-3.5 fill-current text-[#5c3c78] dark:text-[#cfaee8]" />
                  )}
                  <span>{isPlayingPreview ? "Stop Preview" : "Listen Preview"}</span>
                </button>
              ) : (
                <Link
                  href={`${ROUTES.LOGIN}?next=${encodeURIComponent(ROUTES.NARRATORS)}`}
                  className="inline-flex items-center gap-2 rounded-full border border-[#cfc0de] bg-[#faf7fc] px-5 py-2.5 text-xs font-semibold text-[#362445] transition-colors hover:bg-[#efe6f7] dark:border-white/15 dark:bg-white/10 dark:text-[#f5eef9] dark:hover:bg-white/15"
                >
                  <Play className="h-3.5 w-3.5 fill-current text-[#5c3c78] dark:text-[#cfaee8]" />
                  <span>Sign in to Audition Voices</span>
                </Link>
              )}
            </div>
          </section>

          {/* 5. Ask Your Narrator */}
          <section className="grid grid-cols-1 items-center gap-8 rounded-[28px] border border-[#e3d7ee] bg-white/85 p-5 shadow-[0_18px_48px_-20px_rgba(79,51,105,0.18)] sm:p-7 lg:grid-cols-[0.94fr_1.06fr] dark:border-white/10 dark:bg-[#1e1528]/90">
            <div className="order-2 space-y-4 px-1 py-2 lg:order-1 lg:px-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6d4f8a] dark:text-[#c7a6e2]">
                Ask Your Narrator
              </p>
              <h2 className="font-[family-name:var(--font-instrument-serif)] text-[34px] font-normal leading-[1.06] text-[#1f1526] sm:text-[42px] dark:text-[#faf5fd]">
                Conversations Grounded in Your Page
              </h2>
              <p className="text-[15px] leading-relaxed text-[#5c4c66] dark:text-[#bba9c9]">
                Ask questions about characters, events, or unfamiliar passages through text or
                voice. Answers are grounded in your book&apos;s context, strictly spoiler-safe up
                to your current reading position, and spoken in your selected narrator&apos;s voice.
              </p>

              <Link
                href={startReadingHref}
                className="inline-flex items-center gap-2 rounded-full border border-[#cfc0de] bg-[#faf7fc] px-5 py-2.5 text-xs font-semibold text-[#362445] transition-colors hover:bg-[#efe6f7] dark:border-white/15 dark:bg-white/10 dark:text-[#f5eef9] dark:hover:bg-white/15"
              >
                <span>Try It Yourself</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="order-1 lg:order-2">
              <AskNarratorMockupIllustration />
            </div>
          </section>

          {/* 6. Living Narrator */}
          <section className="grid grid-cols-1 items-center gap-8 rounded-[28px] border border-[#e3d7ee] bg-white/85 p-5 shadow-[0_18px_48px_-20px_rgba(79,51,105,0.18)] sm:p-7 lg:grid-cols-[1.06fr_0.94fr] dark:border-white/10 dark:bg-[#1e1528]/90">
            <LivingNarratorPredictiveVisual />

            <div className="space-y-4 px-1 py-2 lg:px-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6d4f8a] dark:text-[#c7a6e2]">
                Living Narrator
              </p>
              <h2 className="font-[family-name:var(--font-instrument-serif)] text-[34px] font-normal leading-[1.06] text-[#1f1526] sm:text-[42px] dark:text-[#faf5fd]">
                A Companion That Reacts With You
              </h2>
              <p className="text-[15px] leading-relaxed text-[#5c4c66] dark:text-[#bba9c9]">
                At pivotal twists or emotional peaks, your narrator can share brief, spoiler-safe
                reactions. You stay in complete control with AI Chattiness settings—None, Medium, or
                More—so the story never feels interrupted.
              </p>
              <div className="flex flex-wrap gap-2 text-xs text-[#5c4c66] dark:text-[#bba9c9]">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f2eaf8] px-3 py-1 font-medium text-[#4b2f66] dark:bg-white/10 dark:text-[#e2cde8]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Spoiler-Safe Reactions
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f2eaf8] px-3 py-1 font-medium text-[#4b2f66] dark:bg-white/10 dark:text-[#e2cde8]">
                  AI Chattiness: None · Medium · More
                </span>
              </div>
            </div>
          </section>

          {/* 7. Predictive Story Intelligence */}
          <section className="grid grid-cols-1 items-center gap-8 rounded-[28px] border border-[#e3d7ee] bg-white/85 p-5 shadow-[0_18px_48px_-20px_rgba(79,51,105,0.18)] sm:p-7 lg:grid-cols-[0.94fr_1.06fr] dark:border-white/10 dark:bg-[#1e1528]/90">
            <div className="order-2 space-y-4 px-1 py-2 lg:order-1 lg:px-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6d4f8a] dark:text-[#c7a6e2]">
                Predictive Story Intelligence
              </p>
              <h2 className="font-[family-name:var(--font-instrument-serif)] text-[34px] font-normal leading-[1.06] text-[#1f1526] sm:text-[42px] dark:text-[#faf5fd]">
                Prepared Ahead for Smooth Continuity
              </h2>
              <p className="text-[15px] leading-relaxed text-[#5c4c66] dark:text-[#bba9c9]">
                While you listen to the current passage, Reamora quietly prepares contextual
                understanding of upcoming story segments in the background so emotional tone and
                narration flow naturally from scene to scene.
              </p>
            </div>

            <div className="order-1 lg:order-2">
              <PredictiveTimelineVisual />
            </div>
          </section>

          {/* 8. Immersive Reading Experience */}
          <section
            id="about"
            className="grid scroll-mt-24 grid-cols-1 items-center gap-8 rounded-[28px] border border-[#e3d7ee] bg-white/85 p-5 shadow-[0_18px_48px_-20px_rgba(79,51,105,0.18)] sm:p-7 lg:grid-cols-[1.06fr_0.94fr] dark:border-white/10 dark:bg-[#1e1528]/90"
          >
            <ImmersiveReaderShowcaseVisual />

            <div className="space-y-4 px-1 py-2 lg:px-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6d4f8a] dark:text-[#c7a6e2]">
                Immersive Reading Experience
              </p>
              <h2 className="font-[family-name:var(--font-instrument-serif)] text-[34px] font-normal leading-[1.06] text-[#1f1526] sm:text-[42px] dark:text-[#faf5fd]">
                Built Like a Calm Literary Sanctuary
              </h2>
              <p className="text-[15px] leading-relaxed text-[#5c4c66] dark:text-[#bba9c9]">
                Read in a two-page open-book spread with customizable typography, warm paper
                themes, synchronized narration highlighting, continuous reading progress, and
                distraction-free fullscreen mode.
              </p>
              <div className="flex flex-wrap gap-2 text-xs text-[#5c4c66] dark:text-[#bba9c9]">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f2eaf8] px-3 py-1 font-medium text-[#4b2f66] dark:bg-white/10 dark:text-[#e2cde8]">
                  <Maximize2 className="h-3.5 w-3.5" />
                  Fullscreen Book Mode
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f2eaf8] px-3 py-1 font-medium text-[#4b2f66] dark:bg-white/10 dark:text-[#e2cde8]">
                  Typography &amp; Appearance Studio
                </span>
              </div>
            </div>
          </section>

          {/* 9. Final CTA */}
          <section className="relative overflow-hidden rounded-[26px] bg-gradient-to-r from-[#4b3163] via-[#5d3f78] to-[#745193] px-6 py-8 text-white shadow-xl shadow-[#4b3163]/25 sm:px-10">
            <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
              <div className="flex items-start gap-4">
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-[#efe2fa]">
                  <Sparkles className="h-5 w-5" />
                </span>
                <div className="space-y-1">
                  <h2 className="font-[family-name:var(--font-instrument-serif)] text-[28px] font-normal leading-tight sm:text-[34px]">
                    Your next favourite story is waiting.
                  </h2>
                  <p className="text-sm text-white/85">
                    Read more. Listen deeper. Remember every story.
                  </p>
                </div>
              </div>

              <Link
                href={startReadingHref}
                className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#faf6f2] px-6 py-3 text-sm font-semibold text-[#3c2452] shadow-md transition-transform hover:-translate-y-0.5 hover:bg-white"
              >
                <span>Start Reading</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </section>
        </div>
      </main>

      {/* 10. Footer */}
      <PublicFooter />
    </div>
  );
}
