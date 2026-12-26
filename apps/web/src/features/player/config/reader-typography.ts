export type ReaderFontId =
  | "literata"
  | "lora"
  | "merriweather"
  | "source-serif-4"
  | "georgia"
  | "system";

export type ReaderTypographyPresetId =
  | "classic"
  | "comfort"
  | "compact"
  | "high-contrast"
  | "custom";

export type ReaderContrastLevel = "soft" | "balanced" | "high";
export type ReaderPageWarmth = "crisp" | "ivory" | "warm" | "sepia";

export interface ReaderFontOption {
  id: ReaderFontId;
  label: string;
  sample: string;
  fontFamily: string;
  headingFontFamily: string;
}

export interface ReaderTypographySettings {
  typographyPresetId: ReaderTypographyPresetId;
  fontFamily: ReaderFontId;
  bodySizePx: number;
  lineHeight: number;
  contrastLevel: ReaderContrastLevel;
  pageWarmth: ReaderPageWarmth;
}

export interface ReaderTypographyPreset {
  id: Exclude<ReaderTypographyPresetId, "custom">;
  name: string;
  description: string;
  settings: Omit<ReaderTypographySettings, "typographyPresetId">;
}

export const READER_BODY_SIZE_MIN = 16;
export const READER_BODY_SIZE_MAX = 28;
export const READER_LINE_HEIGHT_MIN = 1.45;
export const READER_LINE_HEIGHT_MAX = 2.2;

export const DEFAULT_READER_TYPOGRAPHY: ReaderTypographySettings = {
  typographyPresetId: "classic",
  fontFamily: "literata",
  bodySizePx: 20,
  lineHeight: 1.8,
  contrastLevel: "balanced",
  pageWarmth: "ivory",
};

