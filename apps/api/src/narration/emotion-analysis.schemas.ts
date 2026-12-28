import { z } from 'zod';

export const NARRATION_EMOTIONS = [
  'neutral',
  'happy',
  'excitement',
  'sadness',
  'anger',
  'fear',
  'suspense',
  'surprise',
  'romance',
  'humour',
  'calmness',
] as const;

export type NarrationEmotion = (typeof NARRATION_EMOTIONS)[number];

export const NARRATION_DELIVERIES = [
  'natural',
  'energetic',
  'restrained',
  'controlled',
  'emphatic',
  'tense',
  'gentle',
  'warm',
  'dramatic',
  'somber',
  'playful',
] as const;

export type NarrationDelivery = (typeof NARRATION_DELIVERIES)[number];

export const NARRATION_PACES = [
  'very_slow',
  'slow',
  'normal',
  'brisk',
  'fast',
] as const;

export type NarrationPace = (typeof NARRATION_PACES)[number];

export const SCENE_TYPES = [
  'narration',
  'dialogue',
  'action',
  'introspection',
  'exposition',
  'transition',
] as const;

export type SceneType = (typeof SCENE_TYPES)[number];

export const TENSION_PROGRESSIONS = [
  'steady',
  'rising',
  'falling',
  'climax',
  'resolution',
] as const;

export type TensionProgression = (typeof TENSION_PROGRESSIONS)[number];

export const EMOTION_ANALYSIS_VERSION = 'v2';

export const emotionAnalysisSchema = z.object({
  emotion: z.enum(NARRATION_EMOTIONS).default('neutral'),
  intensity: z.coerce.number().min(0).max(1).default(0.3),
  delivery: z.enum(NARRATION_DELIVERIES).default('natural'),
  pace: z.enum(NARRATION_PACES).default('normal'),
  pause_before: z.boolean().default(false),
  pause_after: z.boolean().default(false),
  is_dialogue: z.boolean().default(false),
  dialogue_continuation: z.boolean().default(false),
  speaker: z.string().trim().max(120).nullable().default(null),
  narrative_tone: z.string().trim().max(80).default('neutral'),
  scene_type: z.enum(SCENE_TYPES).default('narration'),
  character_references: z.array(z.string().trim().min(1).max(80)).max(10).default([]),
  significant_events: z.array(z.string().trim().min(1).max(180)).max(5).default([]),
  tension_progression: z.enum(TENSION_PROGRESSIONS).default('steady'),
  emotional_transition: z.string().trim().max(240).default(''),
  confidence: z.coerce.number().min(0).max(1).default(0.75),
  analysis_version: z.string().trim().max(16).default(EMOTION_ANALYSIS_VERSION),
  context_summary: z.string().trim().max(500).default(''),
  continuity_notes: z.string().trim().max(500).default(''),
  // Reserved for future Living Narrator capabilities (Phase 2+); ignored during Phase 1 synthesis.
  living_narrator_hints: z.record(z.string(), z.unknown()).optional(),
});

export type EmotionAnalysis = z.infer<typeof emotionAnalysisSchema>;

export interface EmotionAnalysisResult {
  analysis: EmotionAnalysis;
  source: 'llm' | 'cache' | 'fallback';
  latencyMs: number;
}

export const DEFAULT_EMOTION_ANALYSIS: EmotionAnalysis = {
  emotion: 'neutral',
  intensity: 0.25,
  delivery: 'natural',
  pace: 'normal',
  pause_before: false,
  pause_after: false,
  is_dialogue: false,
  dialogue_continuation: false,
  speaker: null,
  narrative_tone: 'neutral',
  scene_type: 'narration',
  character_references: [],
  significant_events: [],
  tension_progression: 'steady',
  emotional_transition: '',
  confidence: 0.75,
  analysis_version: EMOTION_ANALYSIS_VERSION,
  context_summary: '',
  continuity_notes: '',
};

const EMOTION_ALIASES: Record<string, NarrationEmotion> = {
  neutral: 'neutral',
  descriptive: 'neutral',
  ordinary: 'neutral',
  happy: 'happy',
  joy: 'happy',
  joyful: 'happy',
  cheerful: 'happy',
  excitement: 'excitement',
  excited: 'excitement',
  thrilled: 'excitement',
  elated: 'excitement',
  sadness: 'sadness',
  sad: 'sadness',
  grief: 'sadness',
  sorrow: 'sadness',
  melancholy: 'sadness',
  anger: 'anger',
  angry: 'anger',
  furious: 'anger',
  frustrated: 'anger',
  frustration: 'anger',
  fear: 'fear',
  fearful: 'fear',
  scared: 'fear',
  terrified: 'fear',
  anxious: 'fear',
  suspense: 'suspense',
  suspenseful: 'suspense',
  tension: 'suspense',
  tense: 'suspense',
  mystery: 'suspense',
  surprise: 'surprise',
  surprised: 'surprise',
  shocked: 'surprise',
  astonished: 'surprise',
  romance: 'romance',
  romantic: 'romance',
  affectionate: 'romance',
  tender: 'romance',
  humour: 'humour',
  humor: 'humour',
  humorous: 'humour',
  funny: 'humour',
  amused: 'humour',
  playful: 'humour',
  calmness: 'calmness',
  calm: 'calmness',
  serene: 'calmness',
  peaceful: 'calmness',
};

