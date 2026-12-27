"use client";

import { MessageSquare, ShieldCheck, Sparkles, Volume2 } from "lucide-react";

/**
 * Large open-book hero illustration with orbital arcs, sparkle stars,
 * and a dreamy castle-on-the-hill scene inside the right page.
 */
export function HeroOpenBookIllustration() {
  return (
    <div className="relative mx-auto flex w-full max-w-[540px] items-center justify-center py-4">
      {/* Soft lavender/plum atmospheric aura */}
      <div
        aria-hidden="true"
        className="absolute inset-4 -z-10 rounded-full bg-[radial-gradient(circle_at_55%_45%,rgba(147,112,219,0.28),rgba(196,170,224,0.16)_50%,transparent_75%)] blur-2xl dark:bg-[radial-gradient(circle_at_55%_45%,rgba(147,112,219,0.34),rgba(91,63,99,0.2)_55%,transparent_78%)]"
      />

      <svg
        viewBox="0 0 560 440"
        className="h-auto w-full drop-shadow-[0_28px_48px_rgba(62,38,94,0.22)] dark:drop-shadow-[0_28px_48px_rgba(0,0,0,0.5)]"
        role="img"
        aria-label="Open literary book revealing an atmospheric story world"
      >
        <defs>
          <linearGradient id="heroOrbBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#d8c6ec" stopOpacity="0.65" />
            <stop offset="55%" stopColor="#b99bd9" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#8864b3" stopOpacity="0.25" />
          </linearGradient>
          <linearGradient id="bookCover" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#3c2852" />
            <stop offset="100%" stopColor="#231633" />
          </linearGradient>
          <linearGradient id="leftPageGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#f5efe7" />
            <stop offset="88%" stopColor="#fbf8f3" />
            <stop offset="100%" stopColor="#e5dacd" />
          </linearGradient>
          <linearGradient id="rightPageGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ddd2c6" />
            <stop offset="14%" stopColor="#f7f2ec" />
            <stop offset="100%" stopColor="#eee6dc" />
          </linearGradient>
          <linearGradient id="castleSky" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ece4f5" />
            <stop offset="55%" stopColor="#cbb6e3" />
            <stop offset="100%" stopColor="#8d6aad" />
          </linearGradient>
        </defs>

        {/* Soft lavender backdrop disc */}
        <ellipse cx="300" cy="220" rx="220" ry="190" fill="url(#heroOrbBg)" />

        {/* Orbital lines */}
        <ellipse
          cx="295"
          cy="225"
          rx="238"
          ry="128"
          transform="rotate(-14 295 225)"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.55"
          strokeWidth="1.25"
        />
        <ellipse
          cx="285"
          cy="215"
          rx="200"
          ry="168"
          transform="rotate(18 285 215)"
          fill="none"
          stroke="#7b58a1"
          strokeOpacity="0.22"
          strokeWidth="1"
          strokeDasharray="4 5"
        />

        {/* 4-point sparkle stars */}
        <path
          d="M275 44 L279 56 L291 60 L279 64 L275 76 L271 64 L259 60 L271 56 Z"
          fill="#ffffff"
          fillOpacity="0.92"
        />
        <path
          d="M498 188 L501 196 L509 199 L501 202 L498 210 L495 202 L487 199 L495 196 Z"
          fill="#ffffff"
          fillOpacity="0.85"
        />
        <circle cx="96" cy="148" r="3" fill="#ffffff" fillOpacity="0.7" />
        <circle cx="476" cy="108" r="2.5" fill="#ffffff" fillOpacity="0.6" />

        {/* Angled Open Book */}
        <g transform="translate(58, 56) rotate(-7 220 170)">
          {/* Hardcover base */}
          <path
            d="M24 58 Q210 34 224 48 Q238 34 424 58 L442 308 Q236 286 224 300 Q212 286 14 308 Z"
            fill="url(#bookCover)"
          />

          {/* Stacked page edges */}
          <path
            d="M24 54 L224 48 L224 294 L18 300 Z"
            fill="#e4d9cc"
          />
          <path
            d="M424 54 L434 298 L224 294 L224 48 Z"
            fill="#ded2c4"
          />

          {/* Left Page */}
          <path
            d="M32 50 Q128 38 224 52 L224 292 Q128 278 26 294 Z"
            fill="url(#leftPageGrad)"
          />

          {/* Left Page Typography Lines */}
          <g fill="#5b4858" fillOpacity="0.34">
            <rect x="60" y="84" width="24" height="24" rx="4" fill="#6b468c" fillOpacity="0.32" />
            <rect x="92" y="86" width="102" height="4.5" rx="2.2" />
            <rect x="92" y="96" width="96" height="4.5" rx="2.2" />
            <rect x="92" y="106" width="84" height="4.5" rx="2.2" />

            <rect x="60" y="124" width="132" height="4.5" rx="2.2" />
            <rect x="60" y="135" width="126" height="4.5" rx="2.2" />
            <rect x="60" y="146" width="134" height="4.5" rx="2.2" />
            <rect x="60" y="157" width="114" height="4.5" rx="2.2" />

            <rect x="60" y="178" width="130" height="4.5" rx="2.2" />
            <rect x="60" y="189" width="122" height="4.5" rx="2.2" />
            <rect x="60" y="200" width="132" height="4.5" rx="2.2" />
            <rect x="60" y="211" width="118" height="4.5" rx="2.2" />
            <rect x="60" y="222" width="128" height="4.5" rx="2.2" />
            <rect x="60" y="233" width="92" height="4.5" rx="2.2" />
          </g>

          {/* Right Page */}
          <path
            d="M224 52 Q320 32 416 44 L424 290 Q320 278 224 292 Z"
            fill="url(#rightPageGrad)"
          />

          {/* Right Page Illustrated Story Scene */}
          <clipPath id="rightPageArtClip">
            <path d="M244 64 Q320 50 398 60 L404 270 Q320 262 244 274 Z" />
          </clipPath>
          <g clipPath="url(#rightPageArtClip)">
            <rect x="236" y="46" width="176" height="236" fill="url(#castleSky)" />
            {/* Soft mist clouds */}
            <ellipse cx="290" cy="110" rx="58" ry="18" fill="#ffffff" fillOpacity="0.45" />
            <ellipse cx="358" cy="138" rx="48" ry="14" fill="#ffffff" fillOpacity="0.35" />

            {/* Castle on distant hill */}
            <path
              d="M286 184 L286 132 L294 120 L302 132 L302 146 L314 146 L314 114 L322 96 L330 114 L330 144 L344 144 L344 124 L352 108 L360 124 L360 184 Z"
              fill="#5d3f7a"
              fillOpacity="0.82"
            />
            {/* Distant hills */}
            <path
              d="M238 224 Q295 178 355 200 Q385 210 410 192 L410 278 L238 278 Z"
              fill="#4b2f66"
              fillOpacity="0.72"
            />
            {/* Foreground slope & reader silhouette */}
            <path
              d="M238 250 Q310 226 408 262 L408 282 L238 282 Z"
              fill="#2f1c42"
              fillOpacity="0.88"
            />
            <circle cx="318" cy="218" r="5" fill="#231433" />
            <path
              d="M312 224 Q318 222 324 224 L329 252 L307 252 Z"
              fill="#231433"
            />
          </g>

          {/* Center Spine Shadow */}
          <rect x="218" y="50" width="12" height="242" fill="#2a1938" fillOpacity="0.14" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Section 3: Emotion-Conveying Narrator visual — reader immersed in headphones
 * with flowing lavender sound-wave ribbons.
 */
export function EmotionListenerIllustration() {
  return (
    <div className="relative flex h-full min-h-[260px] w-full items-center justify-center overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_35%_40%,#e6d7f3_0%,#f4ebf8_55%,#faf5f8_100%)] p-6 dark:bg-[radial-gradient(circle_at_35%_40%,rgba(123,88,161,0.34)_0%,rgba(53,36,71,0.65)_60%,rgba(30,20,42,0.9)_100%)]">
      <svg
        viewBox="0 0 460 280"
        className="h-auto w-full max-w-[430px]"
        role="img"
        aria-label="Listener wearing headphones with expressive emotion waveforms"
      >
        <defs>
          <linearGradient id="ribbonGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#9c73c7" stopOpacity="0.2" />
            <stop offset="50%" stopColor="#7a51a6" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#b993dc" stopOpacity="0.15" />
          </linearGradient>
          <linearGradient id="faceShade" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f5e7ee" />
            <stop offset="100%" stopColor="#dec7db" />
          </linearGradient>
        </defs>

        {/* Flowing audio ribbons */}
        <path
          d="M12 195 C88 155, 130 230, 210 205 C280 182, 330 245, 448 188"
          fill="none"
          stroke="url(#ribbonGrad)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M20 220 C110 182, 165 255, 250 218 C320 188, 365 232, 444 210"
          fill="none"
          stroke="#7a51a6"
          strokeOpacity="0.25"
          strokeWidth="4"
          strokeLinecap="round"
        />

        {/* Stylized serene listener silhouette & headphones */}
        <g transform="translate(88, 28)">
          {/* Hair / atmospheric halo */}
          <path
            d="M52 152 C24 128, 26 62, 74 34 C122 6, 178 30, 186 84 C194 138, 174 198, 132 214 C96 226, 70 184, 52 152 Z"
            fill="#493161"
            fillOpacity="0.88"
          />
          {/* Face profile */}
          <path
            d="M124 62 C156 64, 174 88, 174 118 C174 148, 152 174, 122 176 C98 176, 86 156, 86 124 C86 86, 102 62, 124 62 Z"
            fill="url(#faceShade)"
          />
          {/* Closed peaceful eye */}
          <path
            d="M138 112 Q146 118 154 112"
            fill="none"
            stroke="#3d2752"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Headphone band & earcup */}
          <path
            d="M90 104 C90 48, 152 38, 164 88"
            fill="none"
            stroke="#dcd0ea"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <rect x="86" y="96" width="38" height="46" rx="19" fill="#f7f1fa" stroke="#b9a0d4" strokeWidth="2.5" />
          <rect x="95" y="105" width="20" height="28" rx="10" fill="#cbb6e3" />
        </g>

        {/* Expressive voice waveform bars */}
        <g transform="translate(292, 124)" fill="#6f4a96">
          {[14, 28, 44, 24, 54, 34, 48, 22, 36, 18, 28, 12].map((h, i) => (
            <rect
              key={i}
              x={i * 11}
              y={(56 - h) / 2}
              width="5"
              height={h}
              rx="2.5"
              fillOpacity={0.45 + (i % 3) * 0.2}
            />
          ))}
        </g>

        {/* Sparkle accents */}
        <path
          d="M366 64 L369 72 L377 75 L369 78 L366 86 L363 78 L355 75 L363 72 Z"
          fill="#ffffff"
          fillOpacity="0.9"
        />
        <circle cx="332" cy="84" r="2.5" fill="#7a51a6" fillOpacity="0.45" />
      </svg>
    </div>
  );
}

/**
 * Section 4: Ask Your Narrator conversational mockup visual.
 */
export function AskNarratorMockupIllustration() {
  return (
    <div className="relative flex min-h-[260px] w-full flex-col justify-center overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_75%_25%,#d8c4eb_0%,#ebe1f5_58%,#f6f0fa_100%)] p-6 sm:p-8 dark:bg-[radial-gradient(circle_at_75%_25%,rgba(123,88,161,0.34)_0%,rgba(53,36,71,0.72)_60%,rgba(30,20,42,0.92)_100%)]">
      {/* User Question Pill */}
      <div className="mb-3 ml-auto flex max-w-[260px] items-center gap-2 rounded-2xl rounded-br-sm bg-[#553870] px-4 py-2.5 text-xs font-medium text-white shadow-lg shadow-[#4b2f66]/25">
        <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#e6d6f5]" />
        <span>Who is the main character?</span>
      </div>

      {/* Narrator Grounded Response Card */}
      <div className="mx-auto w-full max-w-[360px] rounded-2xl border border-[#cbb7df]/60 bg-[#fcf9f5]/95 p-4 text-[#231829] shadow-xl shadow-[#4b2f66]/10 dark:border-white/15 dark:bg-[#241930]/95 dark:text-[#f7efe6]">
        <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-medium text-[#6b4d87] dark:text-[#d5bfe8]">
          <span className="inline-flex items-center gap-1.5">
            <Volume2 className="h-3.5 w-3.5" />
            <span>Narrator Reply · Same Bulbul Voice</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#efe6f7] px-2 py-0.5 text-[10px] text-[#553870] dark:bg-[#3b294d] dark:text-[#e2cde8]">
            <ShieldCheck className="h-3 w-3" />
            <span>Spoiler Shield</span>
          </span>
        </div>

        <p className="text-[13px] leading-relaxed text-[#35263d] dark:text-[#e9dfee]">
          Based on the chapters you&apos;ve read so far, Huckleberry Finn is a resourceful boy
          navigating life along the Mississippi River with a fiercely independent spirit.
        </p>

        {/* Mini audio waveform */}
        <div className="mt-3 flex items-center justify-center gap-1">
          {[10, 18, 26, 14, 28, 20, 12, 22, 16, 10].map((h, idx) => (
            <span
              key={idx}
              style={{ height: `${h}px` }}
              className="w-1 rounded-full bg-[#6f4a96]/65 dark:bg-[#c8a8e8]/75"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Section 5: Living Narrator & Predictive Story Intelligence visual.
 */
export function LivingNarratorPredictiveVisual() {
  return (
    <div className="relative flex min-h-[250px] w-full flex-col justify-center gap-3 overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_25%_30%,#eddbe8_0%,#e7dcf3_55%,#f6f0fa_100%)] p-6 sm:p-8 dark:bg-[radial-gradient(circle_at_25%_30%,rgba(139,92,166,0.28)_0%,rgba(53,36,71,0.72)_60%,rgba(30,20,42,0.92)_100%)]">
      <div className="rounded-2xl border border-[#cbb7df]/60 bg-[#fcf9f5]/95 p-4 text-[#231829] shadow-lg dark:border-white/15 dark:bg-[#241930]/95 dark:text-[#f7efe6]">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#553870] dark:text-[#e2cde8]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Narrator Reaction</span>
          </span>
          <div className="inline-flex items-center gap-1 rounded-full bg-[#efe6f7] p-0.5 text-[10px] font-medium text-[#553870] dark:bg-[#3b294d] dark:text-[#e2cde8]">
            <span className="px-2 py-0.5 opacity-60">None</span>
            <span className="rounded-full bg-[#553870] px-2 py-0.5 text-white">Medium</span>
            <span className="px-2 py-0.5 opacity-60">More</span>
          </div>
        </div>
        <p className="font-[family-name:var(--font-instrument-serif)] text-base italic leading-snug text-[#3c2a47] dark:text-[#efe5f5]">
          &ldquo;Notice how quietly the tone shifts here—something pivotal is about to unfold.&rdquo;
        </p>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#cbb7df]/45 bg-white/75 px-3.5 py-2.5 text-[11px] text-[#4b3857] dark:border-white/10 dark:bg-white/5 dark:text-[#d8c8e2]">
        <span className="font-medium">Upcoming Story Lookahead</span>
        <div className="flex items-center gap-1.5">
          <span className="rounded-md bg-[#553870] px-2 py-0.5 text-[10px] font-medium text-white">
            Seg 12
          </span>
          <span className="rounded-md bg-[#e5d8f1] px-2 py-0.5 text-[10px] font-medium text-[#4b2f66] dark:bg-[#3c2b4f] dark:text-[#e2cde8]">
            Seg 13 · Analyzed
          </span>
          <span className="rounded-md bg-[#efe6f7] px-2 py-0.5 text-[10px] text-[#6b4d87] dark:bg-[#2f213f] dark:text-[#cbb6db]">
            Seg 14
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Section 6: Remember More — Fanned real Reamora book covers on soft lavender backdrop.
 */
export function RememberMoreCoversVisual() {
  return (
    <div className="relative flex min-h-[260px] w-full items-center justify-center overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_50%_50%,#e4d5f2_0%,#f1e9f8_60%,#faf6f4_100%)] p-6 dark:bg-[radial-gradient(circle_at_50%_50%,rgba(123,88,161,0.34)_0%,rgba(53,36,71,0.72)_60%,rgba(30,20,42,0.92)_100%)]">
      <div
        aria-hidden="true"
        className="absolute h-48 w-72 rounded-full bg-[#cbb2e6]/45 blur-xl dark:bg-[#7b58a1]/30"
      />
      <div className="relative flex items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/covers/dune.svg"
          alt="Dune book cover"
          className="h-44 w-30 -rotate-6 rounded-xl border border-black/10 object-cover shadow-xl transition-transform duration-300 hover:-translate-y-1 sm:h-48 sm:w-32"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/covers/1984.svg"
          alt="1984 book cover"
          className="z-10 -mx-3 h-48 w-32 -translate-y-2 rounded-xl border border-black/10 object-cover shadow-2xl transition-transform duration-300 hover:-translate-y-3 sm:h-52 sm:w-36"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/covers/alchemist.svg"
          alt="The Alchemist book cover"
          className="h-44 w-30 rotate-6 rounded-xl border border-black/10 object-cover shadow-xl transition-transform duration-300 hover:-translate-y-1 sm:h-48 sm:w-32"
        />
      </div>
    </div>
  );
}

/**
 * Section 7: Predictive Story Intelligence — story continuity & lookahead timeline visual.
 */
export function PredictiveTimelineVisual() {
  const steps = [
    { label: "Seg 11", status: "Listened", tone: "Calm", active: false },
    { label: "Seg 12", status: "Playing Now", tone: "Tense", active: true },
    { label: "Seg 13", status: "Context Prepared", tone: "Shift Ahead", active: false },
    { label: "Seg 14", status: "Queued", tone: "Reflective", active: false },
  ];

  return (
    <div className="relative flex min-h-[250px] w-full flex-col justify-center gap-3 overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_70%_30%,#e2d2f0_0%,#eee5f6_55%,#f8f3fa_100%)] p-6 sm:p-8 dark:bg-[radial-gradient(circle_at_70%_30%,rgba(123,88,161,0.34)_0%,rgba(53,36,71,0.72)_60%,rgba(30,20,42,0.92)_100%)]">
      <div className="flex items-center justify-between text-xs font-medium text-[#5c3c78] dark:text-[#d8bfe8]">
        <span>Story Continuity Timeline</span>
        <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[10px] dark:bg-white/10">
          Lookahead Window
        </span>
      </div>

      <div className="space-y-2.5">
        {steps.map((step) => (
          <div
            key={step.label}
            className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs transition-colors ${
              step.active
                ? "border-[#5c3c78]/50 bg-[#5c3c78] text-white shadow-md"
                : "border-[#cbb7df]/50 bg-white/85 text-[#2d1f36] dark:border-white/10 dark:bg-[#241930]/85 dark:text-[#f5eef9]"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span className="font-semibold">{step.label}</span>
              <span className={step.active ? "text-white/85" : "text-muted-foreground"}>
                {step.status}
              </span>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                step.active
                  ? "bg-white/20 text-white"
                  : "bg-[#efe6f7] text-[#553870] dark:bg-[#3b294d] dark:text-[#e2cde8]"
              }`}
            >
              {step.tone}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Section 8: Immersive Reading Experience — two-page open-book reader mockup.
 */
export function ImmersiveReaderShowcaseVisual() {
  return (
    <div className="relative flex min-h-[270px] w-full items-center justify-center overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_30%_30%,#3a264d_0%,#241733_70%,#191024_100%)] p-5 sm:p-7">
      <div className="w-full max-w-[440px] rounded-xl bg-[#2a1f28] p-2 shadow-2xl ring-1 ring-white/15">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg bg-[#d8cabd]">
          <div className="bg-[#f8f3ec] p-3.5 text-[#2b1f27]">
            <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-[#6d4f8a]">
              Chapter I
            </p>
            <p className="font-[family-name:var(--font-instrument-serif)] text-xs leading-relaxed">
              The Time Traveller was expounding a recondite matter to us. His grey eyes shone and
              twinkled, and his usually pale face was flushed and animated.
            </p>
            <p className="mt-2 rounded bg-[#cbb7d4]/50 px-1.5 py-1 font-[family-name:var(--font-instrument-serif)] text-xs leading-relaxed">
              &ldquo;You must follow me carefully. I shall have to controvert one or two ideas
              that are almost universally accepted.&rdquo;
            </p>
          </div>
          <div className="bg-[#f4ede4] p-3.5 text-[#2b1f27]">
            <p className="font-[family-name:var(--font-instrument-serif)] text-xs leading-relaxed">
              &ldquo;Clearly,&rdquo; the Time Traveller proceeded, &ldquo;any real body must have
              extension in four directions: Length, Breadth, Thickness, and Duration.&rdquo;
            </p>
            <div className="mt-6 flex items-center justify-between border-t border-[#d8cabd] pt-2 text-[9px] text-[#6a5866]">
              <span>Page 2 of 24</span>
              <span>8% read</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
