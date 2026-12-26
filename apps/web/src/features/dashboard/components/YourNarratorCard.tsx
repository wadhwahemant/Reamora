"use client";

import { ArrowRight, AudioLines } from "lucide-react";
import Link from "next/link";
import { ROUTES } from "@/constants";
import { getNarratorProfileById } from "@/features/narrators";
import { useSettingsStore } from "@/stores";

const WAVEFORM_HEIGHTS = [28, 48, 72, 42, 88, 64, 96, 54, 78, 38, 66, 44, 30];

export function YourNarratorCard() {
  const defaultNarratorId = useSettingsStore((s) => s.defaultNarratorId);
  const narrator = defaultNarratorId ? getNarratorProfileById(defaultNarratorId) : null;

  return (
    <section
      aria-label="Your Narrator"
      className="relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-white/10 p-5 text-[#f6eef3] shadow-[0_14px_34px_rgba(24,13,34,0.22)]"
      style={{
        background:
          "linear-gradient(135deg, #3a2648 0%, #2b1c37 55%, #20142a 100%)",
      }}
    >
      {/* Subtle circular glow behind waveform */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-[#9b74b8]/20 blur-2xl"
      />

      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#e2cde8]">
          <AudioLines className="h-3.5 w-3.5" />
          <span>Your Narrator</span>
        </span>
        {narrator && (
          <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10.5px] font-medium text-[#e8d9ef]">
            {narrator.languageCode}
          </span>
        )}
      </div>

      {narrator ? (
        <div className="relative z-10 mt-3 flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 border-[#b895cb]/50 bg-[#4b335c] shadow-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={narrator.portraitUrl}
                alt={narrator.name}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="min-w-0 space-y-1">
              <h2 className="truncate font-serif text-xl font-medium text-white">
                {narrator.name}
              </h2>
              <p className="truncate text-xs text-[#d6c5df]">
                {narrator.tags.slice(0, 3).join(" · ")}
              </p>
              <Link
                href={ROUTES.NARRATORS}
                className="group mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11.5px] font-medium text-white transition-colors hover:bg-white/20"
              >
                <span>Change Narrator</span>
                <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>

          {/* Gentle audio waveform */}
          <div
            aria-hidden="true"
            className="hidden h-12 shrink-0 items-center gap-1 sm:flex"
          >
            {WAVEFORM_HEIGHTS.map((pct, idx) => (
              <span
                key={idx}
                className="animate-reamora-wave w-1 rounded-full bg-gradient-to-t from-[#966db3] to-[#ead9f3]"
                style={{
                  height: `${pct}%`,
                  animationDelay: `${idx * 0.12}s`,
                }}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="relative z-10 mt-3 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-serif text-xl font-medium text-white">
              Choose Your Narrator
            </h2>
            <p className="text-xs text-[#d6c5df]">
              Select a natural Bulbul voice personality for your reading room.
            </p>
          </div>
          <Link
            href={ROUTES.NARRATORS}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#b895cb] px-4 py-2 text-xs font-medium text-[#1b1122] transition-colors hover:bg-[#caa8dc]"
          >
            <span>Explore Voices</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </section>
  );
}
