import { create } from "zustand";

export type ReversibleSettingType =
  | "background"
  | "highlight"
  | "fontFamily"
  | "fontSize"
  | "lineHeight"
  | "pageWarmth"
  | "narrator"
  | "playbackSpeed"
  | "volume";

export type SettingUndoTarget = ReversibleSettingType | "latest";

export interface SettingHistoryEntry {
  id: string;
  settingType: ReversibleSettingType;
  label: string;
  previousValue: unknown;
  newValue: unknown;
  timestamp: number;
}

export const SETTING_TYPE_LABELS: Record<ReversibleSettingType, string> = {
  background: "background colour",
  highlight: "highlight colour",
  fontFamily: "font",
  fontSize: "font size",
  lineHeight: "line spacing",
  pageWarmth: "page tone",
  narrator: "narrator",
  playbackSpeed: "playback speed",
  volume: "volume",
};

function valuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== "object") return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

const MAX_HISTORY_ENTRIES = 50;

interface SettingHistoryState {
  entries: SettingHistoryEntry[];
  recordChange: (params: {
    settingType: ReversibleSettingType;
    label?: string;
    previousValue: unknown;
    newValue: unknown;
  }) => SettingHistoryEntry | null;
  popMatching: (target?: SettingUndoTarget) => SettingHistoryEntry | null;
  peekLatest: (target?: SettingUndoTarget) => SettingHistoryEntry | null;
  getRecentSummary: (limit?: number) => Array<{ settingType: ReversibleSettingType; label: string }>;
  clear: () => void;
}

export const useSettingHistoryStore = create<SettingHistoryState>((set, get) => ({
  entries: [],

  recordChange: ({ settingType, label, previousValue, newValue }) => {
    if (valuesEqual(previousValue, newValue)) {
      return null;
    }

    const entry: SettingHistoryEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      settingType,
      label: label ?? SETTING_TYPE_LABELS[settingType],
      previousValue,
      newValue,
      timestamp: Date.now(),
    };

    set((state) => {
      const next = [...state.entries, entry];
      if (next.length > MAX_HISTORY_ENTRIES) {
        next.splice(0, next.length - MAX_HISTORY_ENTRIES);
      }
      return { entries: next };
    });

    return entry;
  },

  popMatching: (target = "latest") => {
    const current = get().entries;
    if (current.length === 0) return null;

    let matchIndex = current.length - 1;
    if (target !== "latest") {
      matchIndex = -1;
      for (let i = current.length - 1; i >= 0; i -= 1) {
        if (current[i].settingType === target) {
          matchIndex = i;
          break;
        }
      }
    }

    if (matchIndex < 0) return null;

    const matched = current[matchIndex];
    set({
      entries: [...current.slice(0, matchIndex), ...current.slice(matchIndex + 1)],
    });
    return matched;
  },

  peekLatest: (target = "latest") => {
    const current = get().entries;
    if (current.length === 0) return null;
    if (target === "latest") return current[current.length - 1];
    for (let i = current.length - 1; i >= 0; i -= 1) {
      if (current[i].settingType === target) return current[i];
    }
    return null;
  },

  getRecentSummary: (limit = 5) => {
    const current = get().entries;
    return current
      .slice(-Math.max(1, limit))
      .reverse()
      .map((entry) => ({
        settingType: entry.settingType,
        label: entry.label,
      }));
  },

  clear: () => set({ entries: [] }),
}));
