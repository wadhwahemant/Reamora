"use client";

export function HeroSanctuary() {
  return (
    <section
      aria-label="Welcome to Reamora"
      className="animate-reamora-fade relative overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-br from-[#f8f1f5] via-[#efe1ec] to-[#d9c4de] px-6 py-8 shadow-[0_14px_40px_rgba(48,26,64,0.08)] dark:from-[#261a30] dark:via-[#2f1f3d] dark:to-[#3e2950] sm:px-10 sm:py-10"
    >
      {/* Atmospheric celestial & arched window illustration */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 hidden w-[52%] overflow-hidden md:block"
      >
        <svg
          viewBox="0 0 560 280"
          className="h-full w-full object-cover opacity-90"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <linearGradient id="reamora-window-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9c7bb5" stopOpacity="0.85" />
              <stop offset="55%" stopColor="#cfb5dc" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#f2dff0" stopOpacity="0.45" />
            </linearGradient>
            <linearGradient id="reamora-hill-1" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#5d4274" stopOpacity="0.75" />
              <stop offset="100%" stopColor="#3c284e" stopOpacity="0.9" />
            </linearGradient>
          </defs>

          {/* Soft ambient glow */}
          <circle cx="340" cy="115" r="145" fill="url(#reamora-window-sky)" opacity="0.35" />

          {/* Arched Window Frame */}
          <path
            d="M235 280V112C235 55 280 14 338 14C396 14 441 55 441 112V280H235Z"
            fill="url(#reamora-window-sky)"
            stroke="#5b3f6f"
            strokeOpacity="0.35"
            strokeWidth="2.5"
          />

          {/* Distant spires & twilight hills inside window */}
          <path
            d="M235 225C268 198 302 195 335 208C368 221 405 190 441 205V280H235V225Z"
            fill="url(#reamora-hill-1)"
          />
          <path
            d="M372 196V150L380 132L388 150V196H372ZM391 198V165L397 152L403 165V198H391Z"
            fill="#472f5b"
            opacity="0.85"
          />

          {/* Subtle bookshelves on far right */}
          <g opacity="0.32" fill="#3a254b">
            <rect x="462" y="24" width="90" height="256" rx="4" />
            <rect x="472" y="54" width="14" height="44" rx="2" fill="#705187" />
            <rect x="490" y="60" width="12" height="38" rx="2" fill="#8969a1" />
            <rect x="506" y="50" width="16" height="48" rx="2" fill="#5e4274" />
            <rect x="472" y="132" width="18" height="46" rx="2" fill="#8969a1" />
            <rect x="494" y="138" width="14" height="40" rx="2" fill="#705187" />
          </g>

          {/* Floating pages */}
          <path
            d="M175 110C190 104 205 106 218 116C205 123 190 124 175 110Z"
            fill="#faf4f8"
            fillOpacity="0.82"
          />
          <path
            d="M452 142C466 135 480 138 492 149C479 156 465 156 452 142Z"
            fill="#faf4f8"
            fillOpacity="0.72"
          />

          {/* Celestial stars */}
          <path
            d="M312 64L314.5 70L320.5 72.5L314.5 75L312 81L309.5 75L303.5 72.5L309.5 70L312 64Z"
            fill="#fdf8fc"
            opacity="0.9"
          />
          <circle cx="272" cy="88" r="1.8" fill="#fdf8fc" opacity="0.75" />
          <circle cx="388" cy="76" r="2" fill="#fdf8fc" opacity="0.8" />
          <circle cx="204" cy="64" r="1.5" fill="#684979" opacity="0.45" />
        </svg>
      </div>

      {/* Left Editorial Copy */}
      <div className="relative z-10 max-w-[540px] space-y-3.5">
        <div className="flex items-center gap-3">
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className="text-primary"
          >
            <path
              d="M8 1L9.6 6.4L15 8L9.6 9.6L8 15L6.4 9.6L1 8L6.4 6.4L8 1Z"
              fill="currentColor"
            />
          </svg>
          <span className="h-px w-20 bg-primary/35" />
        </div>

        <h1 className="font-serif text-4xl font-medium leading-[1.08] tracking-[-0.02em] text-foreground sm:text-[46px]">
          Another chapter awaits <span className="italic text-primary">you.</span>
        </h1>

        <p className="max-w-[440px] text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
          Dive into stories, explore new worlds, and let Reamora bring them to life.
        </p>
      </div>
    </section>
  );
}
