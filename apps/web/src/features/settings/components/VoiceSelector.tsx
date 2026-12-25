"use client";

import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface VoiceOption {
  value: string;
  label: string;
}

interface VoiceSelectorProps {
  id: string;
  value: string;
  options: VoiceOption[];
  onChange: (value: string) => void;
  className?: string;
}

export function VoiceSelector({
  id,
  value,
  options,
  onChange,
  className,
}: VoiceSelectorProps) {
  return (
    <div className={cn("relative inline-block", className)}>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 appearance-none rounded-lg border border-border bg-background pl-3 pr-8 text-[12.5px] font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
        strokeWidth={1.75}
      />
    </div>
  );
}
