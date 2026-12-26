import { z } from 'zod';

export const narratorChattinessSchema = z.enum(['NONE', 'MEDIUM', 'MORE']);
export type NarratorChattiness = z.infer<typeof narratorChattinessSchema>;

export const updatePreferencesSchema = z
  .object({
    narrationSpeed: z.number().min(0.5).max(2.5),
    narratorId: z.uuid().nullable(),
    companionPersonality: z.string().trim().min(1).max(100),
    companionMode: z.enum(['SILENT', 'BALANCED', 'TALKATIVE']),
    companionVoiceEnabled: z.boolean(),
    narratorChattiness: narratorChattinessSchema,
    spoilerMode: z.enum(['PREVENT', 'ALLOW']),
    language: z.string().trim().min(2).max(32),
    theme: z.string().trim().min(1).max(32),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'At least one preference field must be provided.');

export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;

export interface UserPreferencesResponse {
  id: string;
  userId: string;
  narrationSpeed: number;
  narratorId: string | null;
  companionPersonality: string;
  companionMode: 'SILENT' | 'BALANCED' | 'TALKATIVE';
  companionVoiceEnabled: boolean;
  narratorChattiness: NarratorChattiness;
  spoilerMode: 'PREVENT' | 'ALLOW';
  language: string;
  theme: string;
  createdAt: string;
  updatedAt: string;
}