const DELIVERY_ALIASES: Record<string, NarrationDelivery> = {
  natural: 'natural',
  conversational: 'natural',
  neutral: 'natural',
  energetic: 'energetic',
  lively: 'energetic',
  upbeat: 'energetic',
  restrained: 'restrained',
  subdued: 'restrained',
  quiet: 'restrained',
  controlled: 'controlled',
  deliberate: 'controlled',
  measured: 'controlled',
  emphatic: 'emphatic',
  forceful: 'emphatic',
  intense: 'emphatic',
  tense: 'tense',
  anxious: 'tense',
  gentle: 'gentle',
  soft: 'gentle',
  warm: 'warm',
  affectionate: 'warm',
  dramatic: 'dramatic',
  somber: 'somber',
  sombre: 'somber',
  solemn: 'somber',
  playful: 'playful',
  lighthearted: 'playful',
};

const PACE_ALIASES: Record<string, NarrationPace> = {
  very_slow: 'very_slow',
  'very slow': 'very_slow',
  slow: 'slow',
  measured: 'slow',
  deliberate: 'slow',
  normal: 'normal',
  moderate: 'normal',
  medium: 'normal',
  natural: 'normal',
  brisk: 'brisk',
  slightly_fast: 'brisk',
  fast: 'fast',
  quick: 'fast',
  rapid: 'fast',
};

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    return fenceMatch[1].trim();
  }
  return trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function recoverTruncatedObjectArray(cleaned: string): unknown[] {
  const arrStart = cleaned.indexOf('[');
  if (arrStart === -1) return [];

  const recovered: unknown[] = [];
  let inString = false;
  let escape = false;
  let depth = 0;
  let objStart = -1;

  for (let i = arrStart + 1; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === '{') {
      if (depth === 0) {
        objStart = i;
      }
      depth += 1;
    } else if (ch === '}') {
      if (depth > 0) {
        depth -= 1;
        if (depth === 0 && objStart !== -1) {
          const slice = cleaned.slice(objStart, i + 1);
          try {
            recovered.push(JSON.parse(slice));
          } catch {
            // Skip malformed partial item
          }
          objStart = -1;
        }
      }
    }
  }
  return recovered;
}

function extractJsonSlice(text: string): string {
  const cleaned = stripCodeFences(text);
  const firstObj = cleaned.indexOf('{');
  const firstArr = cleaned.indexOf('[');

  if (firstArr !== -1 && (firstObj === -1 || firstArr < firstObj)) {
    const lastArr = cleaned.lastIndexOf(']');
    if (lastArr > firstArr) {
      return cleaned.slice(firstArr, lastArr + 1);
    }
  }

  if (firstObj !== -1) {
    const lastObj = cleaned.lastIndexOf('}');
    if (lastObj > firstObj) {
      return cleaned.slice(firstObj, lastObj + 1);
    }
  }

  return cleaned;
}

function resolveAliasedValue<T extends string>(
  rawValue: string,
  aliases: Record<string, T>,
  keywordRules: ReadonlyArray<[RegExp, T]>,
  fallback: T,
): T {
  if (!rawValue) return fallback;
  const direct = aliases[rawValue];
  if (direct) return direct;
  for (const [pattern, mapped] of keywordRules) {
    if (pattern.test(rawValue)) return mapped;
  }
  return fallback;
}

const EMOTION_KEYWORD_RULES: ReadonlyArray<[RegExp, NarrationEmotion]> = [
  [/panic|terror|dread|fright|alarm|afraid|fear/, 'fear'],
  [/suspense|tense|tension|ominous|mystery|eerie|uneas|curio/, 'suspense'],
  [/surpris|shock|astonish|amaze|startl|sudden/, 'surprise'],
  [/sad|grief|sorrow|melanchol|mourn|despair|lonely|weep/, 'sadness'],
  [/anger|angry|fury|rage|furious|irritat|frustrat|indign/, 'anger'],
  [/excit|thrill|enthusias|eager|urgent/, 'excitement'],
  [/happy|joy|delight|cheer|glad|elated/, 'happy'],
  [/humour|humor|funny|comic|amuse|playful|witty|absurd/, 'humour'],
  [/romanc|love|affection|tender|passion/, 'romance'],
  [/calm|peace|seren|tranquil|gentle|weary|boredom/, 'calmness'],
];

