# Reamora — Phase 1: Emotion-Aware Narration Engine

## 1. Existing Narration Architecture (Baseline Audit)

Before Phase 1 changes, the narration pipeline operated as a direct text-to-speech pass:

```
Book PDF → TextSegment (PostgreSQL) → NarrationService.generateSegmentNarration()
  → BulbulService.synthesizeSpeech(text, speaker, pace=userSpeed)
  → Supabase Storage (private/users/{userId}/audio/{bookId}/{audioId}.mp3)
  → AudioSegment (PostgreSQL) + CacheService (720s signed URL TTL)
  → BookPlayerBar / useBookNarration (<audio> playback)
```

### Baseline Findings
1. **No expressive prosody controls:** `NarrationService` only passed `pace` (user playback speed) to `BulbulService.synthesizeSpeech()`. `pitch`, `loudness`, `temperature`, and `enable_preprocessing` were omitted, causing Bulbul v4 (`bulbul:v4-flash`) to use flat defaults (`temperature=0.6`, `pitch=0.0`, `loudness=1.0`, `pace=1.0`) for every scene.
2. **No narrative context:** `SarvamLlmService` (`sarvam-105b`) was injected into `NarrationService` only for `explainSegmentForListening()`, never for narration delivery analysis.
3. **Limited narrator catalogue:** `narrators.seed.ts` seeded only 6 personas, 4 of which used non-storytelling Bulbul voices (`simran_en_customer`, `shubh_enhi_ads`, `shubh_enhi_banking`, `ishita_hi_devotional`).

---

## 2. Emotion Analysis Architecture

Phase 1 introduces `EmotionAnalysisService` (`apps/api/src/narration/emotion-analysis.service.ts`), powered by **Sarvam 105B** (`sarvam-105b` with `reasoning_effort: "none"` and `temperature: 0.2`).

```
TextSegment + Surrounding Window ([idx-2 .. idx+4])
  → EmotionAnalysisService (Cache lookup → Batched Sarvam 105B if uncached)
  → Zod Schema Validation & Normalization (fallback to neutral on error/timeout)
  → mapEmotionToBulbulDelivery() (identity-preserving acoustic deltas + pause cues)
  → BulbulService.synthesizeSpeech(bulbul:v4-flash)
  → Supabase Storage + AudioSegment
```

### Key Design Principles
- **Context-aware interpretation:** Up to 2 preceding segments and 1 following segment are included in the prompt, along with the previous segment's cached emotional state for continuity.
- **No over-dramatization:** The system prompt explicitly instructs Sarvam 105B to classify ordinary descriptive or transitional prose as `neutral` with `natural` delivery and low intensity (`0.2–0.35`).
- **Non-blocking fallback:** Any LLM timeout, network error, missing API key, or malformed JSON falls back to `DEFAULT_EMOTION_ANALYSIS` (`neutral`, `natural`, `normal`) so ordinary narration is never interrupted.
- **Future Living Narrator readiness:** The schema includes an optional `living_narrator_hints` extension field (unused in Phase 1) so Phase 2+ features (such as unsolicited AI reactions gated by user chattiness preferences) can build on the same analysis pass without schema rewrites.

---

## 3. Structured Output Schema

Defined in `apps/api/src/narration/emotion-analysis.schemas.ts` using Zod (`emotionAnalysisSchema`):

```json
{
  "emotion": "suspense",
  "intensity": 0.8,
  "delivery": "controlled",
  "pace": "slow",
  "pause_before": true,
  "pause_after": false,
  "is_dialogue": true,
  "speaker": "character_name",
  "context_summary": "The character suspects someone is following them.",
  "continuity_notes": "Tension has been increasing over the previous passage."
}
```

### Validation & Malformed JSON Handling
- Strips Markdown code fences (` ```json ... ``` `) and extracts the JSON object/array slice.
- Normalizes common LLM synonyms (e.g. `sad` → `sadness`, `tense` → `suspense`, `moderate` → `normal`), 1–10 intensity scales (`8` → `0.8`), and numeric/string pause flags (`0.4` → `true`) before Zod validation.
- Supports both single-object (`parseEmotionAnalysisResponse`) and batch-array (`parseBatchEmotionAnalysisResponse`) responses.

---

## 4. Supported vs. Unsupported Bulbul v4 Controls

