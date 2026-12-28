import type { NarratorProfile } from "@/features/narrators";
import type { BookNarrationSegment } from "@/lib/book-parser";
import {
  type ReversibleSettingType,
  SETTING_TYPE_LABELS,
  type SettingUndoTarget,
  useSettingHistoryStore,
} from "@/stores/setting-history.store";
import {
  DEFAULT_NARRATION_SPEED,
  DEFAULT_NARRATOR_ID,
  DEFAULT_VOLUME,
  useSettingsStore,
} from "@/stores/settings.store";
import type { ReaderAppearanceSettings } from "../config/reader-appearance";
import {
  DEFAULT_READER_APPEARANCE,
  READER_BACKGROUNDS,
  READER_HIGHLIGHTS,
} from "../config/reader-appearance";
import { READER_FONT_OPTIONS, type ReaderPageWarmth } from "../config/reader-typography";

export interface PlayerActionContext {
  segments: BookNarrationSegment[];
  currentSegmentIndex: number;
  currentPage: number;
  totalPages: number;
  isPlaying: boolean;
  volume: number;
  playbackSpeed: number;
  narratorId: string;
  narrators: NarratorProfile[];
  readerAppearance: ReaderAppearanceSettings;
  // Existing player callbacks
  togglePlay: () => Promise<void>;
  pauseAtCurrentPosition: () => void;
  resumeFromSnapshot: () => Promise<void>;
  goToSegment: (index: number, autoPlay?: boolean, ratio?: number, sentenceIndex?: number) => void;
  goToReaderPage: (
    pageNumber: number,
    options?: { lineNumber?: number; autoPlay?: boolean }
  ) => Promise<{ ok: boolean; pageNumber: number; totalPages: number; error?: string }>;
  nextSegment: () => void;
  previousSegment: () => void;
  setVolume: (vol: number) => void;
  setPlaybackSpeed: (speed: number) => void;
  changeNarrator: (narratorId: string) => void;
  updateReaderAppearance: (patch: Partial<ReaderAppearanceSettings>) => void;
  openAppearanceStudio: () => void;
  openStoryCompanionWithQuestion: (question: string) => void;
  enterFullscreen: () => Promise<{ ok: boolean; error?: string }>;
  exitFullscreen: () => Promise<{ ok: boolean; error?: string }>;
  goToDashboard: () => void;
}

export interface ExecutedActionResult {
  status: "EXECUTED" | "COMPANION" | "CLARIFICATION" | "ERROR";
  feedback: string;
  keepPaused?: boolean;
  undoEntryId?: string;
  settingType?: ReversibleSettingType;
}

type BackgroundValue = Pick<
  ReaderAppearanceSettings,
  "backgroundMode" | "backgroundPresetId" | "customBackgroundHex"
>;
type HighlightValue = Pick<
  ReaderAppearanceSettings,
  "highlightMode" | "highlightPresetId" | "customHighlightHex"
>;

const VALID_SETTING_TARGETS = new Set<string>([
  "latest",
  "all",
  "background",
  "highlight",
  "fontFamily",
  "fontSize",
  "lineHeight",
  "pageWarmth",
  "narrator",
  "playbackSpeed",
  "volume",
]);

function normalizeSettingTarget(raw: unknown): SettingUndoTarget | "all" {
  if (typeof raw !== "string") return "latest";
  const trimmed = raw.trim();
  if (VALID_SETTING_TARGETS.has(trimmed)) {
    return trimmed as SettingUndoTarget | "all";
  }
  const lower = trimmed.toLowerCase();
  if (lower.includes("background") || lower.includes("theme") || lower.includes("color") || lower.includes("colour")) {
    return lower.includes("highlight") ? "highlight" : "background";
  }
  if (lower.includes("highlight")) return "highlight";
  if (lower.includes("size")) return "fontSize";
  if (lower.includes("font")) return "fontFamily";
  if (lower.includes("line") || lower.includes("spacing")) return "lineHeight";
  if (lower.includes("warm") || lower.includes("tone")) return "pageWarmth";
  if (lower.includes("narrator") || lower.includes("voice")) return "narrator";
  if (lower.includes("speed") || lower.includes("pace")) return "playbackSpeed";
  if (lower.includes("volume") || lower.includes("sound")) return "volume";
  if (lower === "all" || lower === "everything") return "all";
  return "latest";
}

