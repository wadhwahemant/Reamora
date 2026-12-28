"use client";

import Link from "next/link";
import { Check, MessageSquareHeart, Palette, RotateCcw, Settings2, Type } from "lucide-react";
import { services } from "@/services";
import type { NarratorChattiness } from "@/types";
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
import { Slider } from "@/components/ui/slider";
import { ROUTES } from "@/constants";
import { cn } from "@/lib/utils";
import { useAuthStore, useSettingsStore } from "@/stores";
import {
  DEFAULT_READER_APPEARANCE,
  READER_BACKGROUNDS,
  READER_HIGHLIGHTS,
  resolveReaderAppearance,
} from "../config/reader-appearance";
import {
  clampBodySize,
  clampLineHeight,
  DEFAULT_READER_TYPOGRAPHY,
  READER_BODY_SIZE_MAX,
  READER_BODY_SIZE_MIN,
  READER_FONT_OPTIONS,
  READER_LINE_HEIGHT_MAX,
  READER_LINE_HEIGHT_MIN,
  READER_TYPOGRAPHY_PRESETS,
  type ReaderContrastLevel,
  type ReaderPageWarmth,
} from "../config/reader-typography";
import { ColorWheelPicker } from "./ColorWheelPicker";

interface AppearanceStudioDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AppearanceStudioDialog({
  open,
  onOpenChange,
}: AppearanceStudioDialogProps) {
  const userId = useAuthStore((s) => s.user?.id);
  const {
    readerAppearance,
    setReaderAppearance,
    resetReaderAppearance,
    narratorChattiness,
    setNarratorChattiness,
  } = useSettingsStore();

  const resolved = resolveReaderAppearance(readerAppearance);

  const handleResetBackground = () => {
    setReaderAppearance(
      {
        backgroundMode: DEFAULT_READER_APPEARANCE.backgroundMode,
        backgroundPresetId: DEFAULT_READER_APPEARANCE.backgroundPresetId,
        customBackgroundHex: DEFAULT_READER_APPEARANCE.customBackgroundHex,
      },
      userId
    );
  };

  const handleResetHighlight = () => {
    setReaderAppearance(
      {
        highlightMode: DEFAULT_READER_APPEARANCE.highlightMode,
        highlightPresetId: DEFAULT_READER_APPEARANCE.highlightPresetId,
        customHighlightHex: DEFAULT_READER_APPEARANCE.customHighlightHex,
      },
      userId
    );
  };

  const handleResetTypography = () => {
    setReaderAppearance(DEFAULT_READER_TYPOGRAPHY, userId);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-hidden border-border bg-card p-0 sm:max-w-[700px]">
        <div className="border-b border-border px-6 py-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-serif text-2xl font-medium text-foreground">
              <Palette className="h-5 w-5 text-primary" />
              <span>Reader &amp; Narrator Settings</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Adjust Living Narrator chattiness, reading atmosphere, typography, and highlight colors.
              Ivory book pages stay crisp and unchanged.
            </DialogDescription>
          </DialogHeader>
        </div>

        <ScrollArea className="max-h-[calc(90vh-140px)] px-6 py-4">
          <div className="space-y-6">
            {/* Section A: AI Chattiness (Living Narrator) — placed first so it's immediately visible */}
            <section
              aria-label="AI Chattiness"
              className="space-y-3 rounded-xl border border-border/80 bg-secondary/20 p-4"
            >
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                  <MessageSquareHeart className="h-3.5 w-3.5 text-primary" />
                  <span>AI Chattiness</span>
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Choose how often your narrator shares thoughts and reactions while you read.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(
                  [
                    {
                      value: "NONE",
                      label: "None",
                      desc: "No interruptions. Your narrator only speaks when you ask.",
                    },
                    {
                      value: "MEDIUM",
                      label: "Medium",
                      desc: "Occasional reactions to interesting moments in the story.",
                    },
                    {
                      value: "MORE",
                      label: "More",
                      desc: "An expressive companion that reacts more frequently.",
                    },
                  ] as const
                ).map((option) => {
                  const selected = narratorChattiness === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        const nextLevel: NarratorChattiness = option.value;
                        setNarratorChattiness(nextLevel);
                        void services.settings
                          .updatePreferences({ narratorChattiness: nextLevel })
                          .catch(() => undefined);
                      }}
                      className={cn(
                        "flex flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors",
                        selected
                          ? "border-primary bg-secondary/65 shadow-sm"
                          : "border-border bg-background/75 hover:bg-muted/70"
                      )}
                    >
                      <span className="flex w-full items-center justify-between text-xs font-medium text-foreground">
                        <span>{option.label}</span>
                        {selected && <Check className="h-3.5 w-3.5 text-primary" />}
                      </span>
                      <span className="text-[10.5px] leading-snug text-muted-foreground">
                        {option.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Live Two-Page Book Preview */}
            <section aria-label="Live reader preview" className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">Live Preview</span>
                <span className="text-muted-foreground">
                  {resolved.backgroundLabel} · {resolved.highlightLabel}
                </span>
              </div>

              <div
                data-testid="appearance-live-preview"
                className="flex items-center justify-center rounded-xl border border-border p-4 transition-all duration-300"
                style={{ background: resolved.backgroundStyle }}
              >
                <div
                  className="grid w-full max-w-[460px] grid-cols-2 overflow-hidden rounded-lg border shadow-lg transition-colors duration-200"
                  style={{
                    backgroundColor: resolved.typography.pageColor,
                    borderColor: resolved.typography.borderColor,
                    color: resolved.typography.bodyColor,
                  }}
                >
                  <div
                    className="border-r p-3.5"
                    style={{ borderColor: resolved.typography.borderColor }}
                  >
                    <p
                      className="mb-1 text-[9px] uppercase tracking-[0.18em]"
                      style={{ color: resolved.typography.mutedColor }}
                    >
                      Chapter I
                    </p>
                    <p
                      className="mb-1.5 font-medium"
                      style={{
                        fontFamily: resolved.typography.fontOption.headingFontFamily,
                        color: resolved.typography.headingColor,
                        fontSize: `${Math.round(resolved.typography.headingSizePx * 0.56)}px`,
                      }}
                    >
                      The Visitor
                    </p>
                    <p
                      style={{
                        fontFamily: resolved.typography.fontOption.fontFamily,
                        fontSize: `${Math.round(resolved.typography.bodySizePx * 0.6)}px`,
                        lineHeight: resolved.typography.lineHeight,
                      }}
                    >
                      The evening wind drifted across the harbor as{" "}
                      <span
                        data-testid="preview-highlighted-text"
                        className="rounded px-1 py-0.5 transition-colors duration-200"
                        style={{
                          backgroundColor: resolved.highlightTokens.backgroundRgba,
                          color: resolved.highlightTokens.textColor,
                        }}
                      >
                        the lantern caught the first silver star
                      </span>{" "}
                      above the cliffs.
                    </p>
                  </div>
                  <div className="p-3.5">
                    <p
                      className="mb-1 text-[9px] uppercase tracking-[0.18em]"
                      style={{ color: resolved.typography.mutedColor }}
                    >
                      Dialogue &amp; Notes
                    </p>
                    <p
                      style={{
                        fontFamily: resolved.typography.fontOption.fontFamily,
                        fontSize: `${Math.round(resolved.typography.bodySizePx * 0.6)}px`,
                        lineHeight: resolved.typography.lineHeight,
                      }}
                    >
                      “I am not hurt,” they replied. She opened the brass logbook, tracing{" "}
                      <span
                        className="rounded px-1 py-0.5"
                        style={{
                          backgroundColor: resolved.highlightTokens.selectionRgba,
                          color: resolved.highlightTokens.textColor,
                        }}
                      >
                        selected notes
                      </span>{" "}
                      left in the margin.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 0: Typography & Reading Comfort */}
            <section aria-label="Typography & Reading Comfort" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                    <Type className="h-4 w-4 text-primary" />
                    <span>Typography &amp; Reading Comfort</span>
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {resolved.typography.fontOption.label} · {resolved.typography.bodySizePx}px ·{" "}
                    {resolved.typography.lineHeight}× line spacing
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResetTypography}
                  className="h-7 rounded-full px-2.5 text-xs"
                >
                  <RotateCcw className="mr-1 h-3 w-3" />
                  Reset Typography
                </Button>
              </div>

              {/* Appearance Presets */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {READER_TYPOGRAPHY_PRESETS.map((preset) => {
                  const selected = readerAppearance.typographyPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        setReaderAppearance(
                          {
                            typographyPresetId: preset.id,
                            ...preset.settings,
                          },
                          userId
                        )
                      }
                      className={cn(
                        "flex flex-col rounded-xl border p-2.5 text-left transition-all",
                        selected
                          ? "border-primary bg-secondary/60 ring-2 ring-primary/25"
                          : "border-border bg-background hover:bg-muted/60"
                      )}
                    >
                      <span className="text-xs font-medium text-foreground">{preset.name}</span>
                      <span className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-muted-foreground">
                        {preset.description}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Font Family Selector */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {READER_FONT_OPTIONS.map((font) => {
                  const selected = resolved.typography.fontOption.id === font.id;
                  return (
                    <button
                      key={font.id}
                      type="button"
                      onClick={() =>
                        setReaderAppearance(
                          { typographyPresetId: "custom", fontFamily: font.id },
                          userId
                        )
                      }
                      className={cn(
                        "flex flex-col rounded-lg border px-3 py-2 text-left transition-colors",
                        selected
                          ? "border-primary bg-secondary/60 ring-2 ring-primary/25"
                          : "border-border bg-background hover:bg-muted/60"
                      )}
                    >
                      <span
                        className="text-sm font-medium text-foreground"
                        style={{ fontFamily: font.fontFamily }}
                      >
                        {font.label}
                      </span>
                      <span
                        className="truncate text-[10.5px] text-muted-foreground"
                        style={{ fontFamily: font.fontFamily }}
                      >
                        {font.sample}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Text Size & Line Spacing */}
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-background/60 p-3.5 sm:grid-cols-2">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">Body Text Size</span>
                    <span className="font-mono text-muted-foreground">
                      {resolved.typography.bodySizePx}px
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label="Decrease font size"
                      disabled={resolved.typography.bodySizePx <= READER_BODY_SIZE_MIN}
                      onClick={() =>
                        setReaderAppearance(
                          {
                            typographyPresetId: "custom",
                            bodySizePx: clampBodySize(resolved.typography.bodySizePx - 1),
                          },
                          userId
                        )
                      }
                      className="h-8 flex-1 rounded-full text-xs font-medium"
                    >
                      A−
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label="Increase font size"
                      disabled={resolved.typography.bodySizePx >= READER_BODY_SIZE_MAX}
                      onClick={() =>
                        setReaderAppearance(
                          {
                            typographyPresetId: "custom",
                            bodySizePx: clampBodySize(resolved.typography.bodySizePx + 1),
                          },
                          userId
                        )
                      }
                      className="h-8 flex-1 rounded-full text-sm font-medium"
                    >
                      A+
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">Line Spacing</span>
                    <span className="font-mono text-muted-foreground">
                      {resolved.typography.lineHeight}×
                    </span>
                  </div>
                  <Slider
                    aria-label="Line spacing"
                    value={[resolved.typography.lineHeight]}
                    min={READER_LINE_HEIGHT_MIN}
                    max={READER_LINE_HEIGHT_MAX}
                    step={0.05}
                    onValueChange={(val) => {
                      const next = Array.isArray(val) ? val[0] : val;
                      if (typeof next === "number" && Number.isFinite(next)) {
                        setReaderAppearance(
                          {
                            typographyPresetId: "custom",
                            lineHeight: clampLineHeight(next),
                          },
                          userId
                        );
                      }
                    }}
                    className="pt-2"
                  />
                </div>
              </div>

              {/* Contrast & Page Warmth */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-foreground">Text Contrast</span>
                  <div className="flex flex-wrap gap-1.5">
                    {(["soft", "balanced", "high"] as ReaderContrastLevel[]).map((level) => {
                      const selected = resolved.typography.contrastLevel === level;
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={() =>
                            setReaderAppearance(
                              { typographyPresetId: "custom", contrastLevel: level },
                              userId
                            )
                          }
                          className={cn(
                            "rounded-full border px-3 py-1 text-xs capitalize transition-colors",
                            selected
                              ? "border-primary bg-secondary/60 font-medium text-foreground"
                              : "border-border bg-background text-foreground hover:bg-muted"
                          )}
                        >
                          {level}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-foreground">Page Warmth</span>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: "crisp", label: "Crisp", hex: "#FCF9F4" },
                        { id: "ivory", label: "Ivory", hex: "#F8F0E5" },
                        { id: "warm", label: "Warm", hex: "#F4E8D6" },
                        { id: "sepia", label: "Sepia", hex: "#EDE0CA" },
                      ] as Array<{ id: ReaderPageWarmth; label: string; hex: string }>
                    ).map((warmth) => {
                      const selected = resolved.typography.pageWarmth === warmth.id;
                      return (
                        <button
                          key={warmth.id}
                          type="button"
                          onClick={() =>
                            setReaderAppearance(
                              { typographyPresetId: "custom", pageWarmth: warmth.id },
                              userId
                            )
                          }
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
                            selected
                              ? "border-primary bg-secondary/60 font-medium text-foreground"
                              : "border-border bg-background text-foreground hover:bg-muted"
                          )}
                        >
                          <span
                            className="h-3 w-3 rounded-full border border-black/15"
                            style={{ backgroundColor: warmth.hex }}
                            aria-hidden="true"
                          />
                          <span>{warmth.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* Section A: Background Color */}
            <section aria-label="Reader background" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-medium text-foreground">Background Color</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Genre-inspired atmospheres or any custom color from the spectrum wheel
                  </p>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResetBackground}
                  className="h-7 rounded-full px-2.5 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="mr-1 h-3 w-3" />
                  Reset Background
                </Button>
              </div>

              <div className="grid max-h-[190px] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
                {READER_BACKGROUNDS.map((palette) => {
                  const selected =
                    readerAppearance.backgroundMode === "preset" &&
                    readerAppearance.backgroundPresetId === palette.id;
                  const handleResetTypography = () => {
    setReaderAppearance(DEFAULT_READER_TYPOGRAPHY, userId);
  };

  return (
                    <button
                      key={palette.id}
                      type="button"
                      onClick={() =>
                        setReaderAppearance(
                          { backgroundMode: "preset", backgroundPresetId: palette.id },
                          userId
                        )
                      }
                      aria-pressed={selected}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors",
                        selected
                          ? "border-primary bg-secondary/50"
                          : "border-border bg-background/70 hover:bg-muted/70"
                      )}
                    >
                      <span
                        className="h-6 w-6 shrink-0 rounded-md border border-black/15"
                        style={{ background: palette.cssBackground }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11.5px] font-medium text-foreground">
                          {palette.name}
                        </span>
                        <span className="block truncate text-[10px] text-muted-foreground">
                          {palette.genre}
                        </span>
                      </span>
                      {selected && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                    </button>
                  );
                })}
              </div>

              <ColorWheelPicker
                label="Background"
                value={resolved.backgroundHex}
                onChange={(hex) =>
                  setReaderAppearance(
                    { backgroundMode: "custom", customBackgroundHex: hex },
                    userId
                  )
                }
              />
            </section>

            {/* Section B: Highlight Color */}
            <section aria-label="Reader highlight" className="space-y-3 border-t border-border pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-medium text-foreground">Highlight Color</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Independent text selection &amp; narration highlight color
                  </p>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResetHighlight}
                  className="h-7 rounded-full px-2.5 text-[11px] text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="mr-1 h-3 w-3" />
                  Reset Highlight
                </Button>
              </div>

              <div className="flex flex-wrap gap-2">
                {READER_HIGHLIGHTS.map((hl) => {
                  const selected =
                    readerAppearance.highlightMode === "preset" &&
                    readerAppearance.highlightPresetId === hl.id;
                  const handleResetTypography = () => {
    setReaderAppearance(DEFAULT_READER_TYPOGRAPHY, userId);
  };

  return (
                    <button
                      key={hl.id}
                      type="button"
                      onClick={() =>
                        setReaderAppearance(
                          { highlightMode: "preset", highlightPresetId: hl.id },
                          userId
                        )
                      }
                      aria-pressed={selected}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
                        selected
                          ? "border-primary bg-secondary/60 font-medium text-foreground"
                          : "border-border bg-background text-foreground hover:bg-muted"
                      )}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-black/15"
                        style={{ backgroundColor: hl.hex }}
                        aria-hidden="true"
                      />
                      <span>{hl.name}</span>
                    </button>
                  );
                })}
              </div>

              {resolved.highlightTokens.isTooCloseToPage && (
                <p role="status" className="text-[11px] text-amber-600 dark:text-amber-400">
                  This color is very close to the ivory page and may be hard to distinguish.
                </p>
              )}

              <ColorWheelPicker
                label="Highlight"
                value={resolved.highlightHex}
                onChange={(hex) =>
                  setReaderAppearance(
                    { highlightMode: "custom", customHighlightHex: hex },
                    userId
                  )
                }
              />
            </section>
          </div>
        </ScrollArea>

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-6 py-3 sm:justify-between">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => resetReaderAppearance(userId)}
              className="rounded-full"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Reset to Default
            </Button>
            <Link
              href={ROUTES.SETTINGS}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>All Settings</span>
            </Link>
          </div>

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
