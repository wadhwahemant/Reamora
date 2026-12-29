"use client";

import { ArrowDown, ArrowRight, BookOpen } from "lucide-react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { ROUTES } from "@/constants";
import { useAuthStore } from "@/stores";
import { TUNNEL_BOOKS, type TunnelBookItem } from "../data/tunnel-books";
import { scrollToLandingSection } from "./LandingNavigation";

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const TUNNEL_DEPTH = 2100;
const TUNNEL_SLOTS = 20;

interface TunnelSlot {
  slotIndex: number;
  book: TunnelBookItem;
  xOffset: number;
  yOffset: number;
  initialZ: number;
  tiltY: number;
  tiltX: number;
}

function buildTunnelSlots(): TunnelSlot[] {
  const slots: TunnelSlot[] = [];
  for (let i = 0; i < TUNNEL_SLOTS; i += 1) {
    const book = TUNNEL_BOOKS[i % TUNNEL_BOOKS.length];
    const angle = i * GOLDEN_ANGLE;
    const radiusX = 270 + ((i * 53) % 190);
    const radiusY = 175 + ((i * 41) % 135);
    const xOffset = Math.round(Math.cos(angle) * radiusX);
    const yOffset = Math.round(Math.sin(angle) * radiusY);
    const initialZ = -(i * (TUNNEL_DEPTH / TUNNEL_SLOTS));
    const tiltY = Math.round(Math.max(-14, Math.min(14, -xOffset * 0.03)) * 10) / 10;
    const tiltX = Math.round(Math.max(-8, Math.min(8, yOffset * 0.025)) * 10) / 10;

    slots.push({
      slotIndex: i,
      book,
      xOffset,
      yOffset,
      initialZ,
      tiltY,
      tiltX,
    });
  }
  return slots;
}

function resolveTunnelScale(width: number): number {
  if (width < 420) return 0.44;
  if (width < 640) return 0.56;
  if (width < 900) return 0.74;
  if (width < 1180) return 0.88;
  return 1;
}

interface TunnelBookCardProps {
  slot: TunnelSlot;
  travelZ: MotionValue<number>;
  mouseX: MotionValue<number>;
  mouseY: MotionValue<number>;
  viewportScale: MotionValue<number>;
  resolvedBookId?: string;
}