function getCurrentSettingValue(
  ctx: PlayerActionContext,
  settingType: ReversibleSettingType
): unknown {
  switch (settingType) {
    case "background":
      return {
        backgroundMode: ctx.readerAppearance.backgroundMode,
        backgroundPresetId: ctx.readerAppearance.backgroundPresetId,
        customBackgroundHex: ctx.readerAppearance.customBackgroundHex,
      } satisfies BackgroundValue;
    case "highlight":
      return {
        highlightMode: ctx.readerAppearance.highlightMode,
        highlightPresetId: ctx.readerAppearance.highlightPresetId,
        customHighlightHex: ctx.readerAppearance.customHighlightHex,
      } satisfies HighlightValue;
    case "fontFamily":
      return ctx.readerAppearance.fontFamily;
    case "fontSize":
      return ctx.readerAppearance.bodySizePx;
    case "lineHeight":
      return ctx.readerAppearance.lineHeight;
    case "pageWarmth":
      return ctx.readerAppearance.pageWarmth;
    case "narrator":
      return ctx.narratorId;
    case "playbackSpeed":
      return ctx.playbackSpeed;
    case "volume":
      return ctx.volume;
  }
}

function applySettingValue(
  ctx: PlayerActionContext,
  settingType: ReversibleSettingType,
  value: unknown
): void {
  switch (settingType) {
    case "background":
      ctx.updateReaderAppearance(value as BackgroundValue);
      return;
    case "highlight":
      ctx.updateReaderAppearance(value as HighlightValue);
      return;
    case "fontFamily":
      ctx.updateReaderAppearance({ fontFamily: value as ReaderAppearanceSettings["fontFamily"] });
      return;
    case "fontSize":
      ctx.updateReaderAppearance({ bodySizePx: value as number });
      return;
    case "lineHeight":
      ctx.updateReaderAppearance({ lineHeight: value as number });
      return;
    case "pageWarmth":
      ctx.updateReaderAppearance({ pageWarmth: value as ReaderPageWarmth });
      return;
    case "narrator":
      ctx.changeNarrator(value as string);
      return;
    case "playbackSpeed":
      ctx.setPlaybackSpeed(value as number);
      return;
    case "volume":
      ctx.setVolume(value as number);
      return;
  }
}

function getDefaultSettingValue(
  ctx: PlayerActionContext,
  settingType: ReversibleSettingType
): unknown {
  switch (settingType) {
    case "background":
      return {
        backgroundMode: DEFAULT_READER_APPEARANCE.backgroundMode,
        backgroundPresetId: DEFAULT_READER_APPEARANCE.backgroundPresetId,
        customBackgroundHex: DEFAULT_READER_APPEARANCE.customBackgroundHex,
      } satisfies BackgroundValue;
    case "highlight":
      return {
        highlightMode: DEFAULT_READER_APPEARANCE.highlightMode,
        highlightPresetId: DEFAULT_READER_APPEARANCE.highlightPresetId,
        customHighlightHex: DEFAULT_READER_APPEARANCE.customHighlightHex,
      } satisfies HighlightValue;
    case "fontFamily":
      return DEFAULT_READER_APPEARANCE.fontFamily;
    case "fontSize":
      return DEFAULT_READER_APPEARANCE.bodySizePx;
    case "lineHeight":
      return DEFAULT_READER_APPEARANCE.lineHeight;
    case "pageWarmth":
      return DEFAULT_READER_APPEARANCE.pageWarmth;
    case "narrator":
      return ctx.narrators.some((n) => n.id === DEFAULT_NARRATOR_ID)
        ? DEFAULT_NARRATOR_ID
        : (ctx.narrators[0]?.id ?? DEFAULT_NARRATOR_ID);
    case "playbackSpeed":
      return DEFAULT_NARRATION_SPEED;
    case "volume":
      return DEFAULT_VOLUME;
  }
}

function applyAndRecordSettingChange(
  ctx: PlayerActionContext,
  settingType: ReversibleSettingType,
  newValue: unknown,
  label?: string,
  appearancePatch?: Partial<ReaderAppearanceSettings>
) {
  const previousValue = getCurrentSettingValue(ctx, settingType);
  if (appearancePatch) {
    ctx.updateReaderAppearance(appearancePatch);
  } else {
    applySettingValue(ctx, settingType, newValue);
  }
  return useSettingHistoryStore.getState().recordChange({
    settingType,
    label,
    previousValue,
    newValue,
  });
}

export function undoSettingChange(
  ctx: PlayerActionContext,
  target: SettingUndoTarget = "latest"
): { ok: boolean; feedback: string } {
  const entry = useSettingHistoryStore.getState().popMatching(target);
  if (!entry) {
    return {
      ok: false,
      feedback:
        target !== "latest"
          ? `There is no previous ${SETTING_TYPE_LABELS[target]} change to undo.`
          : "There is no recent setting change to undo.",
    };
  }
  applySettingValue(ctx, entry.settingType, entry.previousValue);
  return {
    ok: true,
    feedback: `Restored previous ${entry.label}.`,
  };
}