const DELIVERY_KEYWORD_RULES: ReadonlyArray<[RegExp, NarrationDelivery]> = [
  [/dramatic|theatric/, 'dramatic'],
  [/emphatic|urgent|sharp|forceful|intense|breathless/, 'emphatic'],
  [/tense|anxious|nervous|clipped/, 'tense'],
  [/playful|lighthearted|witty|whimsical/, 'playful'],
  [/somber|sombre|solemn|grave|mourn/, 'somber'],
  [/warm|affectionate|kind/, 'warm'],
  [/gentle|soft|quiet|whisper|tender/, 'gentle'],
  [/controlled|measured|deliberate|steady/, 'controlled'],
  [/restrained|subdued|weary/, 'restrained'],
  [/energetic|lively|upbeat|brisk/, 'energetic'],
];

function normalizeCandidate(rawObj: unknown): Record<string, unknown> | null {
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
    return null;
  }

  const obj = rawObj as Record<string, unknown>;
  const rawEmotion = typeof obj.emotion === 'string' ? obj.emotion.trim().toLowerCase() : '';
  const rawDelivery = typeof obj.delivery === 'string' ? obj.delivery.trim().toLowerCase() : '';
  const rawPace = typeof obj.pace === 'string' ? obj.pace.trim().toLowerCase() : '';
  const resolvedEmotion = resolveAliasedValue(
    rawEmotion,
    EMOTION_ALIASES,
    EMOTION_KEYWORD_RULES,
    'neutral',
  );
  const resolvedDelivery = resolveAliasedValue(
    rawDelivery,
    DELIVERY_ALIASES,
    DELIVERY_KEYWORD_RULES,
    'natural',
  );
  const resolvedPace = resolveAliasedValue(rawPace, PACE_ALIASES, [], 'normal');

  const rawIntensity =
    typeof obj.intensity === 'number'
      ? obj.intensity
      : typeof obj.intensity === 'string'
        ? Number.parseFloat(obj.intensity)
        : DEFAULT_EMOTION_ANALYSIS.intensity;

  const scaledIntensity =
    Number.isFinite(rawIntensity) && rawIntensity > 1 && rawIntensity <= 10
      ? rawIntensity / 10
      : rawIntensity;

  const clampedIntensity = Number.isFinite(scaledIntensity)
    ? Math.min(1, Math.max(0, scaledIntensity))
    : DEFAULT_EMOTION_ANALYSIS.intensity;

  const parsePauseFlag = (val: unknown): boolean => {
    if (typeof val === 'boolean') return val;
    if (typeof val === 'number') return val > 0;
    if (typeof val === 'string') {
      const s = val.trim().toLowerCase();
      return s !== '' && s !== 'false' && s !== 'none' && s !== '0' && s !== 'no';
    }
    return false;
  };

  const parseStringArray = (val: unknown, maxItems: number, maxLen: number): string[] => {
    if (!Array.isArray(val)) return [];
    return val
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, maxItems)
      .map((item) => item.trim().slice(0, maxLen));
  };

  const rawSceneType = typeof obj.scene_type === 'string' ? obj.scene_type.trim().toLowerCase() : '';
  const sceneType = (SCENE_TYPES as readonly string[]).includes(rawSceneType)
    ? (rawSceneType as SceneType)
    : Boolean(obj.is_dialogue)
      ? 'dialogue'
      : 'narration';

  const rawTension =
    typeof obj.tension_progression === 'string'
      ? obj.tension_progression.trim().toLowerCase()
      : '';
  const tensionProgression = (TENSION_PROGRESSIONS as readonly string[]).includes(rawTension)
    ? (rawTension as TensionProgression)
    : 'steady';

  const rawConfidence =
    typeof obj.confidence === 'number'
      ? obj.confidence
      : typeof obj.confidence === 'string'
        ? Number.parseFloat(obj.confidence)
        : 0.75;
  const clampedConfidence = Number.isFinite(rawConfidence)
    ? Math.min(1, Math.max(0, rawConfidence))
    : 0.75;

  return {
    emotion: resolvedEmotion,
    intensity: clampedIntensity,
    delivery: resolvedDelivery,
    pace: resolvedPace,
    pause_before: parsePauseFlag(obj.pause_before),
    pause_after: parsePauseFlag(obj.pause_after),
    is_dialogue: Boolean(obj.is_dialogue),
    dialogue_continuation: parsePauseFlag(obj.dialogue_continuation),
    speaker:
      typeof obj.speaker === 'string' && obj.speaker.trim().length > 0
        ? obj.speaker.trim().slice(0, 120)
        : null,
    narrative_tone:
      typeof obj.narrative_tone === 'string' && obj.narrative_tone.trim().length > 0
        ? obj.narrative_tone.trim().slice(0, 80)
        : resolvedEmotion,
    scene_type: sceneType,
    character_references: parseStringArray(obj.character_references, 10, 80),
    significant_events: parseStringArray(obj.significant_events, 5, 180),
    tension_progression: tensionProgression,
    emotional_transition:
      typeof obj.emotional_transition === 'string'
        ? obj.emotional_transition.trim().slice(0, 240)
        : '',
    confidence: clampedConfidence,
    analysis_version: EMOTION_ANALYSIS_VERSION,
    context_summary:
      typeof obj.context_summary === 'string' ? obj.context_summary.trim().slice(0, 500) : '',
    continuity_notes:
      typeof obj.continuity_notes === 'string' ? obj.continuity_notes.trim().slice(0, 500) : '',
    ...(obj.living_narrator_hints &&
    typeof obj.living_narrator_hints === 'object' &&
    !Array.isArray(obj.living_narrator_hints)
      ? { living_narrator_hints: obj.living_narrator_hints }
      : {}),
  };
}

