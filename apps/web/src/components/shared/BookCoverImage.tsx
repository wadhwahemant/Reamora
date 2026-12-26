"use client";

import { useState } from "react";
import { BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";

interface BookCoverImageProps {
  src?: string | null;
  title: string;
  author?: string | null;
  alt?: string;
  className?: string;
  compact?: boolean;
}

export function BookCoverImage({
  src,
  title,
  author,
  alt,
  className,
  compact = false,
}: BookCoverImageProps) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [erroredSrc, setErroredSrc] = useState<string | null>(null);

  const trimmedSrc = typeof src === "string" ? src.trim() : "";
  const loaded = Boolean(trimmedSrc) && loadedSrc === trimmedSrc;
  const errored = Boolean(trimmedSrc) && erroredSrc === trimmedSrc;
  const showFallback = !trimmedSrc || errored;

  if (showFallback) {
    return (
      <div
        role="img"
        aria-label={alt || `${title}${author ? ` by ${author}` : ""}`}
        className={cn(
          "flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-primary/20 via-card to-secondary/40 p-3 text-center text-foreground",
          className
        )}
      >
        <BookOpen
          className={cn(
            "shrink-0 text-primary/70",
            compact ? "h-4 w-4" : "mb-2 h-6 w-6"
          )}
        />
        {!compact && (
          <>
            <p className="line-clamp-3 font-serif text-xs font-medium leading-snug text-foreground">
              {title}
            </p>
            {author && (
              <p className="mt-1 line-clamp-1 text-[10px] text-muted-foreground">
                {author}
              </p>
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-gradient-to-br from-muted via-muted/70 to-primary/10"
        />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={trimmedSrc}
        alt={alt || `${title}${author ? ` by ${author}` : ""}`}
        loading="lazy"
        onLoad={() => setLoadedSrc(trimmedSrc)}
        onError={() => setErroredSrc(trimmedSrc)}
        className={cn(
          "h-full w-full object-cover transition-opacity duration-300",
          loaded ? "opacity-100" : "opacity-0",
          className
        )}
      />
    </div>
  );
}
