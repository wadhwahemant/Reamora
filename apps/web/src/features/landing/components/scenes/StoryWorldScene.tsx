"use client";

import { ArrowRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { gsap } from "@/animations/gsapConfig";
import { ROUTES } from "@/constants";
import { useLandingAnimation } from "@/hooks/useLandingAnimation";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useSettingsStore } from "@/stores";

const VIDEO_DURATION_SEC = 15;

type ThemeVariant = "day" | "night";

function readIsDarkMode(storeTheme: string): boolean {
  if (typeof document !== "undefined" && document.documentElement.classList.contains("dark")) {
    return true;
  }
  if (storeTheme === "dark") return true;
  if (storeTheme === "light") return false;
  if (typeof window !== "undefined") {
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? true;
  }
  return true;
}

/**
 * Scene 04 / Section 05 — Cinematic Scroll-Controlled Village Story World.
 * Synchronizes 15s paired Daytime (Light Mode) & Nighttime (Dark Mode) village
 * footage with GSAP ScrollTrigger using rAF-throttled frame seeking, matching
 * first-frame book-to-video entry, and zero-black-frame theme crossfading.
 */
export function StoryWorldScene() {
  const reducedMotion = useReducedMotion();
  const storeTheme = useSettingsStore((s) => s.theme);

  const [desiredVariant, setDesiredVariant] = useState<ThemeVariant>("night");
  const [displayedVariant, setDisplayedVariant] = useState<ThemeVariant>("night");
  const [dayReady, setDayReady] = useState(false);
  const [nightReady, setNightReady] = useState(false);

  const containerRef = useRef<HTMLElement | null>(null);
  const dayVideoRef = useRef<HTMLVideoElement | null>(null);
  const nightVideoRef = useRef<HTMLVideoElement | null>(null);

  // Open-book portal (0–2s entry)
  const bookPortalRef = useRef<HTMLDivElement | null>(null);
  const bookSpreadRef = useRef<HTMLDivElement | null>(null);

  // Editorial narrative beats matching exact 15s video timestamps
  const beat1Ref = useRef<HTMLDivElement | null>(null); // 0–2s
  const beat2Ref = useRef<HTMLDivElement | null>(null); // 2–6s
  const beat3Ref = useRef<HTMLDivElement | null>(null); // 6–10s
  const beat4Ref = useRef<HTMLDivElement | null>(null); // 10–13s

  const targetTimeRef = useRef(0);
  const desiredVariantRef = useRef<ThemeVariant>("night");

  // Stay strictly synced with global `.dark` class & settings store
  useEffect(() => {
    const sync = () => {
      const next: ThemeVariant = readIsDarkMode(storeTheme) ? "night" : "day";
      desiredVariantRef.current = next;
      setDesiredVariant(next);
    };
    sync();

    if (typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, [storeTheme]);

  // Smooth zero-black-frame theme crossfade: wait until target video seeks to current timestamp
  useEffect(() => {
    if (reducedMotion || desiredVariant === displayedVariant) {
      return;
    }

    const targetVideo = desiredVariant === "night" ? nightVideoRef.current : dayVideoRef.current;
    if (!targetVideo) {
      setDisplayedVariant(desiredVariant);
      return;
    }

    let cancelled = false;
    const desiredTime = Math.min(
      Math.max(0, targetTimeRef.current),
      Number.isFinite(targetVideo.duration) && targetVideo.duration > 0
        ? targetVideo.duration - 0.04
        : VIDEO_DURATION_SEC - 0.04
    );

    const finalizeCrossfade = () => {
      if (!cancelled) {
        setDisplayedVariant(desiredVariant);
      }
    };

    const seekAndReveal = () => {
      if (cancelled) return;
      if (Math.abs(targetVideo.currentTime - desiredTime) <= 0.08 && targetVideo.readyState >= 2) {
        finalizeCrossfade();
        return;
      }
      targetVideo.addEventListener("seeked", finalizeCrossfade, { once: true });
      try {
        targetVideo.currentTime = desiredTime;
      } catch {
        finalizeCrossfade();
      }
    };

    if (targetVideo.readyState >= 2) {
      seekAndReveal();
    } else {
      targetVideo.preload = "auto";
      targetVideo.load();
      targetVideo.addEventListener("canplay", seekAndReveal, { once: true });
    }

    // Safety fallback so UI never stalls on slow connections
    const fallbackTimer = window.setTimeout(finalizeCrossfade, 900);

    return () => {
      cancelled = true;
      window.clearTimeout(fallbackTimer);
      targetVideo.removeEventListener("seeked", finalizeCrossfade);
      targetVideo.removeEventListener("canplay", seekAndReveal);
    };
  }, [desiredVariant, displayedVariant, reducedMotion]);

  // Scroll-synchronized rAF video seeking loop (scrubs only the currently visible video)
  useEffect(() => {
    if (reducedMotion) return;

    const isCoarsePointer =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(pointer: coarse)").matches ?? false);
    const seekThreshold = isCoarsePointer ? 0.045 : 0.025;

    let rafId = 0;

    const tick = () => {
      const activeVideo =
        displayedVariant === "night" ? nightVideoRef.current : dayVideoRef.current;

      if (activeVideo && activeVideo.readyState >= 2 && !activeVideo.seeking) {
        if (!activeVideo.paused) {
          activeVideo.pause();
        }
        const maxTime =
          Number.isFinite(activeVideo.duration) && activeVideo.duration > 0
            ? activeVideo.duration - 0.04
            : VIDEO_DURATION_SEC - 0.04;
        const clamped = Math.min(Math.max(0, targetTimeRef.current), maxTime);
        if (Math.abs(activeVideo.currentTime - clamped) > seekThreshold) {
          activeVideo.currentTime = clamped;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [displayedVariant, reducedMotion]);

  // GSAP ScrollTrigger timeline mapping scroll progress 0..1 -> video time 0..15s + exact narrative beats
  useLandingAnimation(
    containerRef,
    () => {
      if (reducedMotion || !containerRef.current) {
        return;
      }

      const beats = [beat1Ref.current, beat2Ref.current, beat3Ref.current, beat4Ref.current];
      for (const el of beats) {
        if (el) gsap.set(el, { autoAlpha: 0, y: 18 });
      }
      if (beat1Ref.current) {
        gsap.set(beat1Ref.current, { autoAlpha: 1, y: 0 });
      }
      if (bookPortalRef.current) {
        gsap.set(bookPortalRef.current, { autoAlpha: 1 });
      }
      if (bookSpreadRef.current) {
        gsap.set(bookSpreadRef.current, { scale: 1, xPercent: 0, rotateX: 4 });
      }

      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: containerRef.current,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.55,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            targetTimeRef.current = self.progress * VIDEO_DURATION_SEC;
          },
        },
      });

      // 0–2s (0.00 -> 0.133): Book zooms into right-hand printed illustration and fills viewport seamlessly
      tl.to(
        bookSpreadRef.current,
        {
          scale: 3.1,
          xPercent: -24,
          rotateX: 0,
          duration: 0.13,
          ease: "power2.inOut",
        },
        0
      )
        .to(
          bookPortalRef.current,
          { autoAlpha: 0, duration: 0.05, ease: "power1.out" },
          0.10
        )
        // Beat 1 ("WHAT IF YOU COULD STEP INSIDE THE STORY?") 0–2.4s
        .to(beat1Ref.current, { autoAlpha: 0, y: -12, duration: 0.05 }, 0.13);

      // 2–6s (0.14 -> 0.40): DISCOVER THE WORLD
      tl.to(beat2Ref.current, { autoAlpha: 1, y: 0, duration: 0.06, ease: "power2.out" }, 0.16)
        .to(beat2Ref.current, { autoAlpha: 0, y: -12, duration: 0.05 }, 0.36);

      // 6–10s (0.40 -> 0.667): EXPLORE THE STORY
      tl.to(beat3Ref.current, { autoAlpha: 1, y: 0, duration: 0.06, ease: "power2.out" }, 0.41)
        .to(beat3Ref.current, { autoAlpha: 0, y: -12, duration: 0.05 }, 0.63);

      // 10–13s (0.667 -> 0.867): STORY COMPANION
      tl.to(beat4Ref.current, { autoAlpha: 1, y: 0, duration: 0.06, ease: "power2.out" }, 0.67)
        // 13–15s (0.867 -> 1.00): EXIT — clean fade as camera finishes journey
        .to(beat4Ref.current, { autoAlpha: 0, y: -12, duration: 0.06 }, 0.87);
    },
    [reducedMotion]
  );

  const isNight = reducedMotion ? desiredVariant === "night" : displayedVariant === "night";
  const normalizedPoster = isNight
    ? "/videos/village-night-poster.jpg"
    : "/videos/village-day-poster.jpg";
  const activeVideoReady = isNight ? nightReady : dayReady;

  if (reducedMotion) {
    return (
      <section
        id="story-world"
        aria-label="Step Inside the Story"
        className="reamora-landing-section relative flex min-h-[100dvh] items-end overflow-hidden border-t border-[var(--landing-border)] px-6 py-16 sm:px-12"
      >
        <img
          src={normalizedPoster}
          alt={
            isNight
              ? "Illuminated countryside village at night with warm windows and street lamps"
              : "Sunlit countryside village street with stone cottages and vibrant flower boxes"
          }
          className="absolute inset-0 h-full w-full object-cover object-center"
        />

        <div
          aria-hidden="true"
          className={
            isNight
              ? "pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0c0e14]/85 via-[#0c0e14]/30 to-transparent"
              : "pointer-events-none absolute inset-0 bg-gradient-to-t from-[#FAF7F0]/90 via-[#FAF7F0]/35 to-transparent"
          }
        />

        <div
          className={`relative z-10 max-w-xl space-y-4 ${
            isNight ? "text-[#F5F0E6]" : "text-[#211F1A]"
          }`}
        >
          <h2 className="font-serif text-4xl font-semibold leading-tight sm:text-5xl">
            YOUR CURIOSITY.
            <br />
            WITHOUT THE SPOILERS.
          </h2>
          <p className={`text-base leading-relaxed ${isNight ? "text-[#DDD6C8]" : "text-[#3B372F]"}`}>
            Meet your AI Story Companion. Ask questions and explore your current chapter without
            discovering what happens next.
          </p>
          <div
            className={`rounded-xl border p-4 text-sm backdrop-blur-md ${
              isNight
                ? "border-white/20 bg-[#111116]/75 text-[#F5F0E6]"
                : "border-[#211F1A]/15 bg-[#FAF7F0]/88 text-[#211F1A]"
            }`}
          >
            <p className="font-medium">
              Reader: &ldquo;Why is this place important to the story?&rdquo;
            </p>
            <p className={`mt-1.5 ${isNight ? "text-[#C5A36A]" : "text-[#7C5D26]"}`}>
              Story Companion: &ldquo;Let&apos;s explore the clues you&apos;ve discovered so far.&rdquo;
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="story-world"
      ref={containerRef}
      aria-label="Step Inside the Story"
      className="reamora-landing-section relative h-[230vh] w-full border-t border-[var(--landing-border)] bg-[var(--landing-bg)] sm:h-[280vh] lg:h-[340vh]"
    >
      <div className="sticky top-0 h-[100dvh] w-full overflow-hidden">
        {/* Poster fallback underneath so there is never a black frame while loading */}
        <img
          src={normalizedPoster}
          alt=""
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-300 ${
            activeVideoReady ? "opacity-0" : "opacity-100"
          }`}
        />

        {/* LIGHT MODE — Daytime Village Footage (1920x1080 @ 24fps, 15s) */}
        <video
          ref={dayVideoRef}
          src="/videos/village-day.mp4"
          poster="/videos/village-day-poster.jpg"
          muted
          playsInline
          preload={desiredVariant === "day" ? "auto" : "metadata"}
          onLoadedData={() => setDayReady(true)}
          onCanPlay={() => setDayReady(true)}
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-400 ${
            displayedVariant === "day" ? "z-[1] opacity-100" : "z-0 opacity-0"
          }`}
        />

        {/* DARK MODE — Nighttime Village Footage (1920x1080 @ 24fps, 15s) */}
        <video
          ref={nightVideoRef}
          src="/videos/village-night.mp4"
          poster="/videos/village-night-poster.jpg"
          muted
          playsInline
          preload={desiredVariant === "night" ? "auto" : "metadata"}
          onLoadedData={() => setNightReady(true)}
          onCanPlay={() => setNightReady(true)}
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-400 ${
            displayedVariant === "night" ? "z-[1] opacity-100" : "z-0 opacity-0"
          }`}
        />

        {/* Restrained, theme-matched lower-left contrast scrim (preserves sky, lights & flowers) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-10 transition-opacity duration-400 ${
            isNight
              ? "bg-gradient-to-t from-[#0c0e14]/75 via-[#0c0e14]/20 to-transparent"
              : "bg-gradient-to-t from-[#FAF7F0]/88 via-[#FAF7F0]/30 to-transparent"
          }`}
        />

        {/* 0–2s BOOK-TO-VIDEO PORTAL — Right page carries exact frame 00:00 of active video */}
        <div
          ref={bookPortalRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center px-3 sm:px-4"
          style={{ perspective: "1500px" }}
        >
          <div
            ref={bookSpreadRef}
            className="relative flex aspect-[4/3] max-h-[42vh] w-full max-w-[350px] items-stretch justify-center will-change-transform sm:aspect-auto sm:h-[54vh] sm:max-h-none sm:max-w-[780px]"
            style={{ transformStyle: "preserve-3d" }}
          >
            {/* Left Open Page (Editorial Chapter Opening) */}
            <div className="relative flex w-1/2 flex-col justify-between overflow-hidden rounded-l-lg border border-[#d6cbb5] bg-[#f5ebd0] p-3 text-[#211f1a] shadow-[inset_-20px_0_30px_rgba(33,31,26,0.16),-16px_22px_50px_rgba(0,0,0,0.35)] sm:p-9">
              <div className="space-y-1 sm:space-y-1.5">
                <p className="font-serif text-[9px] font-semibold uppercase tracking-[0.18em] text-[#777269] sm:text-[11px] sm:tracking-[0.22em]">
                  Chapter IV
                </p>
                <p className="font-serif text-sm italic leading-tight text-[#211f1a] sm:text-2xl">
                  Down the Cobblestone Lane
                </p>
              </div>
              <p className="line-clamp-4 font-serif text-[11px] leading-relaxed text-[#433f36] sm:line-clamp-none sm:text-sm">
                &ldquo;Half-timbered cottages leaned toward the lane, their window boxes spilling
                over with geraniums as the morning opened ahead...&rdquo;
              </p>
              <p className="font-serif text-[9px] text-[#777269] sm:text-[11px]">Page 48</p>
            </div>

            {/* Right Open Page — Exact Frame 00:00 Poster of Active Video */}
            <div className="relative flex w-1/2 flex-col justify-between overflow-hidden rounded-r-lg border border-[#d6cbb5] bg-[#f5ebd0] p-2 shadow-[inset_20px_0_30px_rgba(33,31,26,0.12),16px_22px_50px_rgba(0,0,0,0.35)] sm:p-5">
              <div className="relative h-full w-full overflow-hidden rounded border border-[#c8bca3]">
                <img
                  src={normalizedPoster}
                  alt=""
                  className="h-full w-full object-cover object-center"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Lower-Left Editorial Typography & Restrained Story Companion Beat */}
        <div className="pointer-events-none relative z-30 mx-auto flex h-full max-w-[1240px] items-end px-4 pb-6 sm:px-10 sm:pb-14">
          <div
            className={`relative w-full max-w-2xl transition-colors duration-300 ${
              isNight ? "text-[#F5F0E6]" : "text-[#211F1A]"
            }`}
          >
            {/* 0–2s: ENTER THE VILLAGE */}
            <div ref={beat1Ref} className="space-y-2">
              <h2 className="font-serif text-2xl font-semibold leading-[1.08] tracking-[-0.015em] sm:text-5xl lg:text-[54px]">
                WHAT IF YOU COULD
                <br />
                STEP INSIDE THE STORY?
              </h2>
            </div>

            {/* 2–6s: DISCOVER THE WORLD */}
            <div ref={beat2Ref} className="absolute bottom-0 left-0 space-y-2">
              <h2 className="font-serif text-2xl font-semibold leading-[1.08] tracking-[-0.015em] sm:text-5xl">
                EVERY PAGE HOLDS A WORLD.
              </h2>
            </div>

            {/* 6–10s: EXPLORE THE STORY */}
            <div ref={beat3Ref} className="absolute bottom-0 left-0 space-y-2 sm:space-y-3">
              <h2 className="font-serif text-2xl font-semibold leading-[1.08] tracking-[-0.015em] sm:text-5xl">
                EXPLORE BEYOND THE PAGE.
              </h2>
              <p
                className={`max-w-lg text-xs leading-relaxed sm:text-base ${
                  isNight ? "text-[#DDD6C8]" : "text-[#353129]"
                }`}
              >
                Discover characters, explore events and understand every detail of your favourite
                stories.
              </p>
            </div>

            {/* 10–13s: STORY COMPANION */}
            <div
              ref={beat4Ref}
              className="pointer-events-auto absolute bottom-0 left-0 space-y-2.5 sm:space-y-3.5"
            >
              <div
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[10px] font-medium backdrop-blur-md sm:px-3.5 sm:text-[11px] ${
                  isNight
                    ? "border-white/25 bg-[#111116]/65 text-[#C5A36A]"
                    : "border-[#211F1A]/15 bg-[#FAF7F0]/80 text-[#8B6B35]"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Reamora AI Story Companion</span>
              </div>

              <h2 className="font-serif text-2xl font-semibold leading-[1.08] sm:text-5xl">
                YOUR CURIOSITY.
                <br />
                WITHOUT THE SPOILERS.
              </h2>

              <p
                className={`max-w-lg text-xs leading-relaxed sm:text-base ${
                  isNight ? "text-[#DDD6C8]" : "text-[#353129]"
                }`}
              >
                Meet your AI Story Companion. Ask questions and explore your current chapter without
                discovering what happens next.
              </p>

              {/* Minimal, translucent conversational example */}
              <div
                className={`max-w-md space-y-1 border-l-2 pl-3 text-[11px] sm:space-y-1.5 sm:pl-4 sm:text-sm ${
                  isNight ? "border-[#C5A36A]" : "border-[#B18A50]"
                }`}
              >
                <p className="font-medium">
                  Reader: &ldquo;Why is this place important to the story?&rdquo;
                </p>
                <p className={isNight ? "text-[#E5D3B3]" : "text-[#5C441E]"}>
                  Story Companion: &ldquo;Let&apos;s explore the clues you&apos;ve discovered so
                  far.&rdquo;
                </p>
              </div>

              <Link
                href={ROUTES.EXPLORE}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] transition-transform hover:-translate-y-0.5 sm:px-5 sm:py-2.5 sm:text-xs ${
                  isNight
                    ? "bg-[#F5F0E6] text-[#111116] shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
                    : "bg-[#211F1A] text-[#FAF7F0] shadow-[0_8px_24px_rgba(33,31,26,0.25)]"
                }`}
              >
                <span>Open in Reamora</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
