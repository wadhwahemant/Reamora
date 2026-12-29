import { z } from 'zod';
import type { CompanionContextScope } from '../companion/companion.schemas.js';

export interface VoiceSubscriptionPlan {
  code: 'MONTHLY_200_INR' | 'QUARTERLY_500_INR' | 'ANNUAL_2000_INR';
  label: string;
  priceInr: number;
  durationMonths: number;
  billingLabel: string;
}

export const VOICE_CONVERSATION_PLANS: readonly VoiceSubscriptionPlan[] = [
  {
    code: 'MONTHLY_200_INR',
    label: '1 Month',
    priceInr: 200,
    durationMonths: 1,
    billingLabel: '₹200 / 1 month',
  },
  {
    code: 'QUARTERLY_500_INR',
    label: '3 Months',
    priceInr: 500,
    durationMonths: 3,
    billingLabel: '₹500 / 3 months',
  },
  {
    code: 'ANNUAL_2000_INR',
    label: '1 Year',
    priceInr: 2000,
    durationMonths: 12,
    billingLabel: '₹2,000 / 1 year',
  },
] as const;

/**
 * Core developer team accounts allowed for interactive developer Voice Mode.
 */
export const AUTHORISED_DEV_VOICE_EMAILS: readonly string[] = [
  'wadhwahemant77@gmail.com',
  'tathagataryan2006@gmail.com',
] as const;

/**
 * Local/QA test accounts seeded only outside production (`NODE_ENV !== 'production'`).
 */
export const DEV_ONLY_TEST_VOICE_EMAILS: readonly string[] = [
  'extra1111mail@gmail.com',
  'extra1111mmail@gmail.com',
] as const;

export interface VoiceConversationAccessStatus {
  hasAccess: boolean;
  accessRole: string | null;
  planCode: string | null;
  status: string;
  expiresAt: string | null;
  paymentsEnabled: false;
  plans: readonly VoiceSubscriptionPlan[];
  notice: string;
}

export const startVoiceSessionSchema = z.object({
  bookId: z.uuid({ message: 'bookId must be a valid UUID.' }),
  currentSegmentId: z.uuid().optional(),
  spoilerPermission: z.boolean().default(false),
  languageCode: z.string().trim().min(2).max(16).optional(),
});

export type StartVoiceSessionInput = z.infer<typeof startVoiceSessionSchema>;

export const voiceConversationTurnBodySchema = z.object({
  sessionId: z.uuid({ message: 'sessionId must be a valid UUID.' }),
  bookId: z.uuid({ message: 'bookId must be a valid UUID.' }),
  currentSegmentId: z.uuid().optional(),
  narratorId: z.uuid().optional(),
  spoilerPermission: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
  contextScope: z
    .enum(['AUTO', 'CURRENT_PASSAGE', 'READ_SUMMARY', 'FULL_BOOK'])
    .default('AUTO'),
  languageCode: z.string().trim().min(2).max(16).optional(),
  mode: z.enum(['transcribe', 'translate', 'verbatim', 'translit', 'codemix']).default('transcribe'),
  recentTurns: z.string().max(8000).optional(),
});

export type VoiceConversationTurnBodyInput = z.infer<
  typeof voiceConversationTurnBodySchema
>;

export interface EphemeralTurnItem {
  role: 'user' | 'assistant';
  text: string;
}

export function parseEphemeralRecentTurns(raw?: string): EphemeralTurnItem[] {
  if (!raw || !raw.trim()) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter(
        (item): item is { role: 'user' | 'assistant'; text: string } =>
          typeof item === 'object' &&
          item !== null &&
          ('role' in item && ((item as { role?: unknown }).role === 'user' || (item as { role?: unknown }).role === 'assistant')) &&
          'text' in item &&
          typeof (item as { text?: unknown }).text === 'string' &&
          (item as { text: string }).text.trim().length > 0,
      )
      .slice(-4)
      .map((item) => ({
        role: item.role,
        text: item.text.trim().slice(0, 600),
      }));
  } catch {
    return [];
  }
}

export interface StartVoiceSessionResponse {
  sessionId: string;
  bookId: string;
  bookTitle: string;
  openingSummary: string;
  languageCode: string | null;
  spoilerPermission: boolean;
  turnCount: number;
  createdAt: string;
}

export interface VoiceConversationTurnResponse {
  sessionId: string;
  turnCount: number;
  transcript: string;
  language_code: string | null;
  replyText: string;
  shouldStopSpeaking: boolean;
  narratorId: string;
  narratorName: string;
  audioBase64: string;
  contentType: 'audio/mpeg';
  spoilerShield: {
    active: boolean;
    permittedMaxSegmentIndex: number;
    totalSegments: number;
    restrictedFutureContent: boolean;
    effectiveScope: CompanionContextScope;
    retrievalMode: 'semantic' | 'keyword';
  };
}