export const READER_FONT_OPTIONS: ReaderFontOption[] = [
  {
    id: "literata",
    label: "Literata",
    sample: "Warm literary book serif",
    fontFamily: "var(--font-literata), Georgia, serif",
    headingFontFamily: "var(--font-lora), Georgia, serif",
  },
  {
    id: "lora",
    label: "Lora",
    sample: "Graceful editorial curves",
    fontFamily: "var(--font-lora), Georgia, serif",
    headingFontFamily: "var(--font-literata), Georgia, serif",
  },
  {
    id: "merriweather",
    label: "Merriweather",
    sample: "Sturdy high-legibility serif",
    fontFamily: "var(--font-merriweather), Georgia, serif",
    headingFontFamily: "var(--font-lora), Georgia, serif",
  },
  {
    id: "source-serif-4",
    label: "Source Serif 4",
    sample: "Crisp modern book type",
    fontFamily: "var(--font-source-serif-4), Georgia, serif",
    headingFontFamily: "var(--font-lora), Georgia, serif",
  },
  {
    id: "georgia",
    label: "Georgia",
    sample: "Classic screen serif",
    fontFamily: 'Georgia, "Times New Roman", serif',
    headingFontFamily: "var(--font-lora), Georgia, serif",
  },
  {
    id: "system",
    label: "System Default",
    sample: "Clean native sans-serif",
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    headingFontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
];

export const READER_TYPOGRAPHY_PRESETS: ReaderTypographyPreset[] = [
  {
    id: "classic",
    name: "Classic",
    description: "Warm ivory pages, literary serif & balanced spacing",
    settings: {
      fontFamily: "literata",
      bodySizePx: 20,
      lineHeight: 1.8,
      contrastLevel: "balanced",
      pageWarmth: "ivory",
    },
  },
  {
    id: "comfort",
    name: "Comfort",
    description: "Larger type, generous air & softer ink",
    settings: {
      fontFamily: "lora",
      bodySizePx: 22,
      lineHeight: 1.95,
      contrastLevel: "soft",
      pageWarmth: "warm",
    },
  },
  {
    id: "compact",
    name: "Compact",
    description: "Tighter spacing for more text per spread",
    settings: {
      fontFamily: "source-serif-4",
      bodySizePx: 17,
      lineHeight: 1.6,
      contrastLevel: "balanced",
      pageWarmth: "crisp",
    },
  },
  {
    id: "high-contrast",
    name: "High Contrast",
    description: "Crisp paper & deep charcoal ink",
    settings: {
      fontFamily: "merriweather",
      bodySizePx: 20,
      lineHeight: 1.8,
      contrastLevel: "high",
      pageWarmth: "crisp",
    },
  },
];

const CONTRAST_COLORS: Record<
  ReaderContrastLevel,
  { bodyColor: string; headingColor: string; mutedColor: string }
> = {
  soft: {
    bodyColor: "#4b404a",
    headingColor: "#3d2f3f",
    mutedColor: "#8f8189",
  },
  balanced: {
    bodyColor: "#393039",
    headingColor: "#302332",
    mutedColor: "#8B7D85",
  },
  high: {
    bodyColor: "#1a131a",
    headingColor: "#110a12",
    mutedColor: "#63555d",
  },
};

const PAGE_WARMTH_COLORS: Record<
  ReaderPageWarmth,
  { pageColor: string; edgeColor: string; borderColor: string }
> = {
  crisp: {
    pageColor: "#FCF9F4",
    edgeColor: "#EAE2D7",
    borderColor: "#DDD2C6",
  },
  ivory: {
    pageColor: "#F8F0E5",
    edgeColor: "#E6D6C8",
    borderColor: "#DFD0C2",
  },
  warm: {
    pageColor: "#F4E8D6",
    edgeColor: "#E0CEB7",
    borderColor: "#D6C2AA",
  },
  sepia: {
    pageColor: "#EDE0CA",
    edgeColor: "#D7C4A8",
    borderColor: "#CCB698",
  },
};

export function clampBodySize(size: number): number {
  if (!Number.isFinite(size)) return DEFAULT_READER_TYPOGRAPHY.bodySizePx;
  return Math.min(READER_BODY_SIZE_MAX, Math.max(READER_BODY_SIZE_MIN, Math.round(size)));
}

export function clampLineHeight(lh: number): number {
  if (!Number.isFinite(lh)) return DEFAULT_READER_TYPOGRAPHY.lineHeight;
  return Math.min(
    READER_LINE_HEIGHT_MAX,
    Math.max(READER_LINE_HEIGHT_MIN, Math.round(lh * 100) / 100)
  );
}

export interface ResolvedReaderTypography {
  fontOption: ReaderFontOption;
  bodySizePx: number;
  headingSizePx: number;
  titleSizePx: number;
  lineHeight: number;
  contrastLevel: ReaderContrastLevel;
  pageWarmth: ReaderPageWarmth;
  bodyColor: string;
  headingColor: string;
  mutedColor: string;
  pageColor: string;
  edgeColor: string;
  borderColor: string;
  cssVariables: Record<string, string>;
}

export function resolveReaderTypography(
  settings?: Partial<ReaderTypographySettings> | null
): ResolvedReaderTypography {
  const fontOption =
    READER_FONT_OPTIONS.find((f) => f.id === settings?.fontFamily) ??
    READER_FONT_OPTIONS[0];
  const bodySizePx = clampBodySize(
    settings?.bodySizePx ?? DEFAULT_READER_TYPOGRAPHY.bodySizePx
  );
  const lineHeight = clampLineHeight(
    settings?.lineHeight ?? DEFAULT_READER_TYPOGRAPHY.lineHeight
  );
  const contrastLevel: ReaderContrastLevel =
    settings?.contrastLevel && settings.contrastLevel in CONTRAST_COLORS
      ? settings.contrastLevel
      : DEFAULT_READER_TYPOGRAPHY.contrastLevel;
  const pageWarmth: ReaderPageWarmth =
    settings?.pageWarmth && settings.pageWarmth in PAGE_WARMTH_COLORS
      ? settings.pageWarmth
      : DEFAULT_READER_TYPOGRAPHY.pageWarmth;

  const headingSizePx = Math.round(bodySizePx * 1.25);
  const titleSizePx = Math.min(44, Math.max(30, Math.round(bodySizePx * 1.9)));
  const contrast = CONTRAST_COLORS[contrastLevel];
  const warmth = PAGE_WARMTH_COLORS[pageWarmth];

  return {
    fontOption,
    bodySizePx,
    headingSizePx,
    titleSizePx,
    lineHeight,
    contrastLevel,
    pageWarmth,
    bodyColor: contrast.bodyColor,
    headingColor: contrast.headingColor,
    mutedColor: contrast.mutedColor,
    pageColor: warmth.pageColor,
    edgeColor: warmth.edgeColor,
    borderColor: warmth.borderColor,
    cssVariables: {
      "--reader-font-family": fontOption.fontFamily,
      "--reader-heading-font": fontOption.headingFontFamily,
      "--reader-ui-font": "var(--font-inter), system-ui, sans-serif",
      "--reader-body-size": `${bodySizePx}px`,
      "--reader-heading-size": `${headingSizePx}px`,
      "--reader-title-size": `${titleSizePx}px`,
      "--reader-body-line-height": `${lineHeight}`,
      "--reader-body-color": contrast.bodyColor,
      "--reader-heading-color": contrast.headingColor,
      "--reader-muted-color": contrast.mutedColor,
      "--reader-page-color": warmth.pageColor,
      "--reader-edge-color": warmth.edgeColor,
      "--reader-page-border": warmth.borderColor,
    },
  };
}
