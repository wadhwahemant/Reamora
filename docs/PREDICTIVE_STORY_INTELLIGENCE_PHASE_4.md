# Reamora — Phase 4: Predictive Story Intelligence Architecture

**Status:** Implemented & Verified (mocked provider tests; live Sarvam calls preserved behind `SARVAM_API_KEY`)

---

## 1. Overview

Phase 4 (**Predictive Story Intelligence**) enables Reamora to anticipate upcoming narrative flow 1–2 segments ahead of the reader's active playback position, maintain emotional and dialogue continuity across segment boundaries, and pre-generate upcoming Bulbul narration audio in the background without ever blocking current playback or leaking future story events to reader-facing AI features.

---

## 2. Predictive Analysis Flow (`EmotionAnalysisService`)

Built directly on Phase 1's `EmotionAnalysisService` (`apps/api/src/narration/emotion-analysis.service.ts`) rather than creating a second independent service:

- **`analyzeUpcomingWindow(request)`**:
  - Analyses a configurable lookahead window (`lookaheadWindow`, clamped 1–3, default 2) of segments immediately following `currentSegmentId`.
  - Passes up to 2 preceding segments (`previousSegments`) and the previous segment's cached emotional & dialogue state (`emotion`, `intensity`, `delivery`, `is_dialogue`, `speaker`) to Sarvam 105B.
  - Validates structured output via `emotionAnalysisSchema` (`apps/api/src/narration/emotion-analysis.schemas.ts`), including Phase 4 fields:
    - `narrative_tone`, `scene_type` (`narration | dialogue | action | introspection | exposition | transition`), `dialogue_continuation`, `character_references`, `significant_events`, `tension_progression` (`steady | rising | falling | climax | resolution`), `emotional_transition`, `confidence`, and `analysis_version` (`v2`).
  - Never asks the LLM to rewrite book content or summarize every segment.
  - **Dialogue & Speaker Continuity**: When `dialogue_continuation` and `is_dialogue` are true and no new speaker is named, `applyContinuityPostProcessing` preserves the reliable previous speaker; when uncertain, `speaker` remains `null` (neutral narration) rather than inventing a speaker.
  - **Text Priority**: Actual passage text always takes priority over prior emotional state; invalid JSON or LLM failures fall back safely to `DEFAULT_EMOTION_ANALYSIS`.

---

## 3. Background Audio Generation & Playback (`PredictiveNarrationService` + `useBookNarration`)

- **Backend Endpoints (`NarrationController`)**:
  - `POST /api/v1/books/:bookId/narration/predictive/prepare` — validates book/segment ownership, checks `userId` preferences, schedules non-blocking background lookahead analysis + optional audio pre-generation (`pregenerateCount`, default 1, max 2), and returns immediately (`202 Accepted`).
  - `POST /api/v1/books/:bookId/narration/predictive/cancel` — aborts in-flight jobs for `(userId, bookId)` and increments the session `epoch`.
  - `GET /api/v1/books/:bookId/narration/predictive/metrics` — returns observability metrics.
- **Non-Blocking Frontend Playback (`useBookNarration.ts`)**:
  - Current segment playback (`audio.play()`) starts immediately without waiting for predictive analysis.
  - Once `audio.play()` succeeds, `triggerPredictiveLookahead` and `prefetchSegmentAt` run in the background.
  - If background pre-generation fails or is not ready when the user advances, normal on-demand `generateSegmentNarration` runs seamlessly.

---

## 4. Cache, Invalidation & Job Cancellation

- **Emotion Analysis Cache (`CacheService` — L1 memory + optional Redis)**:
  - `narration:emotion:v2:<bookId>:<textSegmentId>`
  - `narration:emotion:hash:v2:<sha256>`
- **Audio & Delivery Signature Cache (`NarrationService`)**:
  - Fast URL key: `narration:url:v2:<userId>:<textSegmentId>:<narratorId>:<model>:<language>:<speedKey>:v2`
  - Delivery signature key: `narration:sig:v2:<textSegmentId>:<narratorId>:<model>` (`<language>:<speedKey>:v2`). Incompatible language or speed requests bypass stale audio and regenerate.
- **Frontend Local Cache (`useBookNarration.ts`)**:
  - Keyed by `${segmentId}:${narrator.dbId}:${narrator.languageCode}:${speed.toFixed(2)}`.
- **Job Deduplication & Cancellation (`PredictiveNarrationService`)**:
  - In-flight jobs are deduplicated via `inFlightJobs` map keyed by `(userId, bookId, segmentId, narratorId, model, language, speedKey)`.
  - Stale jobs are aborted and epoch-invalidated automatically on:
    - Non-adjacent segment/chapter jumps (`|newIndex - prevIndex| > 2`)
    - Narrator, language, or speed changes
    - Switching to another book (`cancelOtherBooks`) or unmounting the player

---

## 5. Strict Spoiler Separation & Living Narrator Rules

- **Strict Isolation**: Predictive analysis is stored only in `narration:emotion:v2:*` and `narration:predictive:*` keys. `CompanionService` (`Ask Your Narrator` & `Story Companion`) never reads predictive cache keys and continues to enforce `resolveReadingBoundary()` + SQL `segmentIndex <= permittedMaxSegmentIndex` before retrieval.
- **Living Narrator (`LivingNarratorService`)**: Continues to enforce `CHATTINESS_POLICIES` (`NONE`, `MEDIUM`, `MORE`), segment cooldowns, and `resolveReadingBoundary()` (`BEYOND_READING_BOUNDARY`), never triggering reactions before the reader reaches the permitted segment.

---

## 6. Observability Metrics (`PredictiveNarrationService.getMetrics()`)

Tracks:
- `analysisRequests`, `analysisCacheHits`, `analysisCacheMisses`
- `audioPregenRequests`, `audioCacheHits`, `audioCacheMisses`, `audioPregenFailures`
- `cancelledJobs`, `duplicateJobsPrevented`, `estimatedTimeSavedMs`, `activeJobs`

No full book passages, private user data, or API secrets are logged.

---

## 7. Known Limitations

- In-memory `sessions` and `inFlightJobs` maps in `PredictiveNarrationService` are per-API-process; in a multi-instance deployment without sticky sessions, a dedicated job queue (e.g., BullMQ on Redis) would be needed to cancel jobs across processes.
- **Backend Restarts:** Because `sessions`, `inFlightJobs`, and observability `metrics` counters are held in process memory, a backend restart resets active job tracking and metrics counters to `0` and drops any in-flight background tasks. Already-completed `AudioSegment` rows in PostgreSQL/Supabase Storage (and Redis-cached emotion/URL entries when `REDIS_URL` is configured) persist across restarts, and the next playback event seamlessly re-schedules lookahead or falls back to on-demand generation.
- `AudioSegment` in PostgreSQL is uniquely keyed by `(textSegmentId, narratorId, model)`; switching language/speed for the same narrator+model overwrites the stored `audioStorageKey` for that row after signature mismatch detection.