/**
 * Safely parses a single-segment emotion analysis JSON response from Sarvam 105B.
 * Never throws; returns DEFAULT_EMOTION_ANALYSIS when output is malformed.
 */
export function parseEmotionAnalysisResponse(raw: string): {
  analysis: EmotionAnalysis;
  valid: boolean;
} {
  try {
    const jsonText = extractJsonSlice(raw);
    const parsed = JSON.parse(jsonText) as unknown;
    const target = Array.isArray(parsed) ? parsed[0] : parsed;
    const normalized = normalizeCandidate(target);
    if (!normalized) {
      return { analysis: { ...DEFAULT_EMOTION_ANALYSIS }, valid: false };
    }
    const result = emotionAnalysisSchema.safeParse(normalized);
    if (!result.success) {
      return { analysis: { ...DEFAULT_EMOTION_ANALYSIS }, valid: false };
    }
    return { analysis: result.data, valid: true };
  } catch {
    return { analysis: { ...DEFAULT_EMOTION_ANALYSIS }, valid: false };
  }
}

/**
 * Safely parses a batch emotion analysis JSON response (either `{ segments: [...] }` or `[...]`)
 * into an array aligned with `expectedCount` segments.
 */
export function parseBatchEmotionAnalysisResponse(
  raw: string,
  expectedCount: number,
): {
  analyses: EmotionAnalysis[];
  validCount: number;
} {
  const fallbackList = () =>
    Array.from({ length: expectedCount }, () => ({ ...DEFAULT_EMOTION_ANALYSIS }));

  const cleaned = stripCodeFences(raw);
  let items: unknown[] = [];

  try {
    const jsonText = extractJsonSlice(raw);
    const parsed = JSON.parse(jsonText) as unknown;

    if (Array.isArray(parsed)) {
      items = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const record = parsed as Record<string, unknown>;
      const arrayCandidate =
        record.segments ??
        record.analyses ??
        record.items ??
        record.results ??
        record.passages ??
        record.data;
      if (Array.isArray(arrayCandidate)) {
        items = arrayCandidate;
      } else if (expectedCount === 1) {
        items = [parsed];
      } else {
        return { analyses: fallbackList(), validCount: 0 };
      }
    } else {
      return { analyses: fallbackList(), validCount: 0 };
    }
  } catch {
    items = recoverTruncatedObjectArray(cleaned);
    if (items.length === 0) {
      return { analyses: fallbackList(), validCount: 0 };
    }
  }

  let validCount = 0;
  const analyses: EmotionAnalysis[] = [];
  for (let i = 0; i < expectedCount; i += 1) {
    const normalized = normalizeCandidate(items[i]);
    if (!normalized) {
      analyses.push({ ...DEFAULT_EMOTION_ANALYSIS });
      continue;
    }
    const validated = emotionAnalysisSchema.safeParse(normalized);
    if (validated.success) {
      analyses.push(validated.data);
      validCount += 1;
    } else {
      analyses.push({ ...DEFAULT_EMOTION_ANALYSIS });
    }
  }

  return { analyses, validCount };
}
