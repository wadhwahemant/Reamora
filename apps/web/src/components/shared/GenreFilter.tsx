"use client";

import { cn } from "@/lib/utils";

interface GenreFilterProps<T extends string> {
  options: readonly T[];
  selected: T;
  onSelect: (option: T) => void;
  counts?: Partial<Record<T, number>>;
  variant?: "dark" | "plum";
  scrollable?: boolean;
  className?: string;
}

export function GenreFilter<T extends string>({
  options,
  selected,
  onSelect,
  counts,
  variant = "plum",
  scrollable = false,
  className,
}: GenreFilterProps<T>) {
  return (
    <div
      className={cn(
        "flex items-center gap-2",
        scrollable
          ? "flex-nowrap overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          : "flex-wrap",
        className
      )}
      role="tablist"
    >
      {options.map((option) => {
        const isActive = option === selected;
        const count = counts?.[option];
        return (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-label={typeof count === "number" ? `${option} (${count})` : option}
            onClick={() => onSelect(option)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              scrollable && "shrink-0 whitespace-nowrap",
              isActive
                ? variant === "dark"
                  ? "border-foreground bg-foreground text-background"
                  : "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground/80 hover:bg-muted hover:text-foreground"
            )}
          >
            <span>{option}</span>
            {typeof count === "number" && (
              <span
                className={cn(
                  "text-[11px] tabular-nums",
                  isActive ? "opacity-80" : "text-muted-foreground"
                )}
              >
                ({count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
