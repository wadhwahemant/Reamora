import { gsap } from "./gsapConfig";

/**
 * Mutable render state driven directly by GSAP ScrollTrigger timelines so the
 * 3D book animates at 60fps with zero React re-renders during scroll.
 */
export interface Scene01State {
  /** 0 -> 1: Gemini-inspired luminous dot pulse/expansion before book focus */
  coreGlow: number;
  /** 0 -> 1: Subtle studio background particles */
  ambientParticles: number;
  /** 0 -> 1: Book presence / approach */
  bookEntrance: number;
  /** 0 -> 1: Front cover physically rotating around left spine (right -> left) */
  bookOpen: number;
  /** 0 -> 1: Natural curved page turning */
  pageTurn: number;
  /** 0 -> 1: Soft warm ivory illumination inside open pages */
  innerLight: number;
  /** 0 -> 1: Camera approach from closed cover to open spread */
  cameraProgress: number;
  /** 0 -> 1: Gentle forward drift */
  particleRush: number;
}

export function createInitialScene01State(reducedMotion = false): Scene01State {
  if (reducedMotion) {
    return {
      coreGlow: 0.4,
      ambientParticles: 0.35,
      bookEntrance: 1,
      bookOpen: 0.92,
      pageTurn: 0.6,
      innerLight: 0.75,
      cameraProgress: 0.5,
      particleRush: 0,
    };
  }

  return {
    coreGlow: 1,
    ambientParticles: 0.35,
    bookEntrance: 1, // Completely closed book is visible immediately at scroll = 0
    bookOpen: 0,     // 0 = completely closed
    pageTurn: 0,
    innerLight: 0.15,
    cameraProgress: 0,
    particleRush: 0,
  };
}

export interface Scene01DomTargets {
  container: HTMLElement;
  stickyViewport: HTMLElement;
  geminiDotEl: HTMLElement | null;
  openingWhisperEl: HTMLElement | null;
  act1TextEl: HTMLElement | null;
  brandLine1El: HTMLElement | null;
  brandLine2El: HTMLElement | null;
  scrollCueEl: HTMLElement | null;
  enterCueEl: HTMLElement | null;
  exitVeilEl: HTMLElement | null;
}

/**
 * Scroll-scrubbed 5-act timeline for Scene 01.
 * Fully reversible on upward scroll.
 */
export function createScene01Timeline(
  targets: Scene01DomTargets,
  state: Scene01State
): gsap.core.Timeline {
  const tl = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      trigger: targets.container,
      start: "top top",
      end: "bottom bottom",
      scrub: 1.0,
      invalidateOnRefresh: true,
    },
  });

  if (targets.geminiDotEl) {
    gsap.set(targets.geminiDotEl, { autoAlpha: 1, scale: 1 });
  }
  if (targets.openingWhisperEl) {
    gsap.set(targets.openingWhisperEl, { autoAlpha: 1, y: 0 });
  }
  if (targets.act1TextEl) {
    gsap.set(targets.act1TextEl, { autoAlpha: 0, y: 12 });
  }
  if (targets.brandLine1El) {
    gsap.set(targets.brandLine1El, { autoAlpha: 0, y: 18 });
  }
  if (targets.brandLine2El) {
    gsap.set(targets.brandLine2El, { autoAlpha: 0, y: 16 });
  }
  if (targets.enterCueEl) {
    gsap.set(targets.enterCueEl, { autoAlpha: 0, y: 10 });
  }
  if (targets.exitVeilEl) {
    gsap.set(targets.exitVeilEl, { opacity: 0 });
  }

  // ACT 1 (0.00 -> 0.22): Gemini light expands softly & fades as camera approaches closed book
  tl.to(
    targets.geminiDotEl,
    { scale: 1.65, autoAlpha: 0, duration: 0.16, ease: "power2.out" },
    0.02
  )
    .to(targets.scrollCueEl, { autoAlpha: 0, y: -8, duration: 0.08 }, 0.02)
    .to(targets.openingWhisperEl, { autoAlpha: 0, y: -10, duration: 0.08 }, 0.06)
    .to(targets.act1TextEl, { autoAlpha: 1, y: 0, duration: 0.08 }, 0.09)
    .to(
      state,
      { cameraProgress: 0.26, coreGlow: 0.25, duration: 0.22, ease: "power2.inOut" },
      0
    )
    .to(targets.act1TextEl, { autoAlpha: 0, y: -12, duration: 0.07 }, 0.20);

  // ACT 2 -> 3 (0.22 -> 0.72): Front cover physically rotates open around left spine (right -> left)
  tl.to(
    state,
    {
      bookOpen: 1,
      pageTurn: 1,
      innerLight: 1,
      cameraProgress: 0.68,
      duration: 0.50,
      ease: "power2.inOut",
    },
    0.22
  );

  // ACT 4 (0.64 -> 0.88): Editorial brand statement above the open spread
  tl.to(
    targets.brandLine1El,
    { autoAlpha: 1, y: 0, duration: 0.09, ease: "power2.out" },
    0.64
  ).to(
    targets.brandLine2El,
    { autoAlpha: 1, y: 0, duration: 0.09, ease: "power2.out" },
    0.72
  );

  // ACT 5 (0.80 -> 1.00): Camera moves closer to the illuminated open pages, smooth dark fade (no white flash)
  tl.to(
    state,
    {
      cameraProgress: 1,
      particleRush: 1,
      duration: 0.20,
      ease: "power2.inOut",
    },
    0.80
  )
    .to(targets.enterCueEl, { autoAlpha: 1, y: 0, duration: 0.07 }, 0.82)
    .to(
      [targets.brandLine1El, targets.brandLine2El, targets.enterCueEl],
      { autoAlpha: 0, y: -12, duration: 0.08 },
      0.92
    )
    .to(targets.exitVeilEl, { opacity: 1, duration: 0.08, ease: "none" }, 0.92);

  return tl;
}
