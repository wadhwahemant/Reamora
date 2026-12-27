"use client";

import { motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ReamoraEmblemMark } from "@/components/shared/ReamoraMagicScreen";

type EntrancePhase = "awakening" | "whisper" | "parting" | "done";

const ENTRANCE_SPARKS: ReadonlyArray<{
  top: string;
  left: string;
  size: number;
  delay: number;
  dx: number;
  dy: number;
}> = [
  { top: "30%", left: "36%", size: 4, delay: 0.05, dx: -14, dy: -22 },
  { top: "34%", left: "63%", size: 3, delay: 0.12, dx: 16, dy: -18 },
  { top: "62%", left: "33%", size: 3, delay: 0.18, dx: -18, dy: 14 },
  { top: "60%", left: "67%", size: 4, delay: 0.08, dx: 15, dy: 16 },
  { top: "45%", left: "26%", size: 3, delay: 0.22, dx: -22, dy: -8 },
  { top: "48%", left: "73%", size: 3, delay: 0.15, dx: 22, dy: -10 },
  { top: "24%", left: "50%", size: 4, delay: 0.04, dx: 0, dy: -26 },
  { top: "70%", left: "52%", size: 3, delay: 0.2, dx: 4, dy: 24 },
] as const;

interface LandingMagicEntranceProps {
  onRevealStart?: () => void;
}

/**
 * Choreographed initial opening curtain for `/`:
 * 1. Awakening spark -> glowing antique-gold Reamora crest in Light/Dark theme.
 * 2. Literary whisper -> hairline rules unfurl around "Every page holds a world."
 * 3. Radial parting -> veil dissolves cleanly as BookTunnelHero blooms into view.
 */
