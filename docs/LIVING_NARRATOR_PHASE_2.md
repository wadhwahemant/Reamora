# Reamora — Phase 2: Living Narrator (Proactive Contextual Reactions)

## 1. Architecture Overview

Phase 2 evolves Reamora's selected narrator into an intelligent reading companion that shares brief, spoiler-safe spoken reactions to meaningful story moments while preserving the original book text and narration pipeline.

```
Segment Playback Ends (useBookNarration.handleSegmentEnded)
  → Check UserPreference.narratorChattiness (NONE | MEDIUM | MORE)
  → POST /api/v1/books/:bookId/reactions/evaluate
     ├─ NONE → Immediate return { eligible: false } (0 LLM / 0 TTS calls)
     ├─ Duplicate / Skip Cache / Cooldown Check
     ├─ Reuse Phase 1 EmotionAnalysisService (cached segment emotion & intensity)
     ├─ Pre-filter ordinary neutral passages & mid-dialogue interruptions
     ├─ CompanionService.resolveReadingBoundary() (strict SQL-level spoiler bound)
     ├─ Sarvam 105B (sarvam-105b) → Validated ReactionDecision JSON
     └─ Bulbul v4 Flash (bulbul:v4-flash) + Phase 1 emotion-delivery-mapper
  → Store MP3 separately in Supabase Storage + NarratorReaction (PostgreSQL)
  → Play reaction audio on dedicated <audio> ref → Resume next book segment
```

---

## 2. Narrator Personality Consistency

- **Voice vs. Personality:** Bulbul (`bulbul:v4-flash`) controls how the narrator sounds using the exact `Narrator.providerVoiceId` and `Narrator.language` selected by the user; Sarvam 105B (`sarvam-105b`, `reasoning_effort: "none"`) controls what the narrator says using `Narrator.name`, `Narrator.description`, `UserPreference.companionPersonality`, and the authenticated user's `User.displayName` (never hardcoded).
- **Conversational Continuity:** Up to 3 recent `NarratorReaction` records for `(userId, bookId)` are passed into the prompt so the narrator avoids repeating phrasing while staying grounded in the story.

---

## 3. Reaction Eligibility & Chattiness Controls

Configured via `NarratorChattiness` (`NONE | MEDIUM | MORE`, persisted in `user_preferences.narrator_chattiness`, default `MEDIUM`) and exposed in **Reader Settings (`AppearanceStudioDialog`) → AI Chattiness**:

| Setting | Minimum Emotion Intensity | Minimum Model Importance | Minimum Segment Gap | Behavior |
|---|---|---|---|---|
| `NONE` | N/A | N/A | N/A | Zero unsolicited reactions, zero reaction LLM/TTS calls |
| `MEDIUM` | `0.62` | `0.72` | `5` segments | Occasional brief reactions for major twists, betrayals, or emotional peaks |
| `MORE` | `0.44` | `0.50` | `2` segments | More frequent conversational observations while protecting dialogue |

- **Dialogue Protection:** Passages marked `is_dialogue: true` without `pause_after: true` are skipped unless `intensity >= 0.85`.
- **No Duplicate Reactions:** Enforced via `@@unique([userId, textSegmentId, narratorId])` on `narrator_reactions` and 1-hour skip caching (`living-narrator:skip:v1:*`).

---

## 4. Strict Spoiler Protection

1. `LivingNarratorService` calls `CompanionService.resolveReadingBoundary({ userId, bookId, conversationSpoilerPermission: false, requestedSegmentId })` before returning cached reactions or generating new ones.
2. Segments beyond `permittedMaxSegmentIndex` return `{ eligible: false, reason: 'BEYOND_READING_BOUNDARY' }`.
3. Context queries strictly cap `segmentIndex <= Math.min(boundary.permittedMaxSegmentIndex, targetSegment.segmentIndex)`.

---

## 5. Bulbul Reaction Audio & Playback Lifecycle

- Reactions reuse `mapEmotionToBulbulDelivery()` from Phase 1 (`apps/api/src/narration/emotion-delivery-mapper.ts`) so excited, surprised, or somber reactions match the narrator's expressive delivery without changing `speaker`.
- Audio is stored separately under `private/users/{userId}/audio/{bookId}/reaction-{id}.mp3` and never mutates `TextSegment` or `AudioSegment`.
- `useBookNarration` (`apps/web/src/features/player/hooks/use-book-narration.ts`) plays reactions on a dedicated `<audio ref={reactionAudioRef}>` element, exposing **Play/Pause**, **Replay**, and **Skip Reaction** controls in `BookPlayerView.tsx`. Any failure in evaluation or playback falls back immediately to the next book segment.

---

## 6. Database Changes

- Added `enum NarratorChattiness { NONE, MEDIUM, MORE }` and `UserPreference.narratorChattiness` (`@default(MEDIUM)`).
- Added `model NarratorReaction` (`narrator_reactions`) with migration `apps/api/prisma/migrations/20261226120000_add_living_narrator_phase2/migration.sql`.

---

## 7. Performance, Cost & Known Limitations

- **Zero overhead in `NONE` mode and ordinary prose:** `NONE` exits before any DB reaction/LLM call; ordinary neutral segments are filtered out using Phase 1's cached `EmotionAnalysis` without invoking Sarvam 105B a second time.
- **Automated Verification:** Covered by `apps/api/src/narration/living-narrator.spec.ts` (7 tests) and `apps/web/src/features/player/components/living-narrator.spec.tsx` (3 tests) using mocked Sarvam 105B and Bulbul responses.
- **Known Limitations:** Live latency, token consumption, and cache hit rates under full multi-chapter playback require running against a live database after applying migration `20261226120000_add_living_narrator_phase2` and live `SARVAM_API_KEY`.
