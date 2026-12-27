"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ReamoraMagicScreen } from "./ReamoraMagicScreen";

type VeilState = "idle" | "entering" | "exiting";

interface MagicTransitionContextValue {
  startRedirectMagic: (label?: string) => void;
  clearRedirectMagic: () => void;
}

const noop = () => {};

const MagicTransitionContext = createContext<MagicTransitionContextValue>({
  startRedirectMagic: noop,
  clearRedirectMagic: noop,
});

export function useMagicTransition(): MagicTransitionContextValue {
  return useContext(MagicTransitionContext);
}

/**
 * Provides the website-theme-matched transition veil for explicit blocking
 * external redirects (such as Google OAuth handoff) and a subtle ambient shimmer
 * on Light/Dark theme toggles—without flashing between internal pages.
 */
export function MagicTransitionProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();

  const [veilState, setVeilState] = useState<VeilState>("idle");
  const [veilCopy, setVeilCopy] = useState<{ message: string; submessage: string }>({
    message: "Entering the world of stories...",
    submessage: "Every page holds a world.",
  });
  const [themeShimmerKey, setThemeShimmerKey] = useState(0);

  const veilStateRef = useRef<VeilState>("idle");
  const prevPathnameRef = useRef<string>(pathname);
  const timersRef = useRef<number[]>([]);
  const mountedReadyRef = useRef<boolean>(false);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearRedirectMagic = useCallback(() => {
    clearTimers();
    veilStateRef.current = "idle";
    setVeilState("idle");
  }, [clearTimers]);

  const beginExit = useCallback(() => {
    veilStateRef.current = "exiting";
    setVeilState("exiting");
    scheduleTimer(() => {
      veilStateRef.current = "idle";
      setVeilState("idle");
    }, 320);
  }, [scheduleTimer]);

  const startRedirectMagic = useCallback(
    (label?: string) => {
      if (prefersReducedMotion || typeof window === "undefined") return;
      clearTimers();
      if (label) {
        setVeilCopy({ message: label, submessage: "Every page holds a world." });
      }
      veilStateRef.current = "entering";
      setVeilState("entering");

      // Failsafe so aborted redirects never leave the veil up
      scheduleTimer(() => {
        if (veilStateRef.current === "entering") {
          beginExit();
        }
      }, 4500);
    },
    [beginExit, clearTimers, prefersReducedMotion, scheduleTimer]
  );

  // Dismiss an explicitly started external redirect veil if route updates locally
  useEffect(() => {
    if (pathname === prevPathnameRef.current) return;
    prevPathnameRef.current = pathname;

    if (veilStateRef.current !== "entering" || typeof window === "undefined") {
      return;
    }

    const rafId = window.requestAnimationFrame(() => {
      clearTimers();
      beginExit();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [beginExit, clearTimers, pathname]);

  // Subtle theme-matched ambient mist ripple when Light/Dark mode toggles
  useEffect(() => {
    if (
      prefersReducedMotion ||
      typeof window === "undefined" ||
      typeof MutationObserver === "undefined"
    ) {
      return;
    }

    const readyTimer = window.setTimeout(() => {
      mountedReadyRef.current = true;
    }, 320);

    let lastIsDark = document.documentElement.classList.contains("dark");
    const observer = new MutationObserver(() => {
      const nextIsDark = document.documentElement.classList.contains("dark");
      if (nextIsDark === lastIsDark) return;
      lastIsDark = nextIsDark;
      if (!mountedReadyRef.current) return;
      setThemeShimmerKey((prev) => prev + 1);
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => {
      window.clearTimeout(readyTimer);
      observer.disconnect();
    };
  }, [prefersReducedMotion]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const contextValue = useMemo<MagicTransitionContextValue>(
    () => ({
      startRedirectMagic,
      clearRedirectMagic,
    }),
    [clearRedirectMagic, startRedirectMagic]
  );

  return (
    <MagicTransitionContext.Provider value={contextValue}>
      {children}

      {/* Non-blocking radial mist shimmer when toggling Light <-> Dark theme */}
      {!prefersReducedMotion && themeShimmerKey > 0 && (
        <div
          key={themeShimmerKey}
          aria-hidden="true"
          className="animate-reamora-theme-shimmer pointer-events-none fixed inset-0 z-[55]"
          style={{
            background:
              "radial-gradient(circle at 50% 45%, var(--reamora-magic-glow) 0%, transparent 66%)",
          }}
        />
      )}

      {/* Explicit Theme-Matched External Redirect Veil */}
      <AnimatePresence>
        {!prefersReducedMotion && veilState !== "idle" && (
          <motion.div
            key="reamora-redirect-magic-veil"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={
              veilState === "entering"
                ? { opacity: 1, scale: 1 }
                : { opacity: 0, scale: 1.03 }
            }
            exit={{ opacity: 0, scale: 1.03 }}
            transition={{
              duration: veilState === "entering" ? 0.18 : 0.32,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="pointer-events-none fixed inset-0 z-[60]"
          >
            <ReamoraMagicScreen
              message={veilCopy.message}
              submessage={veilCopy.submessage}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </MagicTransitionContext.Provider>
  );
}
