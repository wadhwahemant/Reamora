"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollTrigger } from "@/animations/gsapConfig";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { services } from "@/services";
import type { CatalogueBookItem } from "@/services/rest/catalogue.rest";
import "../styles/landing-tokens.css";
import { BookTunnelHero } from "./BookTunnelHero";
import { LandingMagicEntrance } from "./LandingMagicEntrance";
import { LandingNavigation, scrollToLandingSection } from "./LandingNavigation";
import { LandingSections } from "./sections/LandingSections";

/**
 * Official Unified Reamora Landing Page (Sections 01–09 at `/`).
 * Supports direct hash URLs (`/#about`, `/#features`, `/#library`, `/#story-world`,
 * `/#how-it-works`, `/#developers`, `/#contact`) and live catalogue integration.
 */
export function CinematicLandingView() {
  const prefersReducedMotion = useReducedMotion();
  const [catalogueBooks, setCatalogueBooks] = useState<CatalogueBookItem[]>([]);
  const [heroRevealed, setHeroRevealed] = useState(false);

  const handleRevealStart = useCallback(() => {
    setHeroRevealed(true);
  }, []);

  useEffect(() => {
    let active = true;
    void services.catalogue
      .listPublicCatalogue()
      .then((res) => {
        if (active && Array.isArray(res.books)) {
          setCatalogueBooks(res.books);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // Support direct hash URLs (e.g. /#about, /#features) and post-redirect landing
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleHashNavigation = () => {
      const rawHash = window.location.hash.replace(/^#/, "").trim();
      if (!rawHash) return;
      ScrollTrigger.refresh();
      window.requestAnimationFrame(() => {
        scrollToLandingSection(rawHash, prefersReducedMotion);
      });
    };

    const timer = window.setTimeout(handleHashNavigation, 120);
    window.addEventListener("hashchange", handleHashNavigation);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", handleHashNavigation);
    };
  }, [prefersReducedMotion]);

  const { catalogueByTitle, bookIdByTitle } = useMemo(() => {
    const byTitle: Record<string, CatalogueBookItem> = {};
    const idMap: Record<string, string> = {};
    for (const item of catalogueBooks) {
      const key = item.title.trim().toLowerCase();
      byTitle[key] = item;
      idMap[key] = item.id;
    }
    return { catalogueByTitle: byTitle, bookIdByTitle: idMap };
  }, [catalogueBooks]);

  return (
    <div className="reamora-landing-theme min-h-screen w-full overflow-x-clip">
      <LandingMagicEntrance onRevealStart={handleRevealStart} />
      <LandingNavigation />
      <main>
        <BookTunnelHero
          bookIdByTitle={bookIdByTitle}
          revealed={heroRevealed || Boolean(prefersReducedMotion)}
        />
        <LandingSections catalogueByTitle={catalogueByTitle} />
      </main>
    </div>
  );
}
