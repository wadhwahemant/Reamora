"use client";

import { cn } from "@/lib/utils";

interface GenreFilterProps<T extends string> {
  options: readonly T[];
  selected: T;
  onSelect: (option: T) => void;
  variant?: "dark" | "plum";
  className?: string;
}

export function GenreFilter<T extends string>({
  options,
  selected,
  onSelect,
  variant = "plum",
  className,
}: GenreFilterProps<T>) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)} role="tablist">
      {options.map((option) => {
        const isActive = option === selected;
        return (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelect(option)}
            className={cn(
              "rounded-full border px-4 py-1.5 text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isActive
                ? variant === "dark"
                  ? "border-foreground bg-foreground text-background"
                  : "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground/80 hover:bg-muted hover:text-foreground"
            )}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}