const SPEED_STEPS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
const WARMTH_ORDER: ReaderPageWarmth[] = ["crisp", "ivory", "warm", "sepia"];

const NAMED_BACKGROUND_HEX: Record<string, string> = {
  red: "#8c1d24",
  crimson: "#80141e",
  maroon: "#6b1520",
  blue: "#1d3b6b",
  navy: "#102036",
  green: "#1b4d34",
  emerald: "#165b3c",
  purple: "#3d264f",
  lavender: "#583c6e",
  pink: "#7a294a",
  rose: "#7a294a",
  amber: "#7a4e16",
  orange: "#8a4218",
  teal: "#134e54",
  black: "#0b0809",
  dark: "#121417",
  white: "#f7efe6",
  cream: "#f3eadb",
};

const NAMED_HIGHLIGHT_HEX: Record<string, string> = {
  red: "#df7983",
  crimson: "#df7983",
  pink: "#e49ab0",
  rose: "#e49ab0",
  gold: "#e8ca7a",
  yellow: "#e8ca7a",
  green: "#7fd4a3",
  emerald: "#7fd4a3",
  blue: "#9cc7f0",
  cyan: "#7ad7e8",
  orange: "#e8a85a",
  amber: "#e8a85a",
  purple: "#cbb7d4",
  lavender: "#cbb7d4",
  grey: "#c7c3be",
  gray: "#c7c3be",
};

function splitParagraphSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Central typed action registry for Global Voice Control.
 * Connects directly to existing BookPlayerView, BookReaderPage,
 * SettingsStore, and StoryCompanion handlers. Never fakes success.
 */