export function LandingMagicEntrance({ onRevealStart }: LandingMagicEntranceProps) {
  const prefersReducedMotion = useReducedMotion();
  const [phase, setPhase] = useState<EntrancePhase>("awakening");

  const hasStartedRevealRef = useRef(false);
  const phaseRef = useRef<EntrancePhase>("awakening");
  const timersRef = useRef<number[]>([]);

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const triggerParting = useCallback(() => {
    if (phaseRef.current === "parting" || phaseRef.current === "done") return;
    clearAllTimers();
    phaseRef.current = "parting";
    setPhase("parting");
    if (!hasStartedRevealRef.current) {
      hasStartedRevealRef.current = true;
      onRevealStart?.();
    }
    const doneId = window.setTimeout(() => {
      phaseRef.current = "done";
      setPhase("done");
    }, 560);
    timersRef.current.push(doneId);
  }, [clearAllTimers, onRevealStart]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (prefersReducedMotion) {
      const id = window.requestAnimationFrame(() => {
        if (!hasStartedRevealRef.current) {
          hasStartedRevealRef.current = true;
          onRevealStart?.();
        }
        phaseRef.current = "done";
        setPhase("done");
      });
      return () => window.cancelAnimationFrame(id);
    }

    const rawHash = window.location.hash.replace(/^#/, "").trim();
    const isDeepAnchor = Boolean(rawHash && rawHash !== "home");

    const rafId = window.requestAnimationFrame(() => {
      if (isDeepAnchor) {
        // Redirected to /#about, /#features, etc. — smooth quick dissolve onto section
        triggerParting();
        return;
      }

      const t1 = window.setTimeout(() => {
        if (phaseRef.current === "awakening") {
          phaseRef.current = "whisper";
          setPhase("whisper");
        }
      }, 360);

      const t2 = window.setTimeout(() => {
        triggerParting();
      }, 980);

      timersRef.current.push(t1, t2);
    });

    const handleFastForward = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape" && e.key !== " " && e.key !== "Enter" && e.key !== "ArrowDown") {
          return;
        }
      }
      triggerParting();
    };

    window.addEventListener("wheel", handleFastForward, { passive: true, once: true });
    window.addEventListener("touchmove", handleFastForward, { passive: true, once: true });
    window.addEventListener("keydown", handleFastForward, { once: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      clearAllTimers();
      window.removeEventListener("wheel", handleFastForward);
      window.removeEventListener("touchmove", handleFastForward);
      window.removeEventListener("keydown", handleFastForward);
    };
  }, [clearAllTimers, onRevealStart, prefersReducedMotion, triggerParting]);

  if (prefersReducedMotion || phase === "done") {
    return null;
  }

  const isParting = phase === "parting";
  const showWhisper = phase === "whisper" || phase === "parting";

  return (
    <motion.div
      aria-hidden="true"
      onClick={triggerParting}
      initial={{ opacity: 1 }}
      animate={{
        opacity: isParting ? 0 : 1,
        scale: isParting ? 1.035 : 1,
      }}
      transition={{
        duration: isParting ? 0.56 : 0.25,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={`reamora-landing-curtain fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[var(--landing-bg)] px-6 text-center select-none ${
        isParting ? "pointer-events-none" : "cursor-pointer"
      }`}
    >
      {/* Atmospheric Light/Dark-matched halo */}
      <motion.div
        initial={{ scale: 0.45, opacity: 0.35 }}
        animate={{
          scale: isParting ? 2.1 : 1.05,
          opacity: isParting ? 0 : 1,
        }}
        transition={{
          duration: isParting ? 0.6 : 0.9,
          ease: [0.22, 1, 0.36, 1],
        }}
        className="pointer-events-none absolute inset-0"
        style={{ backgroundImage: "var(--landing-hero-glow)" }}
      />

      {/* Luminous Dust Motes */}
      <div className="pointer-events-none absolute inset-0">
        {ENTRANCE_SPARKS.map((spark, index) => (
          <motion.span
            key={index}
            initial={{ opacity: 0, scale: 0.2, x: 0, y: 0 }}
            animate={{
              opacity: isParting ? 0 : [0, 0.9, 0.5],
              scale: isParting ? 1.4 : [0.3, 1.15, 0.9],
              x: isParting ? spark.dx * 2.4 : spark.dx * 0.5,
              y: isParting ? spark.dy * 2.4 : spark.dy * 0.5,
            }}
            transition={{
              duration: isParting ? 0.52 : 1.1,
              delay: isParting ? 0 : spark.delay,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="absolute rounded-full bg-[var(--landing-accent)]"
            style={{
              top: spark.top,
              left: spark.left,
              width: spark.size,
              height: spark.size,
              boxShadow: "0 0 14px 3px var(--landing-accent-soft)",
            }}
          />
        ))}
      </div>

      {/* Central Spark -> Reamora Book-and-Star Crest */}
      <motion.div
        initial={{ scale: 0.38, opacity: 0 }}
        animate={{
          scale: isParting ? 1.24 : 1,
          opacity: isParting ? 0 : 1,
        }}
        transition={{
          duration: isParting ? 0.48 : 0.55,
          ease: [0.22, 1, 0.36, 1],
        }}
        className="relative flex h-28 w-28 items-center justify-center"
      >
        {/* Inner Gemini-style warm star-core pulse */}
        <span
          className="animate-reamora-magic-breathe absolute inset-1 rounded-full blur-xl"
          style={{
            background:
              "radial-gradient(circle, var(--landing-accent) 0%, transparent 70%)",
            opacity: 0.28,
          }}
        />

        {/* Orbital antique-gold hairline rings */}
        <span className="animate-reamora-magic-orbit absolute inset-1 rounded-full border border-[var(--landing-border)]">
          <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-[var(--landing-accent)] shadow-[0_0_10px_2px_var(--landing-accent-soft)]" />
        </span>

        <span className="animate-reamora-magic-orbit-reverse absolute inset-4 rounded-full border border-dashed border-[var(--landing-border)]" />

        <div
          className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full border border-[var(--landing-border)] bg-[var(--landing-surface)] text-[var(--landing-accent)]"
          style={{ boxShadow: "var(--landing-card-shadow)" }}
        >
          <ReamoraEmblemMark className="h-7 w-8" />
        </div>
      </motion.div>

      {/* Editorial Motto & Expanding Filigree Hairlines */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{
          opacity: isParting ? 0 : showWhisper ? 1 : 0,
          y: isParting ? -10 : showWhisper ? 0 : 12,
        }}
        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 mt-6 flex flex-col items-center gap-2.5"
      >
        <div className="flex items-center gap-3.5">
          <motion.span
            initial={{ scaleX: 0 }}
            animate={{ scaleX: showWhisper ? 1 : 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="h-px w-10 origin-right bg-[var(--landing-accent)]/60"
          />
          <span className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[var(--landing-accent)]">
            Reamora
          </span>
          <motion.span
            initial={{ scaleX: 0 }}
            animate={{ scaleX: showWhisper ? 1 : 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="h-px w-10 origin-left bg-[var(--landing-accent)]/60"
          />
        </div>

        <p className="font-serif text-xl italic tracking-tight text-[var(--landing-fg)] sm:text-2xl">
          &ldquo;Every page holds a world.&rdquo;
        </p>
      </motion.div>
    </motion.div>
  );
}
