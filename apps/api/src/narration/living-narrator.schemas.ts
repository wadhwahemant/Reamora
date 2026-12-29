import { z } from 'zod';
import { NARRATION_EMOTIONS, type NarrationEmotion } from './emotion-analysis.schemas.js';

export const NARRATOR_CHATTINESS_LEVELS = ['NONE', 'MEDIUM', 'MORE'] as const;
export type NarratorChattinessLevel = (typeof NARRATOR_CHATTINESS_LEVELS)[number];

export const REACTION_TYPES = [
  'unexpected_betrayal',
  'unexpected_revelation',
  'emotional_moment',
  'humorous_moment',
  'character_decision',
  'important_discovery',
  'plot_twist',
  'memorable_passage',
] as const;

export type ReactionType = (typeof REACTION_TYPES)[number];

export const REACTION_TIMINGS = [
  'after_segment',
  'end_of_paragraph',
  'chapter_break',
  'dialogue_break',
] as const;

export type ReactionTiming = (typeof REACTION_TIMINGS)[number];

export const evaluateReactionBodySchema = z.object({
  textSegmentId: z.uuid({ message: 'textSegmentId must be a valid UUID.' }),
  narratorId: z.uuid({ message: 'narratorId must be a valid UUID.' }).optional(),
  chattiness: z.enum(NARRATOR_CHATTINESS_LEVELS).optional(),
  speed: z.number().min(0.5).max(2.5).optional(),
  isDemoIntro: z.boolean().optional(),
});

export type EvaluateReactionInput = z.infer<typeof evaluateReactionBodySchema>;

export const reactionDecisionSchema = z.object({
  reaction_worthy: z.boolean().default(false),
  reaction_type: z.enum(REACTION_TYPES).default('memorable_passage'),
  importance: z.coerce.number().min(0).max(1).default(0),
  reaction_text: z.string().trim().max(400).default(''),
  emotion: z.enum(NARRATION_EMOTIONS).default('neutral'),
  safe_to_reveal: z.boolean().default(true),
  recommended_timing: z.enum(REACTION_TIMINGS).default('after_segment'),
});

export type ReactionDecision = z.infer<typeof reactionDecisionSchema>;

export interface NarratorReactionResponse {
  id: string;
  bookId: string;
  textSegmentId: string;
  segmentIndex: number;
  narratorId: string;
  chattinessLevel: NarratorChattinessLevel;
  reactionType: string;
  importance: number;
  reactionText: string;
  emotion: NarrationEmotion;
  recommendedTiming: ReactionTiming;
  audioUrl: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface EvaluateReactionResponse {
  eligible: boolean;
  chattiness: NarratorChattinessLevel;
  reason: string;
  cached: boolean;
  reaction: NarratorReactionResponse | null;
  metrics?: {
    llmInvoked: boolean;
    ttsInvoked: boolean;
    latencyMs: number;
    tokensUsed: number;
  };
}

function extractJsonObjectSlice(raw: string): string | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced?.[1] ?? raw).trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    return null;
  }
  return candidate.slice(start, end + 1);
}

export function parseReactionDecisionResponse(raw: string): {
  decision: ReactionDecision;
  valid: boolean;
} {
  const slice = extractJsonObjectSlice(raw);
  if (!slice) {
    return {
      decision: reactionDecisionSchema.parse({ reaction_worthy: false }),
      valid: false,
    };
  }

  try {
    const parsed = JSON.parse(slice) as Record<string, unknown>;
    const rawImportance =
      typeof parsed.importance === 'number'
        ? parsed.importance > 1 && parsed.importance <= 10
          ? parsed.importance / 10
          : parsed.importance
        : 0;

    const normalized = {
      reaction_worthy: Boolean(parsed.reaction_worthy),
      reaction_type: REACTION_TYPES.includes(parsed.reaction_type as ReactionType)
        ? parsed.reaction_type
        : 'memorable_passage',
      importance: Math.min(1, Math.max(0, Number(rawImportance) || 0)),
      reaction_text:
        typeof parsed.reaction_text === 'string'
          ? parsed.reaction_text.trim()
          : typeof parsed.suggested_reaction === 'string'
            ? parsed.suggested_reaction.trim()
            : '',
      emotion: NARRATION_EMOTIONS.includes(parsed.emotion as NarrationEmotion)
        ? parsed.emotion
        : 'neutral',
      safe_to_reveal:
        parsed.safe_to_reveal === undefined ? true : Boolean(parsed.safe_to_reveal),
      recommended_timing: REACTION_TIMINGS.includes(
        parsed.recommended_timing as ReactionTiming,
      )
        ? parsed.recommended_timing
        : 'after_segment',
    };

    const result = reactionDecisionSchema.safeParse(normalized);
    if (!result.success) {
      return {
        decision: reactionDecisionSchema.parse({ reaction_worthy: false }),
        valid: false,
      };
    }

    return { decision: result.data, valid: true };
  } catch {
    return {
      decision: reactionDecisionSchema.parse({ reaction_worthy: false }),
      valid: false,
    };
  }
}
