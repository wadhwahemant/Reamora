import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

const MOTES: ReadonlyArray<{
  top: string;
  left: string;
  size: number;
  delay: string;
  duration: string;
}> = [
  { top: "24%", left: "34%", size: 4, delay: "0s", duration: "3.1s" },
  { top: "30%", left: "66%", size: 3, delay: "0.6s", duration: "2.8s" },
  { top: "68%", left: "30%", size: 3, delay: "1.1s", duration: "3.4s" },
  { top: "64%", left: "69%", size: 4, delay: "0.35s", duration: "3.0s" },
  { top: "46%", left: "22%", size: 3, delay: "0.9s", duration: "3.6s" },
  { top: "48%", left: "77%", size: 3, delay: "0.2s", duration: "2.9s" },
] as const;

/**
 * Crisp SVG geometry matching Reamora's official Book-and-Star emblem.
 */
export function ReamoraEmblemMark({ className = "h-8 w-9" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M18 1.5L19.6 5.6L24 6L20.6 8.8L21.7 13L18 10.6L14.3 13L15.4 8.8L12 6L16.4 5.6L18 1.5Z"
        fill="currentColor"
      />
      <path
        d="M4.5 14.5C9.5 13.8 14.2 15.2 17.2 18.2V28.5C13.8 25.8 9.2 24.8 4.5 25.4V14.5Z"
        fill="currentColor"
      />
      <path
        d="M31.5 14.5C26.5 13.8 21.8 15.2 18.8 18.2V28.5C22.2 25.8 26.8 24.8 31.5 25.4V14.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

export interface ReamoraMagicScreenProps {
  message?: string;
  submessage?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Server- and client-safe theme-matched magical redirect & loading screen.
 * Automatically adapts between Light Mode (Literary Ivory `#FAF7F0` + `#B18A50`)
 * and Dark Mode (Midnight Library `#111116` + `#C5A36A`) via CSS variables.
 */
export function ReamoraMagicScreen({
  message = "Entering the world of stories...",
  submessage = "Every page holds a world.",
  compact = false,
  className,
}: ReamoraMagicScreenProps) {
  const backdropStyle: CSSProperties | undefined = compact
    ? undefined
    : {
        backgroundColor: "var(--reamora-magic-bg)",
        color: "var(--reamora-magic-fg)",
        backgroundImage:
          "radial-gradient(circle at 50% 44%, var(--reamora-magic-glow) 0%, var(--reamora-magic-bg-soft) 45%, var(--reamora-magic-bg) 84%)",
      };

  return (
    <div
      role="status"
      aria-live="polite"
      style={backdropStyle}
      className={cn(
        "relative flex flex-col items-center justify-center overflow-hidden px-6 text-center transition-colors duration-200",
        compact
          ? "min-h-[210px] rounded-xl py-8 text-[var(--reamora-magic-fg)]"
          : "min-h-screen w-full py-12",
        className
      )}
    >
      {/* Subtle floating luminous motes */}
      {!compact && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          {MOTES.map((mote, index) => (
            <span
              key={index}
              className="animate-reamora-magic-mote absolute rounded-full"
              style={{
                top: mote.top,
                left: mote.left,
                width: mote.size,
                height: mote.size,
                backgroundColor: "var(--reamora-magic-accent)",
                boxShadow: "0 0 12px 3px var(--reamora-magic-glow)",
                animationDelay: mote.delay,
                animationDuration: mote.duration,
              }}
            />
          ))}
        </div>
      )}

      {/* Center Emblem Medallion with Orbiting Antique-Gold Rings */}
      <div
        aria-hidden="true"
        className={cn(
          "relative flex items-center justify-center",
          compact ? "h-20 w-20" : "h-28 w-28"
        )}
      >
        <div
          className="animate-reamora-magic-breathe absolute inset-0 rounded-full blur-xl"
          style={{
            background:
              "radial-gradient(circle, var(--reamora-magic-glow) 0%, transparent 72%)",
          }}
        />

        <div
          className="animate-reamora-magic-orbit absolute inset-1 rounded-full border"
          style={{ borderColor: "var(--reamora-magic-border)" }}
        >
          <span
            className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full"
            style={{
              backgroundColor: "var(--reamora-magic-accent)",
              boxShadow: "0 0 10px 2px var(--reamora-magic-glow)",
            }}
          />
        </div>

        <div
          className="animate-reamora-magic-orbit-reverse absolute inset-3.5 rounded-full border border-dashed"
          style={{ borderColor: "var(--reamora-magic-border)" }}
        />

        <div
          className="relative z-10 flex h-14 w-14 items-center justify-center rounded-full border backdrop-blur-sm"
          style={{
            borderColor: "var(--reamora-magic-border)",
            backgroundColor: compact ? "var(--reamora-surface)" : "var(--reamora-magic-surface)",
            boxShadow: "0 10px 30px var(--reamora-magic-glow)",
            color: "var(--reamora-magic-accent)",
          }}
        >
          <ReamoraEmblemMark className={compact ? "h-6 w-7" : "h-7 w-8"} />
        </div>
      </div>

      {/* Literary Whisper Copy */}
      <div className="relative z-10 mt-6 flex max-w-md flex-col items-center gap-2">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="h-px w-7"
            style={{ backgroundColor: "var(--reamora-magic-accent)", opacity: 0.55 }}
          />
          <span
            className="text-[10px] font-semibold uppercase tracking-[0.28em]"
            style={{ color: "var(--reamora-magic-accent)" }}
          >
            Reamora
          </span>
          <span
            aria-hidden="true"
            className="h-px w-7"
            style={{ backgroundColor: "var(--reamora-magic-accent)", opacity: 0.55 }}
          />
        </div>

        <p
          className="font-serif text-lg font-medium tracking-tight sm:text-xl"
          style={{ color: compact ? "var(--foreground)" : "var(--reamora-magic-fg)" }}
        >
          {message}
        </p>

        {submessage && (
          <p
            className="text-xs tracking-wide"
            style={{ color: compact ? "var(--muted-foreground)" : "var(--reamora-magic-muted)" }}
          >
            {submessage}
          </p>
        )}
      </div>
    </div>
  );
}
