import {
  DEFAULT_READER_TYPOGRAPHY,
  type ReaderTypographySettings,
  resolveReaderTypography,
} from "./reader-typography";

export interface ReaderBackgroundPalette {
  id: string;
  name: string;
  genre: string;
  primaryHex: string;
  secondaryHex: string;
  cssBackground: string;
}

export interface ReaderHighlightPalette {
  id: string;
  name: string;
  hex: string;
}

export interface ReaderAppearanceSettings extends ReaderTypographySettings {
  backgroundMode: "preset" | "custom";
  backgroundPresetId: string;
  customBackgroundHex: string;
  highlightMode: "preset" | "custom";
  highlightPresetId: string;
  customHighlightHex: string;
}

export const DEFAULT_READER_APPEARANCE: ReaderAppearanceSettings = {
  backgroundMode: "preset",
  backgroundPresetId: "literary-fiction",
  customBackgroundHex: "#271d2f",
  highlightMode: "preset",
  highlightPresetId: "lavender",
  customHighlightHex: "#cbb7d4",
  ...DEFAULT_READER_TYPOGRAPHY,
};

export function normalizeHexColor(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const prefixed = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-fA-F]{6}$/.test(prefixed)) {
    return prefixed.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(prefixed)) {
    const r = prefixed[1];
    const g = prefixed[2];
    const b = prefixed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const normalized = normalizeHexColor(hex) ?? "#271d2f";
  return {
    r: Number.parseInt(normalized.slice(1, 3), 16),
    g: Number.parseInt(normalized.slice(3, 5), 16),
    b: Number.parseInt(normalized.slice(5, 7), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const toHex = (n: number) => clamp(n).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === rn) {
      h = 60 * (((gn - bn) / delta) % 6);
    } else if (max === gn) {
      h = 60 * ((bn - rn) / delta + 2);
    } else {
      h = 60 * ((rn - gn) / delta + 4);
    }
  }
  if (h < 0) h += 360;

  const s = max === 0 ? 0 : (delta / max) * 100;
  const v = max * 100;

  return {
    h: Math.round(h) % 360,
    s: Math.round(s),
    v: Math.round(v),
  };
}

export function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const val = Math.max(0, Math.min(100, v)) / 100;

  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;

  let rp = 0;
  let gp = 0;
  let bp = 0;

  if (hue < 60) {
    rp = c;
    gp = x;
  } else if (hue < 120) {
    rp = x;
    gp = c;
  } else if (hue < 180) {
    gp = c;
    bp = x;
  } else if (hue < 240) {
    gp = x;
    bp = c;
  } else if (hue < 300) {
    rp = x;
    bp = c;
  } else {
    rp = c;
    bp = x;
  }

  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

