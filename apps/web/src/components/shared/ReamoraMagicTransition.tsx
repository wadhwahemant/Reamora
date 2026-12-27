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

function resolveRouteMagicCopy(target: string): { message: string; submessage: string } {
  const path = target.split("?")[0]?.toLowerCase() ?? "";

  if (path.startsWith("/login")) {
    return {
      message: "Opening your reading door...",
      submessage: "Your saved progress and notes await.",
    };
  }
  if (path.startsWith("/signup")) {
    return {
      message: "Preparing your personal sanctuary...",
      submessage: "Create a private vault for every book you love.",
    };
  }
  if (path.startsWith("/auth/callback")) {
    return {
      message: "Completing your sign-in...",
      submessage: "Synchronizing your Reamora preferences.",
    };
  }
  if (path.startsWith("/explore")) {
    return {
      message: "Entering the public catalogue...",
      submessage: "Curated classics and narrated stories.",
    };
  }
  if (path.startsWith("/player")) {
    return {
      message: "Opening to page one...",
      submessage: "Tuning your narrator and Story Companion.",
    };
  }
  if (path.startsWith("/library") || path.startsWith("/home") || path.startsWith("/e-collection")) {
    return {
      message: "Opening your library...",
      submessage: "Restoring your reading position.",
    };
  }
  if (path.startsWith("/narrators")) {
    return {
      message: "Awakening the voices...",
      submessage: "Explore natural-sounding narrators.",
    };
  }
  if (path.startsWith("/onboarding")) {
    return {
      message: "Tailoring your reading room...",
      submessage: "Just a moment while we prepare your welcome.",
    };
  }
  if (path === "/" || path.startsWith("/about") || path.startsWith("/features")) {
    return {
      message: "Entering the world of stories...",
      submessage: "Every page holds a world.",
    };
  }

  return {
    message: "Turning the page...",
    submessage: "Read more. Remember more.",
  };
}

/**
 * Provides a non-blocking, website-theme-matched magical transition veil across
 * link navigations, programmatic redirects, OAuth handoffs, and Light/Dark toggles.
 */
export function MagicTransitionProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();

  const [veilState, setVeilState] = useState<VeilState>("idle");
  const [veilCopy, setVeilCopy] = useState<{ message: string; submessage: string }>(() =>
    resolveRouteMagicCopy("/")
  );
  const [themeShimmerKey, setThemeShimmerKey] = useState(0);

  const veilStateRef = useRef<VeilState>("idle");
  const prevPathnameRef = useRef<string>(pathname);
  const enteredAtRef = useRef<number>(0);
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
    }, 360);
  }, [scheduleTimer]);

  const startRedirectMagic = useCallback(
    (label?: string) => {
      if (prefersReducedMotion || typeof window === "undefined") return;
      clearTimers();
      enteredAtRef.current = Date.now();
      if (label) {
        setVeilCopy({ message: label, submessage: "Every page holds a world." });
      }
      veilStateRef.current = "entering";
      setVeilState("entering");

      // Failsafe so aborted/same-route navigations never leave the veil up
      scheduleTimer(() => {
        if (veilStateRef.current === "entering") {
          beginExit();
        }
      }, 2200);
    },
    [beginExit, clearTimers, prefersReducedMotion, scheduleTimer]
  );

  // Intercept internal cross-route <Link> / <a> clicks smoothly
  useEffect(() => {
    if (prefersReducedMotion || typeof document === "undefined") return;

    const handleDocumentClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!anchor) return;

      if (
        anchor.getAttribute("target") === "_blank" ||
        anchor.hasAttribute("download") ||
        anchor.hasAttribute("data-no-magic-transition")
      ) {
        return;
      }

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#")) return;

      let parsed: URL;
      try {
        parsed = new URL(rawHref, window.location.origin);
      } catch {
        return;
      }

      if (parsed.origin !== window.location.origin) return;
      if (parsed.pathname.startsWith("/api/")) return;
      if (parsed.pathname === window.location.pathname) return;

      setVeilCopy(resolveRouteMagicCopy(parsed.pathname));
      startRedirectMagic();
    };

    document.addEventListener("click", handleDocumentClick);
    return () => document.removeEventListener("click", handleDocumentClick);
  }, [prefersReducedMotion, startRedirectMagic]);

  // Smooth arrival / exit transition whenever Next.js completes a pathname change
  useEffect(() => {
    if (pathname === prevPathnameRef.current) return;
    prevPathnameRef.current = pathname;

    if (prefersReducedMotion || typeof window === "undefined") {
      clearTimers();
      return;
    }

    const rafId = window.requestAnimationFrame(() => {
      clearTimers();
      if (veilStateRef.current === "entering") {
        const elapsed = Date.now() - enteredAtRef.current;
        const holdRemaining = Math.max(0, 220 - elapsed);
        scheduleTimer(beginExit, holdRemaining);
      } else {
        setVeilCopy(resolveRouteMagicCopy(pathname));
        veilStateRef.current = "exiting";
        setVeilState("exiting");
        scheduleTimer(() => {
          veilStateRef.current = "idle";
          setVeilState("idle");
        }, 420);
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [beginExit, clearTimers, pathname, prefersReducedMotion, scheduleTimer]);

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

      {/* Theme-matched Redirect / Route Transition Veil */}
      <AnimatePresence>
        {!prefersReducedMotion && veilState !== "idle" && (
          <motion.div
            key="reamora-redirect-magic-veil"
            aria-hidden="true"
            initial={{ opacity: veilState === "exiting" ? 0.88 : 0 }}
            animate={
              veilState === "entering"
                ? { opacity: 1, scale: 1 }
                : { opacity: 0, scale: 1.035 }
            }
            exit={{ opacity: 0, scale: 1.035 }}
            transition={{
              duration: veilState === "entering" ? 0.18 : 0.36,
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
