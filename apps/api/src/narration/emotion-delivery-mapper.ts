import { BULBUL_MAX_CHARS } from '../sarvam/sarvam.types.js';
import type { EmotionAnalysis, NarrationEmotion, NarrationPace } from './emotion-analysis.schemas.js';

export interface BulbulDeliveryParams {
  pace: number;
  pitch: number;
  loudness: number;
  temperature: number;
  enablePreprocessing: boolean;
  preparedText: string;
}

interface EmotionProfile {
  /** Base pace multiplier relative to 1.0 before intensity & user speed */
  paceDelta: number;
  /** Subtle pitch shift within [-0.08, +0.08] to preserve narrator voice identity */
  pitchDelta: number;
  /** Subtle loudness multiplier within [0.86, 1.16] */
  loudnessDelta: number;
  /** Bulbul expressiveness temperature [0.01, 1.0] */
  temperature: number;
}

/**
 * Maps narrative emotions to subtle, identity-preserving Bulbul v4 acoustic controls.
 * Deltas are intentionally conservative so the same narrator sounds expressive
 * without morphing into a different voice.
 */
const EMOTION_PROFILES: Record<NarrationEmotion, EmotionProfile> = {
  neutral: {
    paceDelta: 0.0,
    pitchDelta: 0.0,
    loudnessDelta: 0.0,
    temperature: 0.55,
  },
  happy: {
    paceDelta: 0.07,
    pitchDelta: 0.12,
    loudnessDelta: 0.14,
    temperature: 0.78,
  },
  excitement: {
    paceDelta: 0.12,
    pitchDelta: 0.16,
    loudnessDelta: 0.24,
    temperature: 0.88,
  },
  sadness: {
    paceDelta: -0.14,
    pitchDelta: -0.18,
    loudnessDelta: -0.22,
    temperature: 0.65,
  },
  anger: {
    paceDelta: 0.06,
    pitchDelta: 0.12,
    loudnessDelta: 0.3,
    temperature: 0.86,
  },
  fear: {
    paceDelta: -0.08,
    pitchDelta: 0.1,
    loudnessDelta: -0.16,
    temperature: 0.72,
  },
  suspense: {
    paceDelta: -0.15,
    pitchDelta: -0.14,
    loudnessDelta: -0.18,
    temperature: 0.42,
  },
  surprise: {
    paceDelta: 0.09,
    pitchDelta: 0.18,
    loudnessDelta: 0.2,
    temperature: 0.86,
  },
  romance: {
    paceDelta: -0.1,
    pitchDelta: -0.06,
    loudnessDelta: -0.16,
    temperature: 0.7,
  },
  humour: {
    paceDelta: 0.06,
    pitchDelta: 0.1,
    loudnessDelta: 0.1,
    temperature: 0.8,
  },
  calmness: {
    paceDelta: -0.09,
    pitchDelta: -0.06,
    loudnessDelta: -0.12,
    temperature: 0.5,
  },
};

const PACE_TAG_MULTIPLIERS: Record<NarrationPace, number> = {
  very_slow: 0.82,
  slow: 0.9,
  normal: 1.0,
  brisk: 1.08,
  fast: 1.15,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Prepares a transient copy of the text for Bulbul synthesis without ever
 * mutating the stored book segment. Adds subtle prosodic pause punctuation
 * only when the emotion analysis indicates a dramatic beat.
 */
export function prepareExpressiveText(rawText: string, analysis: EmotionAnalysis): string {
  let text = rawText.trim();
  if (!text) return '';

  // Clean Project Gutenberg underscore italics (_word_) and double-dash pauses
  // without altering the author's wording or meaningful punctuation.
  text = text
    .replace(/(^|\s)_([^_\n]{1,80})_(?=\s|[.,;:!?'"”’]|$)/g, '$1$2')
    .replace(/--+/g, '—')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([;:])(?=[A-Za-z0-9])/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();

  // For suspense or restrained sadness with pause_before, a brief leading ellipsis
  // encourages Bulbul to take a natural breath before speaking.
  if (
    analysis.pause_before &&
    analysis.intensity >= 0.5 &&
    !text.startsWith('...') &&
    !text.startsWith('—')
  ) {
    text = `... ${text}`;
  }

  // Ensure a clean trailing pause when pause_after is requested and text doesn't
  // already end with strong terminal punctuation.
  if (analysis.pause_after && !/[.!?…—]$/.test(text)) {
    text = `${text}.`;
  }

  if (text.length > BULBUL_MAX_CHARS) {
    return text.slice(0, BULBUL_MAX_CHARS);
  }

  return text;
}

/**
 * Translates structured EmotionAnalysis + user's base speed into documented
 * Bulbul v4 parameters while preserving narrator voice identity.
 */
export function mapEmotionToBulbulDelivery(
  rawText: string,
  analysis: EmotionAnalysis,
  userBaseSpeed = 1.0,
): BulbulDeliveryParams {
  const profile = EMOTION_PROFILES[analysis.emotion] ?? EMOTION_PROFILES.neutral;

  // Scale emotional modulation by intensity (0..1); neutral uses minimal modulation.
  const effectiveIntensity =
    analysis.emotion === 'neutral' ? 0.25 : clamp(analysis.intensity, 0.15, 1.0);

  // Combine emotion pace delta with explicit pace tag so expressive pacing isn't halved.
  const paceTagMult = PACE_TAG_MULTIPLIERS[analysis.pace] ?? 1.0;
  const emotionPaceMult = 1.0 + profile.paceDelta * effectiveIntensity;
  const blendedEmotionPace = emotionPaceMult * (0.65 + 0.35 * paceTagMult);

  // Dialogue gets a boost in expressiveness/temperature while keeping narrator identity.
  const dialogueTempBoost = analysis.is_dialogue ? 0.06 : 0;

  // Controlled deliveries stay steady; dramatic/energetic/tense deliveries increase expressiveness.
  const deliveryTempAdjust =
    analysis.delivery === 'controlled' || analysis.delivery === 'restrained'
      ? -0.05
      : analysis.delivery === 'energetic' || analysis.delivery === 'dramatic'
        ? 0.06
        : 0;

  const finalPace = roundTo(clamp(userBaseSpeed * blendedEmotionPace, 0.5, 2.0), 2);
  const finalPitch = roundTo(
    clamp(profile.pitchDelta * effectiveIntensity, -0.24, 0.22),
    2,
  );
  const finalLoudness = roundTo(
    clamp(1.0 + profile.loudnessDelta * effectiveIntensity, 0.72, 1.38),
    2,
  );
  const finalTemperature = roundTo(
    clamp(
      profile.temperature + dialogueTempBoost + deliveryTempAdjust,
      0.01,
      1.0,
    ),
    2,
  );

  return {
    pace: finalPace,
    pitch: finalPitch,
    loudness: finalLoudness,
    temperature: finalTemperature,
    enablePreprocessing: true,
    preparedText: prepareExpressiveText(rawText, analysis),
  };
}