Verified live against `POST https://api.sarvam.ai/text-to-speech` with `model: "bulbul:v4-flash"`:

| Parameter | Status on `bulbul:v4-flash` | Accepted Range | Reamora Phase 1 Usage |
|---|---|---|---|
| `speaker` | Supported (200+ `<name>_<lang>_<style>` IDs) | Verified speaker IDs | Preserved from selected `Narrator.providerVoiceId` |
| `language_code` | Supported (11 languages) | BCP-47 (`en-IN`, `hi-IN`, etc.) | `narrator.language \|\| book.language` |
| `pace` | Supported | `0.5` – `2.0` | User speed × emotion-blended multiplier |
| `pitch` | Supported | `-0.5` – `0.5` | Clamped to `[-0.08, +0.08]` to preserve voice identity |
| `loudness` | Supported | `0.1` – `2.5` | Clamped to `[0.85, 1.18]` |
| `temperature` | Supported | `0.01` – `1.0` | `0.42` (suspense/sadness) to `0.82` (excitement) |
| `enable_preprocessing` | Supported | `boolean` | Enabled (`true`) for natural number/text reading |
| `output_audio_codec` | Supported | `mp3`, `wav`, etc. | `mp3` |
| Emotion labels / SSML | **Not supported** | N/A | Translated via `emotion-delivery-mapper.ts` + transient punctuation |

---

## 5. Emotion-to-Bulbul Mapping (`emotion-delivery-mapper.ts`)

| Emotion | Base Pace Delta | Pitch Delta (max ±0.08) | Loudness Delta | Base Temperature | Intended Delivery |
|---|---|---|---|---|---|
| `neutral` | `0.00` | `0.00` | `0.00` | `0.55` | Natural conversational storytelling |
| `happy` | `+0.05` | `+0.05` | `+0.05` | `0.72` | Warm, upbeat |
| `excitement` | `+0.09` | `+0.07` | `+0.10` | `0.82` | Energetic, expressive |
| `sadness` | `-0.10` | `-0.06` | `-0.10` | `0.45` | Slower, softer, restrained |
| `anger` | `+0.03` | `-0.03` | `+0.12` | `0.75` | Emphatic, firmer |
| `fear` | `-0.04` | `+0.04` | `-0.06` | `0.62` | Tense, controlled |
| `suspense` | `-0.11` | `-0.05` | `-0.05` | `0.42` | Deliberate pacing, subtle pause cues |
| `surprise` | `+0.06` | `+0.08` | `+0.08` | `0.80` | Alert, expressive |
| `romance` | `-0.06` | `+0.02` | `-0.07` | `0.68` | Gentle, intimate |
| `humour` | `+0.04` | `+0.04` | `+0.04` | `0.74` | Light, playful |
| `calmness` | `-0.06` | `-0.02` | `-0.05` | `0.46` | Steady, unhurried |

- **Narrator identity preservation:** `speaker` and `language_code` are never swapped per emotion, and `pitch`/`loudness` deltas are tightly bounded so the narrator sounds like the same storyteller throughout the book.
- **Non-destructive text preparation:** `prepareExpressiveText()` adds subtle leading `... ` pause cues only on transient copies sent to Bulbul when `pause_before` is true and `intensity >= 0.5`; `TextSegment.text` in PostgreSQL is never altered.

---

## 6. Narrator Catalogue Expansion

Expanded `DEFAULT_NARRATORS` (`apps/api/src/narrators/narrators.seed.ts`) from **6 to 24 verified `bulbul:v4-flash` narrators**:
- Preserved the original 6 UUIDs (`11110000-0000-4000-8000-000000000001` – `000006`) for backwards compatibility with existing user preferences and cached `AudioSegment` rows.
- Added 18 dedicated storytelling, audiobook, suspense, documentary, late-night, and regional-language voices (`aditi_en_stories`, `shubh_en_audiobook`, `simran_en_narration`, `rustom_en_suspense`, `varun_en_suspense`, `neha_en_latenight`, `girish_en_documentary`, `chandrika_en_stories`, `shubh_en_narration_gentle`, `roopa_hi_narration`, `shubh_hi_stories_dramatic`, `mukul_hi_suspense`, `sanchita_hi_romantic`, `simran_enhi_companion`, `roopa_bn_conversational`, `gokul_ta_narration`, `lavanya_te_narration`, `mrunal_mr_narration`).
- All 24 `providerVoiceId` values were validated against the live `bulbul:v4-flash` API (`missing=0`).
- Updated `NarratorsView.tsx` to map all backend-returned narrators dynamically without redesigning the Explore Narrators UI.

