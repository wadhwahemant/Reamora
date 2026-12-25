import { z } from 'zod';

export const audioSegmentIdParamSchema = z.uuid({
  message: 'audioSegmentId must be a valid UUID.',
});

export interface AudioSegmentStatusResponse {
  id: string;
  bookId: string;
  chapterId: string | null;
  textSegmentId: string;
  narratorId: string;
  provider: string;
  model: string;
  generationStatus: string;
  characterCount: number;
  durationSeconds: number | null;
  hasAudio: boolean;
  errorMessage: string | null;
  createdAt: string;
}

export interface AudioSegmentPlaybackResponse extends AudioSegmentStatusResponse {
  storageKey: string | null;
  audioUrl: string | null;
  streamUrl: string | null;
  expiresAt: string | null;
}
