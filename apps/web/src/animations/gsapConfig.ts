"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

let registered = false;

/**
 * Registers GSAP plugins once on the client to prevent duplicate ScrollTrigger instances.
 */
export function ensureGsapRegistered(): void {
  if (typeof window === "undefined" || registered) {
    return;
  }
  gsap.registerPlugin(ScrollTrigger);
  registered = true;
}

export { gsap, ScrollTrigger };