---

## 7. Caching & Performance Strategy

1. **Dual-key emotion cache (`CacheService`, 24h TTL):**
   - Segment key: `narration:emotion:v1:{bookId}:{textSegmentId}`
   - Content hash key: `narration:emotion:hash:v1:{sha256(prev + text + next)}` (prevents re-analyzing identical passages).
2. **Lookahead batching:** When `NarrationService.generateSegmentNarration()` runs on an uncached segment, it loads `[idx-2 .. idx+4]` and analyzes the target + up to 3 lookahead segments in **one** Sarvam 105B call, warming the cache for subsequent segments. `generateBatchNarration()` similarly pre-analyzes the batch before synthesis.
3. **Audio cache reuse:** Completed `AudioSegment` rows in PostgreSQL + Supabase Storage and signed URL cache (`720s`) continue to short-circuit both Sarvam 105B and Bulbul on repeat playback.

---

## 8. Performance & Live Verification Measurements

Measured in controlled live tests against `api.sarvam.ai` (`sarvam-105b` and `bulbul:v4-flash`):

| Operation | Measured Latency | Observed Output |
|---|---|---|
| Sarvam 105B — Passage A (Excited dialogue) | `954 ms` | `happy` (0.75), `energetic`, `brisk`, `is_dialogue: true`, `speaker: "Aarav"` |
| Sarvam 105B — Passage B (Sad bereavement) | `677 ms` | `sadness` (0.75), `somber`, `slow` |
| Sarvam 105B — Passage C (Dark-room suspense) | `509 ms` | `fear` (0.75), `tense`, `slow` |
| Sarvam 105B — Passage D (Neutral description) | `386 ms` | `neutral` (0.25), `natural`, `normal` |
| Sarvam 105B — 3-segment continuity batch | `1373 ms` (~457 ms/seg) | Accusatory fury → resigned sorrow → devastated grief |
| Bulbul v4 Flash — Sad baseline vs. emotion-aware | `1201 ms` vs `1667 ms` | `153,391` bytes (~9.5s) vs `162,586` bytes (~10.5s, slower, softer, breath pause) |
| Bulbul v4 Flash — Suspense baseline vs. emotion-aware | `1204 ms` vs `1178 ms` | `162,168` bytes vs `155,898` bytes |
| Bulbul v4 Flash — Excited baseline vs. emotion-aware | `1301 ms` vs `1301 ms` | `160,914` bytes vs `143,360` bytes |

---

## 9. Automated Testing

Added `apps/api/src/narration/emotion-narration.spec.ts` covering all 14 required scenarios with mocked dependencies:
1. Neutral passage
2. Excited passage
3. Sad passage
4. Suspenseful passage
5. Angry passage
6. Dialogue detection
7. Contextual emotion interpretation
8. Emotion continuity between segments
9. Malformed LLM response handling
10. LLM timeout fallback
11. Bulbul API failure handling
12. Narrator consistency
13. Analysis caching
14. Fallback to ordinary narration

---

## 10. Known Limitations

1. **Segment-level prosody:** Bulbul v4 Flash applies `pace`, `pitch`, `loudness`, and `temperature` per API request (segment-level), not word-by-word SSML tags within a single segment.
2. **Same-speaker dialogue:** To preserve narrator identity, dialogue lines retain the selected narrator's voice rather than switching to a second speaker ID.
3. **Cache persistence:** Emotion analysis is cached in `CacheService` (in-memory / Redis) rather than a new PostgreSQL column, keeping the database schema unchanged in Phase 1.

---

## 11. Phase 2 Extension (Living Narrator)

Phase 2 builds directly on `EmotionAnalysisService` and `mapEmotionToBulbulDelivery()` without duplicating emotion analysis. See [LIVING_NARRATOR_PHASE_2.md](./LIVING_NARRATOR_PHASE_2.md) for the proactive reaction eligibility gate, `NarratorChattiness` (`NONE` / `MEDIUM` / `MORE`) preference, spoiler-bounded reaction generation, and reaction audio playback lifecycle.
