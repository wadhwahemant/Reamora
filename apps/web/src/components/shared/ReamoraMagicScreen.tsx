import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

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
 * Standard theme-matched loading & redirect state using Reamora's normal background and spinner.
 */
export function ReamoraMagicScreen({
  message = "Loading...",
  submessage,
  compact = false,
  className,
}: ReamoraMagicScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center bg-background px-6 text-center text-foreground",
        compact ? "min-h-[180px] rounded-xl py-8" : "min-h-screen w-full py-12",
        className
      )}
    >
      <Loader2 className="h-7 w-7 animate-spin text-primary" aria-hidden="true" />
      <p className="mt-3 text-sm font-medium text-foreground">{message}</p>
      {submessage && (
        <p className="mt-1 text-xs text-muted-foreground">{submessage}</p>
      )}
    </div>
  );
}
