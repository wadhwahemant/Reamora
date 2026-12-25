import { z } from 'zod';

export const narratorIdParamSchema = z.uuid({
  message: 'narratorId must be a valid UUID.',
});

export const previewNarratorSchema = z.object({
  text: z.string().trim().min(1).max(600).optional(),
  languageCode: z.string().trim().min(2).max(16).optional(),
});

export type PreviewNarratorInput = z.infer<typeof previewNarratorSchema>;

export interface NarratorResponse {
  id: string;
  name: string;
  description: string | null;
  provider: string;
  providerVoiceId: string;
  language: string;
  genderLabel: string | null;
  previewAudioKey: string | null;
  isActive: boolean;
  isDefault: boolean;
  isFavourite: boolean;
  createdAt: string;
}

export interface NarratorPreviewResponse {
  narratorId: string;
  provider: string;
  providerVoiceId: string;
  model: string;
  languageCode: string;
  audioUrl: string;
  streamUrl: string;
  storageKey: string;
  cached: boolean;
}
