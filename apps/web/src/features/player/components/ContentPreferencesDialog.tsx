"use client";

import { Filter, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useSettingsStore } from "@/stores";
import {
  CONTENT_FILTER_CATEGORY_META,
  type SectionClassification,
  type SkipSectionCategory,
} from "../utils/content-filtering";

interface ContentPreferencesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bookTitle?: string;
  detectedSections?: SectionClassification[];
}

export function ContentPreferencesDialog({
  open,
  onOpenChange,
  bookTitle,
  detectedSections = [],
}: ContentPreferencesDialogProps) {
  const {
    contentFilterPreferences,
    setContentFilterPreferences,
    setContentFilterCategory,
    resetContentFilterPreferences,
  } = useSettingsStore();

  const countsByCategory = detectedSections.reduce<Partial<Record<SkipSectionCategory, number>>>(
    (acc, sec) => {
      acc[sec.category] = (acc[sec.category] ?? 0) + 1;
      return acc;
    },
    {}
  );

  const mainCount = countsByCategory.main ?? 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-hidden border-border bg-card p-0 sm:max-w-[640px]">
        <div className="border-b border-border px-6 py-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-serif text-2xl font-medium text-foreground">
              <Filter className="h-5 w-5 text-primary" />
              <span>Content Preferences</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Choose which supplementary sections to skip. Definitions, examples, tables, and
              educational sections are always preserved.
            </DialogDescription>
          </DialogHeader>
        </div>

        <ScrollArea className="max-h-[calc(90vh-140px)] px-6 py-4">
          <div className="space-y-5">
            {detectedSections.length > 0 && (
              <section
                aria-label="Detected book structure"
                className="rounded-xl border border-border bg-background/70 p-3.5"
              >
                <p className="text-xs font-medium text-foreground">
                  {bookTitle ? `Detected in "${bookTitle}"` : "Detected Document Structure"}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                  <span className="rounded-full bg-primary/12 px-2.5 py-0.5 font-medium text-primary">
                    Main sections: {mainCount}
                  </span>
                  {CONTENT_FILTER_CATEGORY_META.map((cat) => {
                    const count = countsByCategory[cat.id] ?? 0;
                    if (count === 0) return null;
                    return (
                      <span
                        key={cat.id}
                        className="rounded-full border border-border bg-card px-2.5 py-0.5 text-muted-foreground"
                      >
                        {cat.label.replace(/^Skip\s+/i, "")}: {count}
                      </span>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Front-matter Skip Mode (Manual vs Automatic) */}
            <section aria-label="Introductory material handling" className="space-y-2">
              <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Introductory &amp; Front Matter
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    setContentFilterPreferences({ skipFrontMatterMode: "manual" })
                  }
                  className={cn(
                    "flex flex-col rounded-xl border p-3 text-left transition-colors",
                    (contentFilterPreferences.skipFrontMatterMode ?? "manual") === "manual"
                      ? "border-primary bg-primary/10"
                      : "border-border bg-background/60 hover:bg-background"
                  )}
                >
                  <span className="text-xs font-medium text-foreground">
                    Manual (&ldquo;Skip to story&rdquo; button)
                  </span>
                  <span className="mt-0.5 text-[11px] text-muted-foreground">
                    Show a compact Skip to story button while reading front matter.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setContentFilterPreferences({ skipFrontMatterMode: "auto" })
                  }
                  className={cn(
                    "flex flex-col rounded-xl border p-3 text-left transition-colors",
                    contentFilterPreferences.skipFrontMatterMode === "auto"
                      ? "border-primary bg-primary/10"
                      : "border-border bg-background/60 hover:bg-background"
                  )}
                >
                  <span className="text-xs font-medium text-foreground">
                    Automatic
                  </span>
                  <span className="mt-0.5 text-[11px] text-muted-foreground">
                    Open new books directly at the detected story start.
                  </span>
                </button>
              </div>
            </section>

            {/* Skip Behavior */}
            <section aria-label="Skip behavior" className="space-y-2">
              <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                When a section is skipped
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    setContentFilterPreferences({ behavior: "skip_narration" })
                  }
                  className={cn(
                    "flex flex-col rounded-xl border p-3 text-left transition-colors",
                    contentFilterPreferences.behavior === "skip_narration"
                      ? "border-primary bg-secondary/60 ring-2 ring-primary/25"
                      : "border-border bg-background hover:bg-muted/60"
                  )}
                >
                  <span className="text-xs font-medium text-foreground">
                    Skip during narration
                  </span>
                  <span className="mt-0.5 text-[11px] text-muted-foreground">
                    Keep pages visible in the book, but jump past them during audio playback.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setContentFilterPreferences({ behavior: "hide_from_navigation" })
                  }
                  className={cn(
                    "flex flex-col rounded-xl border p-3 text-left transition-colors",
                    contentFilterPreferences.behavior === "hide_from_navigation"
                      ? "border-primary bg-secondary/60 ring-2 ring-primary/25"
                      : "border-border bg-background hover:bg-muted/60"
                  )}
                >
                  <span className="text-xs font-medium text-foreground">
                    Hide from reading navigation
                  </span>
                  <span className="mt-0.5 text-[11px] text-muted-foreground">
                    Omit from default reading flow (reversible via &ldquo;Show skipped sections&rdquo;).
                  </span>
                </button>
              </div>
            </section>

            {/* Category Toggles */}
            <section aria-label="Section categories" className="space-y-2">
              <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Section categories
              </h3>
              <div className="divide-y divide-border rounded-xl border border-border bg-background/60">
                {CONTENT_FILTER_CATEGORY_META.map((cat) => {
                  const checked = contentFilterPreferences.categories[cat.id];
                  return (
                    <label
                      key={cat.id}
                      className="flex cursor-pointer items-start justify-between gap-3 px-3.5 py-2.5 hover:bg-muted/40"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-foreground">{cat.label}</p>
                        <p className="text-[11px] text-muted-foreground">{cat.description}</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => setContentFilterCategory(cat.id, e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                      />
                    </label>
                  );
                })}
              </div>
            </section>
          </div>
        </ScrollArea>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-6 py-3 sm:justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={resetContentFilterPreferences}
            className="rounded-full"
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            Reset Defaults
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="rounded-full px-5"
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