export async function executeRegisteredPlayerAction(
  actionName: string,
  args: Record<string, unknown>,
  ctx: PlayerActionContext,
  question?: string | null,
  clarificationPrompt?: string | null
): Promise<ExecutedActionResult> {
  switch (actionName) {
    // ── PLAYBACK ──────────────────────────────────────────────────────────
    case "play":
    case "resume": {
      if (!ctx.isPlaying) {
        await ctx.resumeFromSnapshot();
      }
      return { status: "EXECUTED", feedback: "Resuming narration." };
    }
    case "pause": {
      ctx.pauseAtCurrentPosition();
      return { status: "EXECUTED", feedback: "Narration paused.", keepPaused: true };
    }
    case "next_page": {
      const lineNum = Number(args.lineNumber);
      const autoPlay = Boolean(args.autoPlay) || ctx.isPlaying;
      if (ctx.totalPages > 1 && ctx.currentPage < ctx.totalPages) {
        const res = await ctx.goToReaderPage(Math.min(ctx.totalPages, ctx.currentPage + 2), {
          lineNumber: Number.isFinite(lineNum) && lineNum >= 1 ? Math.round(lineNum) : undefined,
          autoPlay,
        });
        if (!res.ok) {
          return { status: "ERROR", feedback: res.error ?? "Could not navigate to next page." };
        }
        return {
          status: "EXECUTED",
          feedback: lineNum >= 1 ? `Moved to page ${res.pageNumber}, line ${Math.round(lineNum)}.` : `Moved to page ${res.pageNumber}.`,
          keepPaused: autoPlay,
        };
      }
      ctx.nextSegment();
      return { status: "EXECUTED", feedback: "Skipped to the next section." };
    }
    case "previous_page": {
      const lineNum = Number(args.lineNumber);
      const autoPlay = Boolean(args.autoPlay) || ctx.isPlaying;
      if (ctx.totalPages > 1 && ctx.currentPage > 1) {
        const res = await ctx.goToReaderPage(Math.max(1, ctx.currentPage - 2), {
          lineNumber: Number.isFinite(lineNum) && lineNum >= 1 ? Math.round(lineNum) : undefined,
          autoPlay,
        });
        if (!res.ok) {
          return { status: "ERROR", feedback: res.error ?? "Could not navigate to previous page." };
        }
        return {
          status: "EXECUTED",
          feedback: lineNum >= 1 ? `Moved to page ${res.pageNumber}, line ${Math.round(lineNum)}.` : `Moved to page ${res.pageNumber}.`,
          keepPaused: autoPlay,
        };
      }
      ctx.previousSegment();
      return { status: "EXECUTED", feedback: "Returned to the previous section." };
    }
    case "seek_segment": {
      const idx = Number(args.segmentIndex);
      if (!Number.isFinite(idx)) {
        return { status: "CLARIFICATION", feedback: "Which segment number should I jump to?" };
      }
      const clamped = Math.max(0, Math.min(ctx.segments.length - 1, Math.round(idx)));
      ctx.goToSegment(clamped, ctx.isPlaying);
      return { status: "EXECUTED", feedback: `Jumped to segment ${clamped + 1}.` };
    }

    // ── BOOK NAVIGATION ───────────────────────────────────────────────────
    case "go_to_page": {
      const pageNum = Number(args.pageNumber);
      if (!Number.isFinite(pageNum) || pageNum < 1) {
        return { status: "CLARIFICATION", feedback: "Which page number should I open?" };
      }
      const total = Math.max(1, ctx.totalPages);
      if (Math.round(pageNum) > total) {
        return {
          status: "CLARIFICATION",
          feedback: `This book has ${total} reader pages. Which page between 1 and ${total} would you like?`,
        };
      }
      const lineNum = Number(args.lineNumber);
      const autoPlay = Boolean(args.autoPlay);
      const res = await ctx.goToReaderPage(Math.round(pageNum), {
        lineNumber: Number.isFinite(lineNum) && lineNum >= 1 ? Math.round(lineNum) : undefined,
        autoPlay,
      });
      if (!res.ok) {
        return {
          status: "ERROR",
          feedback: res.error ?? `Could not navigate to page ${Math.round(pageNum)}.`,
        };
      }
      return {
        status: "EXECUTED",
        feedback:
          Number.isFinite(lineNum) && lineNum >= 1
            ? `Opened page ${res.pageNumber} of ${res.totalPages}, line ${Math.round(lineNum)}.`
            : `Opened page ${res.pageNumber} of ${res.totalPages}.`,
        keepPaused: autoPlay,
      };
    }
    case "jump_to_line": {
      const lineNum = Number(args.lineNumber);
      if (!Number.isFinite(lineNum) || lineNum < 1) {
        return { status: "CLARIFICATION", feedback: "Which line number should I jump to?" };
      }
      const res = await ctx.goToReaderPage(Math.max(1, ctx.currentPage), {
        lineNumber: Math.round(lineNum),
        autoPlay: true,
      });
      if (!res.ok) {
        const active = ctx.segments[ctx.currentSegmentIndex];
        const sentences = active ? splitParagraphSentences(active.text) : [];
        const targetSentence = Math.max(
          0,
          Math.min(Math.max(0, sentences.length - 1), Math.round(lineNum) - 1)
        );
        const ratio = sentences.length > 1 ? targetSentence / sentences.length : 0;
        ctx.goToSegment(ctx.currentSegmentIndex, true, ratio, targetSentence);
      }
      return {
        status: "EXECUTED",
        feedback: `Jumping to line ${Math.round(lineNum)} on page ${Math.max(1, ctx.currentPage)}.`,
        keepPaused: true,
      };
    }
    case "jump_to_paragraph": {
      const pNum = Number(args.paragraphNumber);
      if (!Number.isFinite(pNum) || pNum < 1) {
        return { status: "CLARIFICATION", feedback: "Which paragraph number should I jump to?" };
      }
      const targetIdx = Math.max(0, Math.min(ctx.segments.length - 1, Math.round(pNum) - 1));
      ctx.goToSegment(targetIdx, ctx.isPlaying);
      return { status: "EXECUTED", feedback: `Jumped to paragraph ${Math.round(pNum)}.` };
    }
    case "jump_to_chapter": {
      const chNum = Number(args.chapterNumber);
      const query = typeof args.chapterQuery === "string" ? args.chapterQuery.trim().toLowerCase() : "";
      const match = ctx.segments.find((seg) => {
        if (Number.isFinite(chNum) && chNum > 0 && seg.sectionIndex === Math.round(chNum)) {
          return true;
        }
        if (query && seg.sectionTitle.toLowerCase().includes(query)) {
          return true;
        }
        return false;
      });
      if (!match) {
        return {
          status: "CLARIFICATION",
          feedback: "I could not find that chapter. Which chapter number or title would you like?",
        };
      }
      ctx.goToSegment(match.index, ctx.isPlaying);
      return { status: "EXECUTED", feedback: `Jumped to ${match.sectionTitle}.` };
    }
    case "find_passage": {
      const q = typeof args.query === "string" ? args.query.trim().toLowerCase() : "";
      if (!q) {
        return { status: "CLARIFICATION", feedback: "What phrase or passage should I search for?" };
      }
      const match = ctx.segments.find((s) => s.text.toLowerCase().includes(q));
      if (!match) {
        return { status: "CLARIFICATION", feedback: `No passage matching "${q}" was found.` };
      }
      ctx.goToSegment(match.index, ctx.isPlaying);
      return { status: "EXECUTED", feedback: `Found passage in ${match.sectionTitle}.` };
    }

    // ── AUDIO ─────────────────────────────────────────────────────────────
    case "adjust_volume": {
      const rawDelta = Number(args.delta);
      const steps = Number.isFinite(rawDelta) && rawDelta !== 0 ? rawDelta : 1;
      const nextVol = Math.min(1, Math.max(0, Math.round((ctx.volume + steps * 0.1) * 100) / 100));
      const entry = applyAndRecordSettingChange(ctx, "volume", nextVol, "volume");
      return {
        status: "EXECUTED",
        feedback: `Volume set to ${Math.round(nextVol * 100)}%.`,
        undoEntryId: entry?.id,
        settingType: entry?.settingType,
      };
    }
    case "set_volume": {
      const pct = Number(args.volumePercent);
      if (!Number.isFinite(pct)) {
        return { status: "CLARIFICATION", feedback: "What volume percentage would you like?" };
      }
      const nextVol = Math.min(1, Math.max(0, pct / 100));
      const entry = applyAndRecordSettingChange(ctx, "volume", nextVol, "volume");
      return {
        status: "EXECUTED",
        feedback: `Volume set to ${Math.round(nextVol * 100)}%.`,
        undoEntryId: entry?.id,
        settingType: entry?.settingType,
      };
    }
    case "adjust_speed": {
      const rawDelta = Number(args.delta);
      const dir = rawDelta < 0 ? -1 : 1;
      let nearestIdx = 0;
      let bestDiff = Infinity;
      SPEED_STEPS.forEach((s, i) => {
        const diff = Math.abs(s - ctx.playbackSpeed);
        if (diff < bestDiff) {
          bestDiff = diff;
          nearestIdx = i;
        }
      });
      const nextIdx = Math.max(0, Math.min(SPEED_STEPS.length - 1, nearestIdx + dir));
      const nextSpeed = SPEED_STEPS[nextIdx];
      const entry = applyAndRecordSettingChange(ctx, "playbackSpeed", nextSpeed, "playback speed");
      return {
        status: "EXECUTED",
        feedback: `Playback speed set to ${nextSpeed}x.`,
        undoEntryId: entry?.id,
        settingType: entry?.settingType,
      };
    }
    case "set_speed": {
      const raw = Number(args.speed);
      if (!Number.isFinite(raw)) {
        return { status: "CLARIFICATION", feedback: "What playback speed would you like?" };
      }
      const clamped = Math.min(2, Math.max(0.75, Math.round(raw * 4) / 4));
      const entry = applyAndRecordSettingChange(ctx, "playbackSpeed", clamped, "playback speed");
      return {
        status: "EXECUTED",
        feedback: `Playback speed set to ${clamped}x.`,
        undoEntryId: entry?.id,
        settingType: entry?.settingType,
      };
    }
    case "change_narrator": {
      const nameQuery =
        typeof args.narratorName === "string" ? args.narratorName.trim().toLowerCase() : "";
      if (!nameQuery) {
        return { status: "CLARIFICATION", feedback: "Which narrator would you like to switch to?" };
      }
      const found = ctx.narrators.find((n) => n.name.toLowerCase().includes(nameQuery));
      if (!found) {
        return {
          status: "CLARIFICATION",
          feedback: `I couldn't find a narrator named "${args.narratorName}".`,
        };
      }
      const entry = applyAndRecordSettingChange(ctx, "narrator", found.id, "narrator");
      return {
        status: "EXECUTED",
        feedback: `Switched narrator to ${found.name}.`,
        undoEntryId: entry?.id,
        settingType: entry?.settingType,
      };
    }

    // ── APPEARANCE ────────────────────────────────────────────────────────
    case "change_font": {
      const q = typeof args.fontQuery === "string" ? args.fontQuery.trim().toLowerCase() : "";
      let font =
        q === "serif"
          ? READER_FONT_OPTIONS.find((f) => f.id === "literata")
          : q === "sans" || q === "sans-serif"
            ? READER_FONT_OPTIONS.find((f) => f.id === "system")
            : READER_FONT_OPTIONS.find(
                (f) => f.id.toLowerCase() === q || f.label.toLowerCase().includes(q)
              );
      if (!font && q.includes("serif") && !q.includes("sans")) {
        font = READER_FONT_OPTIONS.find((f) => f.id === "literata");
      } else if (!font && q.includes("sans")) {
        font = READER_FONT_OPTIONS.find((f) => f.id === "system");
      }
      if (!font) {
        return { status: "CLARIFICATION", feedback: "Which font style would you like to use?" };
      }
      const entry = applyAndRecordSettingChange(ctx, "fontFamily", font.id, "font");
      return {
        status: "EXECUTED",
        feedback: `Font changed to ${font.label}.`,
        undoEntryId: entry?.id,
        settingType: entry?.settingType,
      };
    }
    case "change_font_size": {
      const sizePx = Number(args.sizePx);
      const delta = Number(args.delta);
      const current = ctx.readerAppearance.bodySizePx;
      const next = Number.isFinite(sizePx)
        ? sizePx
        : current + (Number.isFinite(delta) && delta !== 0 ? delta * 2 : 2);
      const clamped = Math.min(26, Math.max(15, Math.round(next)));
      const entry = applyAndRecordSettingChange(ctx, "fontSize", clamped, "font size");
      return {
        status: "EXECUTED",
        feedback: `Font size set to ${clamped}px.`,
        undoEntryId: entry?.id,
        settingType: entry?.settingType,
      };
    }
    case "change_theme": {
      const warmthArg = typeof args.pageWarmth === "string" ? args.pageWarmth.trim().toLowerCase() : "";
      const themeQ = typeof args.themeQuery === "string" ? args.themeQuery.trim().toLowerCase() : "";
      if (warmthArg === "warmer" || themeQ.includes("warmer")) {
        const curIdx = WARMTH_ORDER.indexOf(ctx.readerAppearance.pageWarmth);
        const nextWarmth = WARMTH_ORDER[Math.min(WARMTH_ORDER.length - 1, Math.max(0, curIdx) + 1)];
        const entry = applyAndRecordSettingChange(ctx, "pageWarmth", nextWarmth, "page tone");
        return {
          status: "EXECUTED",
          feedback: `Page tone warmed to ${nextWarmth}.`,
          undoEntryId: entry?.id,
          settingType: entry?.settingType,
        };
      }
      if (warmthArg === "cooler" || themeQ.includes("cooler") || themeQ === "crisp") {
        const curIdx = WARMTH_ORDER.indexOf(ctx.readerAppearance.pageWarmth);
        const nextWarmth = WARMTH_ORDER[Math.max(0, (curIdx === -1 ? 1 : curIdx) - 1)];
        const entry = applyAndRecordSettingChange(ctx, "pageWarmth", nextWarmth, "page tone");
        return {
          status: "EXECUTED",
          feedback: `Page tone set to ${nextWarmth}.`,
          undoEntryId: entry?.id,
          settingType: entry?.settingType,
        };
      }
      if (warmthArg === "ivory" || warmthArg === "sepia" || warmthArg === "crisp" || warmthArg === "warm") {
        const entry = applyAndRecordSettingChange(ctx, "pageWarmth", warmthArg, "page tone");
        return {
          status: "EXECUTED",
          feedback: `Page tone set to ${warmthArg}.`,
          undoEntryId: entry?.id,
          settingType: entry?.settingType,
        };
      }

      const preset = READER_BACKGROUNDS.find(
        (b) => b.id.toLowerCase() === themeQ || b.name.toLowerCase().includes(themeQ)
      );
      if (preset) {
        const nextBg: BackgroundValue = {
          backgroundMode: "preset",
          backgroundPresetId: preset.id,
          customBackgroundHex: ctx.readerAppearance.customBackgroundHex,
        };
        const entry = applyAndRecordSettingChange(
          ctx,
          "background",
          nextBg,
          "background colour",
          { backgroundMode: "preset", backgroundPresetId: preset.id }
        );
        return {
          status: "EXECUTED",
          feedback: `Background theme changed to ${preset.name}.`,
          undoEntryId: entry?.id,
          settingType: entry?.settingType,
        };
      }

      const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(themeQ) ? themeQ : null;
      const namedHex =
        hexMatch ??
        Object.entries(NAMED_BACKGROUND_HEX).find(([k]) => themeQ.includes(k))?.[1];
      if (namedHex) {
        const nextBg: BackgroundValue = {
          backgroundMode: "custom",
          backgroundPresetId: ctx.readerAppearance.backgroundPresetId,
          customBackgroundHex: namedHex,
        };
        const entry = applyAndRecordSettingChange(
          ctx,
          "background",
          nextBg,
          "background colour",
          { backgroundMode: "custom", customBackgroundHex: namedHex }
        );
        return {
          status: "EXECUTED",
          feedback: `Background colour updated (${themeQ || namedHex}).`,
          undoEntryId: entry?.id,
          settingType: entry?.settingType,
        };
      }

      return {
        status: "CLARIFICATION",
        feedback: "Which background colour or theme would you like (e.g. red, navy, Horror)?",
      };
    }
    case "change_highlight_color": {
      const q = typeof args.colorQuery === "string" ? args.colorQuery.trim().toLowerCase() : "";
      const preset = READER_HIGHLIGHTS.find(
        (h) => h.id.toLowerCase() === q || h.name.toLowerCase().includes(q)
      );
      if (preset) {
        const nextHl: HighlightValue = {
          highlightMode: "preset",
          highlightPresetId: preset.id,
          customHighlightHex: ctx.readerAppearance.customHighlightHex,
        };
        const entry = applyAndRecordSettingChange(
          ctx,
          "highlight",
          nextHl,
          "highlight colour",
          { highlightMode: "preset", highlightPresetId: preset.id }
        );
        return {
          status: "EXECUTED",
          feedback: `Highlight colour changed to ${preset.name}.`,
          undoEntryId: entry?.id,
          settingType: entry?.settingType,
        };
      }

      const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(q) ? q : null;
      const namedHex =
        hexMatch ??
        Object.entries(NAMED_HIGHLIGHT_HEX).find(([k]) => q.includes(k))?.[1];
      if (namedHex) {
        const nextHl: HighlightValue = {
          highlightMode: "custom",
          highlightPresetId: ctx.readerAppearance.highlightPresetId,
          customHighlightHex: namedHex,
        };
        const entry = applyAndRecordSettingChange(
          ctx,
          "highlight",
          nextHl,
          "highlight colour",
          { highlightMode: "custom", customHighlightHex: namedHex }
        );
        return {
          status: "EXECUTED",
          feedback: `Highlight colour changed to ${q || namedHex}.`,
          undoEntryId: entry?.id,
          settingType: entry?.settingType,
        };
      }

      return {
        status: "CLARIFICATION",
        feedback: "Which highlight colour would you like (e.g. red, gold, lavender, emerald)?",
      };
    }
    case "adjust_line_height": {
      const lh = Number(args.lineHeight);
      const delta = Number(args.delta);
      const current = ctx.readerAppearance.lineHeight;
      const next = Number.isFinite(lh)
        ? lh
        : current + (Number.isFinite(delta) && delta !== 0 ? delta * 0.1 : 0.1);
      const clamped = Math.min(2.1, Math.max(1.4, Math.round(next * 10) / 10));
      const entry = applyAndRecordSettingChange(ctx, "lineHeight", clamped, "line spacing");
      return {
        status: "EXECUTED",
        feedback: `Line spacing set to ${clamped}.`,
        undoEntryId: entry?.id,
        settingType: entry?.settingType,
      };
    }
    case "undo_setting": {
      const rawTarget = normalizeSettingTarget(args.target);
      const target: SettingUndoTarget = rawTarget === "all" ? "latest" : rawTarget;
      const res = undoSettingChange(ctx, target);
      if (!res.ok) {
        return { status: "CLARIFICATION", feedback: res.feedback };
      }
      return { status: "EXECUTED", feedback: res.feedback };
    }
    case "reset_setting": {
      const rawTarget = normalizeSettingTarget(args.target);
      if (rawTarget === "all") {
        const allTypes: ReversibleSettingType[] = [
          "background",
          "highlight",
          "fontFamily",
          "fontSize",
          "lineHeight",
          "pageWarmth",
          "narrator",
          "playbackSpeed",
          "volume",
        ];
        for (const t of allTypes) {
          applyAndRecordSettingChange(ctx, t, getDefaultSettingValue(ctx, t), SETTING_TYPE_LABELS[t]);
        }
        return { status: "EXECUTED", feedback: "Reset all reader and audio settings to defaults." };
      }

      const resolvedType: ReversibleSettingType | undefined =
        rawTarget === "latest"
          ? useSettingHistoryStore.getState().peekLatest()?.settingType
          : rawTarget;

      if (!resolvedType) {
        return {
          status: "CLARIFICATION",
          feedback: "Which setting would you like to reset to its default?",
        };
      }

      const defaultValue = getDefaultSettingValue(ctx, resolvedType);
      const entry = applyAndRecordSettingChange(
        ctx,
        resolvedType,
        defaultValue,
        SETTING_TYPE_LABELS[resolvedType]
      );
      return {
        status: "EXECUTED",
        feedback: `Reset ${SETTING_TYPE_LABELS[resolvedType]} to default.`,
        undoEntryId: entry?.id,
        settingType: resolvedType,
      };
    }
    case "restore_preference": {
      const rawTarget = normalizeSettingTarget(args.target);
      const snapshot = useSettingsStore.getState().savedPreferencesSnapshot;
      const settingsState = useSettingsStore.getState();

      const resolvedType: ReversibleSettingType | "all" | undefined =
        rawTarget === "latest"
          ? useSettingHistoryStore.getState().peekLatest()?.settingType
          : rawTarget;

      if (!resolvedType) {
        return {
          status: "CLARIFICATION",
          feedback: "Which saved preference would you like to restore?",
        };
      }

      const resolveSavedValue = (t: ReversibleSettingType): unknown => {
        const appearance = snapshot?.readerAppearance ?? settingsState.readerAppearance;
        switch (t) {
          case "background":
            return {
              backgroundMode: appearance.backgroundMode,
              backgroundPresetId: appearance.backgroundPresetId,
              customBackgroundHex: appearance.customBackgroundHex,
            };
          case "highlight":
            return {
              highlightMode: appearance.highlightMode,
              highlightPresetId: appearance.highlightPresetId,
              customHighlightHex: appearance.customHighlightHex,
            };
          case "fontFamily":
            return appearance.fontFamily;
          case "fontSize":
            return appearance.bodySizePx;
          case "lineHeight":
            return appearance.lineHeight;
          case "pageWarmth":
            return appearance.pageWarmth;
          case "narrator":
            return snapshot?.narratorId ?? settingsState.defaultNarratorId;
          case "playbackSpeed":
            return snapshot?.narrationSpeed ?? settingsState.narrationSpeed;
          case "volume":
            return snapshot?.volume ?? settingsState.volume;
        }
      };

      if (resolvedType === "all") {
        const allTypes: ReversibleSettingType[] = [
          "background",
          "highlight",
          "fontFamily",
          "fontSize",
          "lineHeight",
          "pageWarmth",
          "narrator",
          "playbackSpeed",
          "volume",
        ];
        for (const t of allTypes) {
          applyAndRecordSettingChange(ctx, t, resolveSavedValue(t), SETTING_TYPE_LABELS[t]);
        }
        return { status: "EXECUTED", feedback: "Restored your saved preferences." };
      }

      const savedVal = resolveSavedValue(resolvedType);
      const entry = applyAndRecordSettingChange(
        ctx,
        resolvedType,
        savedVal,
        SETTING_TYPE_LABELS[resolvedType]
      );
      return {
        status: "EXECUTED",
        feedback: `Restored your saved ${SETTING_TYPE_LABELS[resolvedType]} preference.`,
        undoEntryId: entry?.id,
        settingType: resolvedType,
      };
    }
    case "open_appearance_studio": {
      ctx.openAppearanceStudio();
      return { status: "EXECUTED", feedback: "Opening Appearance Studio.", keepPaused: true };
    }

    // ── FULLSCREEN & DASHBOARD ────────────────────────────────────────────
    case "enter_fullscreen": {
      const res = await ctx.enterFullscreen();
      if (!res.ok) {
        return {
          status: "ERROR",
          feedback:
            res.error ??
            "Browser blocked automatic fullscreen without a direct click. Please click the Fullscreen icon in the top-right header.",
        };
      }
      return { status: "EXECUTED", feedback: "Entered full-screen reading mode." };
    }
    case "exit_fullscreen": {
      const res = await ctx.exitFullscreen();
      if (!res.ok) {
        return {
          status: "ERROR",
          feedback: res.error ?? "Could not exit full-screen mode.",
        };
      }
      return { status: "EXECUTED", feedback: "Exited full-screen reading mode." };
    }
    case "go_to_dashboard": {
      ctx.goToDashboard();
      return { status: "EXECUTED", feedback: "Returning to dashboard.", keepPaused: true };
    }

    // ── STORY COMPANION ───────────────────────────────────────────────────
    case "ask_companion": {
      const q = (question ?? "").trim();
      if (!q) {
        return { status: "CLARIFICATION", feedback: "What would you like to ask Story Companion?" };
      }
      ctx.openStoryCompanionWithQuestion(q);
      return { status: "COMPANION", feedback: `Asking Story Companion: "${q}"`, keepPaused: true };
    }

    case "clarify":
    default: {
      return {
        status: "CLARIFICATION",
        feedback: clarificationPrompt || "Could you clarify what you would like me to do?",
      };
    }
  }
}
