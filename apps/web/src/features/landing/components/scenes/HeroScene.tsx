"use client";

import dynamic from "next/dynamic";
import { ArrowDown, ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import {
  createInitialScene01State,
  createScene01Timeline,
  type Scene01State,
} from "@/animations/timelines";
import { ROUTES } from "@/constants";
import { useLandingAnimation } from "@/hooks/useLandingAnimation";
import { useReducedMotion } from "@/hooks/useReducedMotion";

const BookModel = dynamic(
  () => import("../BookModel").then((mod) => ({ default: mod.BookModel })),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        className="flex h-full w-full items-center justify-center bg-[var(--reamora-deep-navy)]"
      >
        <div className="h-3 w-3 animate-pulse rounded-full bg-[var(--reamora-ivory-cream)]" />
      </div>
    ),
  }
);

/**
 * Scene 01 — Opening: Closed physical Reamora hardcover -> Gemini-inspired
 * luminous point -> scroll-scrubbed opening from right to left -> editorial reveal.
 */
export function HeroScene() {
  const reducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLElement | null>(null);
  const stickyViewportRef = useRef<HTMLDivElement | null>(null);
  const geminiDotRef = useRef<HTMLDivElement | null>(null);
  const openingWhisperRef = useRef<HTMLParagraphElement | null>(null);
  const act1TextRef = useRef<HTMLDivElement | null>(null);
  const brandLine1Ref = useRef<HTMLHeadingElement | null>(null);
  const brandLine2Ref = useRef<HTMLParagraphElement | null>(null);
  const scrollCueRef = useRef<HTMLDivElement | null>(null);
  const enterCueRef = useRef<HTMLDivElement | null>(null);
  const exitVeilRef = useRef<HTMLDivElement | null>(null);

  const sceneStateRef = useRef<Scene01State>(createInitialScene01State(false));

  useEffect(() => {
    sceneStateRef.current = createInitialScene01State(reducedMotion);
  }, [reducedMotion]);

  useLandingAnimation(
    containerRef,
    () => {
      if (reducedMotion || !containerRef.current || !stickyViewportRef.current) {
        return;
      }

      sceneStateRef.current = createInitialScene01State(false);

      createScene01Timeline(
        {
          container: containerRef.current,
          stickyViewport: stickyViewportRef.current,
          geminiDotEl: geminiDotRef.current,
          openingWhisperEl: openingWhisperRef.current,
          act1TextEl: act1TextRef.current,
          brandLine1El: brandLine1Ref.current,
          brandLine2El: brandLine2Ref.current,
          scrollCueEl: scrollCueRef.current,
          enterCueEl: enterCueRef.current,
          exitVeilEl: exitVeilRef.current,
        },
        sceneStateRef.current
      );
    },
    [reducedMotion]
  );

  if (reducedMotion) {
    return (
      <section
        id="scene-01"
        aria-label="Enter the World of Stories"
        className="reamora-env-dark relative flex min-h-[100dvh] flex-col items-center justify-between overflow-hidden px-5 pb-12 pt-24 text-center sm:px-8"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_52%,rgba(217,221,224,0.14),rgba(16,24,45,0.96)_68%)]"
        />
        <div className="relative z-10 max-w-3xl space-y-3">
          <p className="text-sm font-medium tracking-[0.04em] text-[var(--reamora-silver-mist)]">
            Every great journey begins with a story.
          </p>
          <h1 className="font-serif text-4xl font-semibold tracking-[0.02em] text-[var(--reamora-ivory-cream)] sm:text-5xl lg:text-6xl">
            READ MORE BOOKS.
          </h1>
          <p className="font-serif text-xl italic tracking-[0.03em] text-[var(--reamora-silver-mist)] sm:text-2xl">
            REMEMBER EVERY STORY.
          </p>
        </div>

        <div className="relative z-0 h-[46vh] w-full max-w-2xl">
          <BookModel sceneStateRef={sceneStateRef} reducedMotion />
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-center gap-3">
          <Link
            href={ROUTES.SIGNUP}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--reamora-pearl)] px-6 py-2.5 text-sm font-semibold text-[var(--reamora-midnight-navy)] transition-colors hover:bg-[var(--reamora-white)]"
          >
            <span>Enter Reamora</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section
      id="scene-01"
      ref={containerRef}
      aria-label="Enter the World of Stories"
      className="reamora-env-dark relative h-[400vh] w-full"
    >
      <div
        ref={stickyViewportRef}
        className="sticky top-0 flex h-[100dvh] w-full flex-col justify-between overflow-hidden px-5 pb-8 pt-20 sm:px-8 sm:pb-10 sm:pt-24"
      >
        {/* Midnight Navy & Silver Mist studio backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_54%,#1e2b4d_0%,#17213c_52%,#10182d_100%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_52%,rgba(217,221,224,0.12),transparent_48%)]"
        />

        {/* Full-viewport 3D stage */}
        <div className="pointer-events-none absolute inset-0 z-0">
          <BookModel sceneStateRef={sceneStateRef} reducedMotion={false} />
        </div>

        {/* Gemini-inspired luminous point of light at center (fades softly as scroll begins) */}
        <div
          ref={geminiDotRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[54%] z-10 -translate-x-1/2 -translate-y-1/2"
        >
          <div className="relative flex h-16 w-16 items-center justify-center">
            <span className="absolute h-14 w-14 animate-ping rounded-full bg-[rgba(245,235,208,0.18)] [animation-duration:3s]" />
            <span className="absolute h-8 w-8 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.9)_0%,rgba(245,235,208,0.55)_45%,transparent_75%)] blur-[2px]" />
            <span className="h-2.5 w-2.5 rounded-full bg-white shadow-[0_0_22px_6px_rgba(245,235,208,0.85)]" />
          </div>
        </div>

        {/* TOP BAND — Editorial Typography */}
        <div className="relative z-10 mx-auto flex w-full max-w-4xl flex-col items-center text-center">
          <p
            ref={openingWhisperRef}
            className="text-sm font-medium tracking-[0.04em] text-[var(--reamora-silver-mist)] sm:text-base"
          >
            Every great journey begins with a story.
          </p>

          <div
            ref={act1TextRef}
            className="pointer-events-none absolute top-0 flex flex-col items-center"
          >
            <p className="text-sm font-medium uppercase tracking-[0.2em] text-[var(--reamora-ivory-cream)] sm:text-base">
              In a world full of noise...
            </p>
          </div>

          <div className="mt-1 flex flex-col items-center">
            <h1
              ref={brandLine1Ref}
              className="font-serif text-3xl font-semibold tracking-[0.03em] text-[var(--reamora-ivory-cream)] sm:text-5xl lg:text-[56px]"
            >
              READ MORE BOOKS.
            </h1>
            <p
              ref={brandLine2Ref}
              className="mt-2 font-serif text-lg font-medium tracking-[0.04em] text-[var(--reamora-silver-mist)] sm:text-2xl"
            >
              REMEMBER EVERY STORY.
            </p>
          </div>
        </div>

        {/* BOTTOM BAND — Scroll & Scene 02 Entry Cue */}
        <div className="relative z-10 mx-auto flex w-full max-w-xl flex-col items-center text-center">
          <div
            ref={scrollCueRef}
            className="inline-flex flex-col items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-[var(--reamora-silver-mist)]"
          >
            <span>Scroll to open</span>
            <ArrowDown className="h-4 w-4 animate-bounce text-[var(--reamora-ivory-cream)]" />
          </div>

          <div
            ref={enterCueRef}
            className="pointer-events-none absolute bottom-0 flex flex-col items-center gap-1.5"
          >
            <span className="text-xs font-medium uppercase tracking-[0.16em] text-[var(--reamora-ivory-cream)]">
              Entering the story
            </span>
            <span className="h-5 w-px bg-gradient-to-b from-[var(--reamora-silver-mist)] to-transparent" />
          </div>
        </div>

        {/* Smooth Deep Navy fade at end of Scene 01 (no white-screen flash) */}
        <div
          ref={exitVeilRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 bg-[var(--reamora-deep-navy)]"
        />
      </div>
    </section>
  );
}