function TunnelBookCard({
  slot,
  travelZ,
  mouseX,
  mouseY,
  viewportScale,
  resolvedBookId,
}: TunnelBookCardProps) {
  const [hovered, setHovered] = useState(false);

  const z = useTransform(travelZ, (t) => {
    const span = TUNNEL_DEPTH + 340;
    const raw = (((slot.initialZ + t) % span) + span) % span;
    return raw - TUNNEL_DEPTH;
  });

  const scale = useTransform(z, [-TUNNEL_DEPTH, -900, -150, 260], [0.24, 0.56, 0.96, 1.24]);
  const opacity = useTransform(
    z,
    [-TUNNEL_DEPTH, -TUNNEL_DEPTH + 350, -350, 140, 340],
    [0, 0.45, 0.96, 0.98, 0]
  );

  const x = useTransform(
    [mouseX, viewportScale],
    ([mx, vs]: number[]) => slot.xOffset * vs + mx * 24 * vs
  );
  const y = useTransform(
    [mouseY, viewportScale],
    ([my, vs]: number[]) => slot.yOffset * vs + my * 18 * vs
  );

  const targetHref = resolvedBookId ? ROUTES.PLAYER(resolvedBookId) : ROUTES.EXPLORE;

  return (
    <motion.div
      style={{
        x,
        y,
        z,
        scale,
        opacity,
        rotateY: hovered ? 0 : slot.tiltY,
        rotateX: hovered ? 0 : slot.tiltX,
        transformStyle: "preserve-3d",
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="pointer-events-auto absolute left-1/2 top-1/2 -ml-[54px] -mt-[81px] w-[108px] select-none sm:-ml-[72px] sm:-mt-[108px] sm:w-[144px] lg:-ml-[86px] lg:-mt-[128px] lg:w-[172px]"
    >
      <Link
        href={targetHref}
        aria-label={`${slot.book.title} by ${slot.book.author}`}
        className="group relative block transition-transform duration-300 hover:scale-[1.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-accent)]"
      >
        {/* Physical Hardcover Volume — artwork remains untouched across themes */}
        <div
          className="relative aspect-[2/3] w-full overflow-hidden rounded-[6px] border border-[var(--landing-border)] bg-[var(--landing-surface)] transition-shadow duration-300"
          style={{
            boxShadow: hovered ? "var(--landing-book-shadow-hover)" : "var(--landing-book-shadow)",
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-3 bg-gradient-to-r from-black/40 via-black/15 to-transparent"
          />

          <img
            src={slot.book.coverSrc}
            alt={`${slot.book.title} by ${slot.book.author}`}
            loading={slot.slotIndex < 10 ? "eager" : "lazy"}
            className="h-full w-full object-cover"
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-black/20 via-transparent to-white/10"
          />
        </div>

        {/* Theme-aware Title & Author caption on hover/focus */}
        <div className="mt-2 rounded-md border border-[var(--landing-border)] bg-[var(--landing-surface)] px-2.5 py-1.5 text-center opacity-0 shadow-sm transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
          <p className="truncate font-serif text-xs font-medium text-[var(--landing-fg)]">
            {slot.book.title}
          </p>
          <p className="truncate text-[10px] font-medium text-[var(--landing-accent)]">
            {slot.book.author}
          </p>
        </div>
      </Link>
    </motion.div>
  );
}

interface BookTunnelHeroProps {
  bookIdByTitle?: Record<string, string>;
  revealed?: boolean;
}

/**
 * Section 01 — The Book Tunnel (Theme-Aware Literary Ivory & Midnight Library).
 * Preserves the exact golden-angle 3D tunnel and illustrated covers while
 * adapting the surrounding environment cleanly between Light and Dark modes.
 */
export function BookTunnelHero({
  bookIdByTitle = {},
  revealed = true,
}: BookTunnelHeroProps) {
  const prefersReducedMotion = useReducedMotion();
  const { isAuthenticated, hasCheckedSession } = useAuthStore();
  const containerRef = useRef<HTMLElement | null>(null);
  const slots = useMemo(() => buildTunnelSlots(), []);
  const startReadingHref =
    hasCheckedSession && isAuthenticated ? ROUTES.APP_HOME : ROUTES.SIGNUP;

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 110,
    damping: 26,
    mass: 0.5,
  });

  const travelZ = useTransform(smoothProgress, [0, 1], [180, TUNNEL_DEPTH * 1.45]);

  const rawMouseX = useMotionValue(0);
  const rawMouseY = useMotionValue(0);
  const mouseX = useSpring(rawMouseX, { stiffness: 90, damping: 20 });
  const mouseY = useSpring(rawMouseY, { stiffness: 90, damping: 20 });
  const viewportScale = useMotionValue(1);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncScale = () => {
      viewportScale.set(resolveTunnelScale(window.innerWidth));
    };
    syncScale();
    window.addEventListener("resize", syncScale, { passive: true });
    return () => window.removeEventListener("resize", syncScale);
  }, [viewportScale]);

  const handleMouseMove = (e: MouseEvent<HTMLElement>) => {
    if (prefersReducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5;
    const ny = (e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5;
    rawMouseX.set(nx * -1.4);
    rawMouseY.set(ny * -1.4);
  };

  if (prefersReducedMotion) {
    return (
      <section
        id="home"
        aria-label="Reamora Perspective Book Tunnel"
        className="reamora-landing-section relative overflow-hidden bg-[var(--landing-bg)] px-5 pb-16 pt-28 transition-colors duration-200 sm:px-8"
      >
        <div className="mx-auto max-w-[1200px] text-center">
          <p className="text-xs font-medium uppercase tracking-[0.26em] text-[var(--landing-accent)]">
            REAMORA — A NEW WAY TO EXPERIENCE BOOKS.
          </p>
          <h1 className="mt-4 font-serif text-4xl font-semibold tracking-tight text-[var(--landing-fg)] sm:text-6xl">
            READ MORE.
            <br />
            REMEMBER MORE.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-[var(--landing-fg-muted)]">
            Your books. Your stories. Your world — now brought to life through AI-powered reading
            and narration.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
            <Link
              href={startReadingHref}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--landing-fg)] px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--landing-bg)] hover:opacity-90"
            >
              <span>Start Reading</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href={ROUTES.LOGIN}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--landing-border)] bg-[var(--landing-surface)] px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--landing-fg)] hover:border-[var(--landing-accent)]"
            >
              <span>Sign In</span>
            </Link>
          </div>

          <div className="mt-12 grid grid-cols-2 gap-4 sm:grid-cols-5">
            {TUNNEL_BOOKS.slice(0, 5).map((book) => (
              <div
                key={book.id}
                className="overflow-hidden rounded-md border border-[var(--landing-border)] bg-[var(--landing-surface)]"
                style={{ boxShadow: "var(--landing-card-shadow)" }}
              >
                <img
                  src={book.coverSrc}
                  alt={`${book.title} by ${book.author}`}
                  className="aspect-[2/3] w-full object-cover"
                />
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="home"
      ref={containerRef}
      onMouseMove={handleMouseMove}
      aria-label="Reamora Perspective Book Tunnel"
      className="reamora-landing-section relative h-[215vh] w-full bg-[var(--landing-bg)] transition-colors duration-200 sm:h-[260vh] lg:h-[300vh]"
    >
      <div className="sticky top-0 flex h-[100dvh] w-full items-center justify-center overflow-hidden">
        {/* Theme-aware radial environment glow */}
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{
            opacity: revealed ? 1 : 0.45,
            scale: revealed ? 1 : 0.86,
          }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute inset-0"
          style={{ backgroundImage: "var(--landing-hero-glow)" }}
        />

        {/* 3D Perspective Book Tunnel Stage */}
        <motion.div
          initial={false}
          animate={{
            opacity: revealed ? 1 : 0.25,
            scale: revealed ? 1 : 0.88,
          }}
          transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={{
            perspective: "920px",
            perspectiveOrigin: "50% 50%",
          }}
        >
          <div className="relative h-full w-full" style={{ transformStyle: "preserve-3d" }}>
            {slots.map((slot) => (
              <TunnelBookCard
                key={slot.slotIndex}
                slot={slot}
                travelZ={travelZ}
                mouseX={mouseX}
                mouseY={mouseY}
                viewportScale={viewportScale}
                resolvedBookId={bookIdByTitle[slot.book.title.toLowerCase()]}
              />
            ))}
          </div>
        </motion.div>

        {/* Central Reamora Editorial Branding */}
        <motion.div
          initial={false}
          animate={{
            opacity: revealed ? 1 : 0,
            y: revealed ? 0 : 22,
            scale: revealed ? 1 : 0.97,
          }}
          transition={{ duration: 0.78, delay: revealed ? 0.08 : 0, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none relative z-20 mx-auto w-full max-w-2xl px-4 text-center sm:px-6"
        >
          <div
            className="rounded-3xl px-4 py-6 sm:px-10 sm:py-10"
            style={{ backgroundImage: "var(--landing-vignette)" }}
          >
            <p className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-[var(--landing-border)] bg-[var(--landing-surface)]/92 px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--landing-fg)] shadow-xs backdrop-blur-md sm:gap-2 sm:px-4 sm:text-xs sm:tracking-[0.22em]">
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--landing-accent)]" />
              <span>REAMORA — A NEW WAY TO EXPERIENCE BOOKS.</span>
            </p>

            <h1 className="mt-3 font-serif text-[32px] font-semibold leading-[1.06] tracking-[-0.015em] text-[var(--landing-fg)] sm:mt-4 sm:text-6xl lg:text-[64px]">
              READ MORE.
              <br />
              REMEMBER MORE.
            </h1>

            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[var(--landing-fg-muted)] sm:mt-4 sm:text-base">
              Your books. Your stories. Your world — now brought to life through AI-powered
              reading and narration.
            </p>

            <div className="pointer-events-auto mt-6 flex flex-wrap items-center justify-center gap-2.5 sm:mt-7 sm:gap-3.5">
              <Link
                href={startReadingHref}
                className="inline-flex items-center gap-2 rounded-full bg-[var(--landing-fg)] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--landing-bg)] transition-all hover:-translate-y-0.5 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-accent)] sm:px-6 sm:py-3 sm:text-xs"
                style={{ boxShadow: "var(--landing-card-shadow)" }}
              >
                <span>Start Reading</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href={ROUTES.LOGIN}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--landing-border)] bg-[var(--landing-surface)] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--landing-fg)] transition-colors hover:border-[var(--landing-accent)] hover:text-[var(--landing-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-accent)] sm:px-6 sm:py-3 sm:text-xs"
              >
                <span>Sign In</span>
              </Link>
              <a
                href="#about"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToLandingSection("about", Boolean(prefersReducedMotion));
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--landing-fg-muted)] transition-colors hover:text-[var(--landing-fg)] sm:text-xs"
              >
                <span>Discover Reamora</span>
              </a>
            </div>
          </div>
        </motion.div>

        {/* Scroll Guidance */}
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{ opacity: revealed ? 1 : 0, y: revealed ? 0 : 10 }}
          transition={{ duration: 0.65, delay: revealed ? 0.25 : 0, ease: "easeOut" }}
          className="pointer-events-none absolute bottom-5 left-1/2 z-30 -translate-x-1/2 sm:bottom-6"
        >
          <div className="inline-flex flex-col items-center gap-1 whitespace-nowrap rounded-2xl border border-white/15 bg-[#16101c]/90 px-4 py-2 text-[10px] font-medium uppercase tracking-[0.24em] text-[#f6eef3] shadow-[0_12px_30px_rgba(16,8,24,0.38)] backdrop-blur-md">
            <span>Scroll to travel</span>
            <ArrowDown className="h-3.5 w-3.5 animate-bounce text-[#cbb7d4]" />
          </div>
        </motion.div>
      </div>
    </section>
  );
}
