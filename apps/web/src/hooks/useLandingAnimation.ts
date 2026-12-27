"use client";

import { useEffect, type RefObject } from "react";
import { ensureGsapRegistered, gsap } from "@/animations/gsapConfig";

/**
 * Runs a GSAP setup callback inside a scoped `gsap.context()` and guarantees
 * all timelines and ScrollTriggers are reverted when the component unmounts.
 */
export function useLandingAnimation(
  scopeRef: RefObject<HTMLElement | null>,
  setup: () => void,
  deps: readonly unknown[] = []
): void {
  useEffect(() => {
    if (typeof window === "undefined" || !scopeRef.current) {
      return;
    }

    ensureGsapRegistered();
    const ctx = gsap.context(() => {
      setup();
    }, scopeRef);

    return () => {
      ctx.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