export function hsvToHex(h: number, s: number, v: number): string {
  const { r, g, b } = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

export function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHsv(r, g, b);
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (channel: number) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function buildAtmosphericGradient(primaryHex: string, secondaryHex: string): string {
  return `radial-gradient(ellipse at 50% 10%, ${hexToRgba(secondaryHex, 0.55)} 0%, ${primaryHex} 78%)`;
}

/**
 * Computes highlight tokens against Reamora's ivory book page (#f7efe6) so text
 * remains legible and highlights remain visually distinguishable.
 */
export function getReadableHighlightTokens(hex: string): {
  backgroundRgba: string;
  selectionRgba: string;
  textColor: string;
  isTooCloseToPage: boolean;
} {
  const normalized = normalizeHexColor(hex) ?? DEFAULT_READER_APPEARANCE.customHighlightHex;
  const lum = getRelativeLuminance(normalized);
  const pageLum = getRelativeLuminance("#f7efe6");
  const isTooCloseToPage = Math.abs(lum - pageLum) < 0.04;

  // Use dark ink on light/medium highlights; ivory ink on dark custom highlights
  const textColor = lum < 0.26 ? "#f7efe6" : "#211620";
  const alpha = lum < 0.26 ? 0.88 : 0.68;

  return {
    backgroundRgba: hexToRgba(normalized, alpha),
    selectionRgba: hexToRgba(normalized, Math.min(0.82, alpha)),
    textColor,
    isTooCloseToPage,
  };
}

export const READER_BACKGROUNDS: ReaderBackgroundPalette[] = [
  {
    id: "noir-detective",
    name: "Noir / Detective",
    genre: "Charcoal & Steel",
    primaryHex: "#121417",
    secondaryHex: "#3c4d63",
    cssBackground: buildAtmosphericGradient("#121417", "#3c4d63"),
  },
  {
    id: "crime-mystery",
    name: "Crime / Mystery",
    genre: "Slate & Amber",
    primaryHex: "#20262e",
    secondaryHex: "#a37029",
    cssBackground: buildAtmosphericGradient("#20262e", "#a37029"),
  },
  {
    id: "horror",
    name: "Horror",
    genre: "Black & Crimson",
    primaryHex: "#0b0809",
    secondaryHex: "#80141e",
    cssBackground: buildAtmosphericGradient("#0b0809", "#80141e"),
  },
  {
    id: "psychological-thriller",
    name: "Psychological Thriller",
    genre: "Deep Teal & Ink",
    primaryHex: "#0b1a1f",
    secondaryHex: "#1f5b66",
    cssBackground: buildAtmosphericGradient("#0b1a1f", "#1f5b66"),
  },
  {
    id: "dark-fantasy",
    name: "Dark Fantasy",
    genre: "Deep Wine & Moss",
    primaryHex: "#260b14",
    secondaryHex: "#2e4d34",
    cssBackground: buildAtmosphericGradient("#260b14", "#2e4d34"),
  },
  {
    id: "high-fantasy",
    name: "High Fantasy",
    genre: "Emerald & Gold",
    primaryHex: "#0d2b1d",
    secondaryHex: "#b38728",
    cssBackground: buildAtmosphericGradient("#0d2b1d", "#b38728"),
  },
  {
    id: "romance",
    name: "Romance",
    genre: "Blush & Dusty Rose",
    primaryHex: "#572235",
    secondaryHex: "#cc788c",
    cssBackground: buildAtmosphericGradient("#572235", "#cc788c"),
  },
  {
    id: "historical-romance",
    name: "Historical Romance",
    genre: "Cream & Terracotta",
    primaryHex: "#6e473b",
    secondaryHex: "#d4a694",
    cssBackground: buildAtmosphericGradient("#6e473b", "#d4a694"),
  },
  {
    id: "science-fiction",
    name: "Science Fiction",
    genre: "Navy & Electric Cyan",
    primaryHex: "#071830",
    secondaryHex: "#0ea5c6",
    cssBackground: buildAtmosphericGradient("#071830", "#0ea5c6"),
  },
  {
    id: "cyberpunk",
    name: "Cyberpunk",
    genre: "Neon Magenta & Blue",
    primaryHex: "#090814",
    secondaryHex: "#d91b86",
    cssBackground:
      "radial-gradient(ellipse at 20% 15%, rgba(217, 27, 134, 0.45) 0%, rgba(0, 153, 255, 0.25) 45%, #090814 100%)",
  },
  {
    id: "dystopian",
    name: "Dystopian",
    genre: "Ash & Rust",
    primaryHex: "#1c1f1d",
    secondaryHex: "#73422a",
    cssBackground: buildAtmosphericGradient("#1c1f1d", "#73422a"),
  },
  {
    id: "adventure",
    name: "Adventure",
    genre: "Ocean & Sandstone",
    primaryHex: "#0d3847",
    secondaryHex: "#c49454",
    cssBackground: buildAtmosphericGradient("#0d3847", "#c49454"),
  },
  {
    id: "mythology",
    name: "Mythology",
    genre: "Aegean & Bronze",
    primaryHex: "#162d47",
    secondaryHex: "#b8843b",
    cssBackground: buildAtmosphericGradient("#162d47", "#b8843b"),
  },
  {
    id: "cozy-slice-of-life",
    name: "Cozy / Slice of Life",
    genre: "Warm Cream & Sage",
    primaryHex: "#dfd3be",
    secondaryHex: "#87a382",
    cssBackground: buildAtmosphericGradient("#dfd3be", "#87a382"),
  },
  {
    id: "poetry",
    name: "Poetry",
    genre: "Misty Sage & Linen",
    primaryHex: "#cfd9cf",
    secondaryHex: "#799489",
    cssBackground: buildAtmosphericGradient("#cfd9cf", "#799489"),
  },
  {
    id: "literary-fiction",
    name: "Literary Fiction",
    genre: "Reamora Plum",
    primaryHex: "#271d2f",
    secondaryHex: "#7e628a",
    cssBackground:
      "radial-gradient(ellipse at 50% 0%, rgba(126, 98, 138, 0.36) 0%, rgba(69, 51, 80, 0.65) 45%, #271d2f 100%)",
  },
  {
    id: "historical-fiction",
    name: "Historical Fiction",
    genre: "Sepia & Antique Brown",
    primaryHex: "#362517",
    secondaryHex: "#8f653f",
    cssBackground: buildAtmosphericGradient("#362517", "#8f653f"),
  },
  {
    id: "nature-travel",
    name: "Nature / Travel",
    genre: "Moss & Earthy Olive",
    primaryHex: "#19301e",
    secondaryHex: "#5d7a3e",
    cssBackground: buildAtmosphericGradient("#19301e", "#5d7a3e"),
  },
  {
    id: "comedy",
    name: "Comedy",
    genre: "Marigold & Coral",
    primaryHex: "#a85c25",
    secondaryHex: "#e6b44c",
    cssBackground: buildAtmosphericGradient("#a85c25", "#e6b44c"),
  },
  {
    id: "non-fiction-academic",
    name: "Non-fiction / Academic",
    genre: "Oxford Navy & Brass",
    primaryHex: "#102036",
    secondaryHex: "#4d6b8f",
    cssBackground: buildAtmosphericGradient("#102036", "#4d6b8f"),
  },
];

export const READER_HIGHLIGHTS: ReaderHighlightPalette[] = [
  { id: "lavender", name: "Lavender", hex: "#cbb7d4" },
  { id: "warm-gold", name: "Warm Gold", hex: "#e8ca7a" },
  { id: "rose", name: "Rose", hex: "#e49ab0" },
  { id: "emerald", name: "Emerald", hex: "#7fd4a3" },
  { id: "cyan", name: "Cyan", hex: "#7ad7e8" },
  { id: "amber", name: "Amber", hex: "#e8a85a" },
  { id: "crimson", name: "Crimson", hex: "#df7983" },
  { id: "ice-blue", name: "Ice Blue", hex: "#9cc7f0" },
  { id: "sage", name: "Sage", hex: "#a8c79d" },
  { id: "neutral-grey", name: "Neutral Grey", hex: "#c7c3be" },
];

export function resolveReaderAppearance(settings?: Partial<ReaderAppearanceSettings> | null): {
  backgroundStyle: string;
  backgroundHex: string;
  backgroundLabel: string;
  isLightBackground: boolean;
  highlightHex: string;
  highlightLabel: string;
  highlightTokens: ReturnType<typeof getReadableHighlightTokens>;
  typography: ReturnType<typeof resolveReaderTypography>;
} {
  const merged: ReaderAppearanceSettings = {
    ...DEFAULT_READER_APPEARANCE,
    ...(settings ?? {}),
  };

  let backgroundStyle: string;
  let backgroundHex: string;
  let backgroundLabel: string;

  if (merged.backgroundMode === "custom") {
    const validHex = normalizeHexColor(merged.customBackgroundHex) ?? "#271d2f";
    backgroundHex = validHex;
    backgroundLabel = `Custom (${validHex.toUpperCase()})`;
    backgroundStyle = buildAtmosphericGradient(validHex, validHex);
  } else {
    const preset =
      READER_BACKGROUNDS.find((p) => p.id === merged.backgroundPresetId) ??
      READER_BACKGROUNDS.find((p) => p.id === DEFAULT_READER_APPEARANCE.backgroundPresetId)!;
    backgroundStyle = preset.cssBackground;
    backgroundHex = preset.primaryHex;
    backgroundLabel = preset.name;
  }

  let highlightHex: string;
  let highlightLabel: string;

  if (merged.highlightMode === "custom") {
    const validHex = normalizeHexColor(merged.customHighlightHex) ?? "#cbb7d4";
    highlightHex = validHex;
    highlightLabel = `Custom (${validHex.toUpperCase()})`;
  } else {
    const preset =
      READER_HIGHLIGHTS.find((p) => p.id === merged.highlightPresetId) ??
      READER_HIGHLIGHTS[0];
    highlightHex = preset.hex;
    highlightLabel = preset.name;
  }

  return {
    backgroundStyle,
    backgroundHex,
    backgroundLabel,
    isLightBackground: getRelativeLuminance(backgroundHex) > 0.45,
    highlightHex,
    highlightLabel,
    highlightTokens: getReadableHighlightTokens(highlightHex),
    typography: resolveReaderTypography(merged),
  };
}
