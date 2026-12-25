import type { DailyQuoteItem } from "../mocks/dashboard.mock";

interface DailyQuoteCardProps {
  item: DailyQuoteItem;
}

export function DailyQuoteCard({ item }: DailyQuoteCardProps) {
  return (
    <aside
      aria-label="Daily Literary Quote"
      className="relative flex h-full min-h-[132px] items-center justify-between overflow-hidden rounded-xl border border-border bg-secondary/55 px-5 py-4"
    >
      <div className="relative z-10 max-w-[74%] space-y-2">
        <blockquote className="font-serif text-[16.5px] italic leading-snug text-foreground sm:text-[18px]">
          &ldquo;{item.quote}&rdquo;
        </blockquote>
        <p className="text-[11.5px] font-medium text-muted-foreground">
          — {item.bookTitle} · {item.author}
        </p>
      </div>

      {/* Subtle restrained literary silhouette */}
      <svg
        viewBox="0 0 140 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 h-28 w-32 text-primary/30"
      >
        <path d="M18 120 Q80 76 140 94 L140 120 Z" fill="currentColor" />
        <circle cx="96" cy="54" r="2.2" fill="currentColor" />
        <circle cx="118" cy="36" r="1.6" fill="currentColor" />
        <circle cx="74" cy="40" r="1.4" fill="currentColor" />
        <path
          d="M95 88 C95 72, 102 64, 106 52"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="106" cy="50" r="4.5" fill="currentColor" />
      </svg>
    </aside>
  );
}
