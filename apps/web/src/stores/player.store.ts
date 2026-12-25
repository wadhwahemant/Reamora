import { create } from "zustand";
import { DEFAULT_PLAYBACK_SPEED } from "@/constants";

interface PlayerState {
  activeBookId: string | null;
  activeChapterId: string | null;
  activeSegmentId: string | null;
  isPlaying: boolean;
  playbackSpeed: number;
  volume: number;
  isMuted: boolean;
  currentOffsetSeconds: number;
  setActiveBook: (bookId: string, chapterId?: string | null, segmentId?: string | null) => void;
  setActiveSegment: (segmentId: string | null, chapterId?: string | null) => void;
  setIsPlaying: (isPlaying: boolean) => void;
  togglePlay: () => void;
  setPlaybackSpeed: (speed: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  setCurrentOffsetSeconds: (seconds: number) => void;
  resetPlayer: () => void;
}

export const usePlayerStore = create<PlayerState>((set) => ({
  activeBookId: null,
  activeChapterId: null,
  activeSegmentId: null,
  isPlaying: false,
  playbackSpeed: DEFAULT_PLAYBACK_SPEED,
  volume: 1,
  isMuted: false,
  currentOffsetSeconds: 0,
  setActiveBook: (bookId, chapterId = null, segmentId = null) =>
    set({
      activeBookId: bookId,
      activeChapterId: chapterId,
      activeSegmentId: segmentId,
      currentOffsetSeconds: 0,
    }),
  setActiveSegment: (segmentId, chapterId) =>
    set((state) => ({
      activeSegmentId: segmentId,
      activeChapterId: chapterId !== undefined ? chapterId : state.activeChapterId,
      currentOffsetSeconds: 0,
    })),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  togglePlay: () => set((state) => ({ isPlaying: !state.isPlaying })),
  setPlaybackSpeed: (playbackSpeed) => {
    if (!Number.isFinite(playbackSpeed)) return;
    set({ playbackSpeed });
  },
  setVolume: (volume) => {
    if (!Number.isFinite(volume)) return;
    const clamped = Math.min(1, Math.max(0, volume));
    set({ volume: clamped, isMuted: clamped === 0 });
  },
  toggleMute: () => set((state) => ({ isMuted: !state.isMuted })),
  setCurrentOffsetSeconds: (currentOffsetSeconds) => {
    if (!Number.isFinite(currentOffsetSeconds)) return;
    set({ currentOffsetSeconds: Math.max(0, currentOffsetSeconds) });
  },
  resetPlayer: () =>
    set({
      activeBookId: null,
      activeChapterId: null,
      activeSegmentId: null,
      isPlaying: false,
      currentOffsetSeconds: 0,
    }),
}));
