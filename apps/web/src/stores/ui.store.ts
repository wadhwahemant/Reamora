import { create } from "zustand";
import type { ThemeMode } from "@/types";

interface UIState {
  isSidebarCollapsed: boolean;
  isCompanionOpen: boolean;
  theme: ThemeMode;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
  setCompanionOpen: (open: boolean) => void;
  toggleCompanion: () => void;
  setTheme: (theme: ThemeMode) => void;
}

export const useUIStore = create<UIState>((set) => ({
  isSidebarCollapsed: false,
  isCompanionOpen: false,
  theme: "system",
  setSidebarCollapsed: (isSidebarCollapsed) => set({ isSidebarCollapsed }),
  toggleSidebar: () => set((state) => ({ isSidebarCollapsed: !state.isSidebarCollapsed })),
  setCompanionOpen: (isCompanionOpen) => set({ isCompanionOpen }),
  toggleCompanion: () => set((state) => ({ isCompanionOpen: !state.isCompanionOpen })),
  setTheme: (theme) => set({ theme }),
}));
