# Reamora — Phase 3: Ask Your Narrator Architecture

**Status:** Implemented & Verified (mocked provider tests; live Sarvam calls preserved behind `SARVAM_API_KEY`)

---

## 1. Overview

**Ask Your Narrator** extends Reamora's audiobook player with a lightweight, spoiler-safe `Pause -> Ask -> Understand -> Resume` workflow. Readers can pause narration at any point, ask a question by typing or speaking, hear the answer spoken in the **same active audiobook narrator voice**, and resume from the exact paused position.

---

## 2. Core User Flow & Playback State Machine

1. **Pause & Snapshot (`BookPlayerView.tsx` + `useBookNarration.ts`):**
   - Triggered via the **Ask Narrator** button in the floating player bar or **`Alt+A`** keyboard shortcut.
   - Calls `pauseAtCurrentPosition()`, returning a `PlaybackSnapshot`:
     - `wasPlaying: boolean`
     - `segmentIndex: number`
     - `offsetSeconds: number`
     - `narratorId: string`
   - Pauses any active audiobook or clarify-aloud `<audio>` element without losing segment or offset progress.
2. **Ask (Text or Saaras Voice Input):**
   - Users can type a question, select a quick-question chip, or click the microphone button.
   - Microphone recording uses `MediaRecorder` and uploads to `POST /api/v1/speech/transcribe` (Sarvam Saaras `saaras:v4`).
   - Transcribed text is placed into the editable `questionDraft` input and **never auto-submitted**, letting the reader review or edit before sending.
   - Handles microphone permission denial, empty recordings, and cancellation cleanly.
3. **Understand (`sarvam-105b` + `pgvector` RAG + Spoiler Shield):**
   - Calls `CompanionService` via `POST /api/v1/companion/conversations/:conversationId/messages/stream` with `interactionMode: "NARRATOR_ASK"` and optional `chattinessLevel`.
   - Server-side `resolveReadingBoundary()` and SQL `segmentIndex <= permittedMaxSegmentIndex` enforce spoiler protection before retrieval and LLM prompting.
   - `NARRATOR_ASK` uses a concise, spoken-friendly narrator prompt directive (2–4 sentences, natural aloud pacing, no markdown lists).
   - Manual questions remain enabled even when `chattinessLevel === "NONE"` or `companionMode === "SILENT"`.
4. **Listen in Same Narrator Voice (`bulbul:v4-flash`):**
   - By default, answers can be spoken aloud via `services.tts.synthesizeSpeech` (`POST /api/v1/tts/speak`) using the active `narratorId`.
   - `onBeforePlayAnswer()` guarantees the main audiobook `<audio>` element is paused before answer playback begins so audio never overlaps.
   - Supports **Play / Pause / Replay / Stop** per exchange; if TTS fails, the written answer remains visible with an error notice.
5. **Resume (`resumeFromSnapshot`):**
   - Clicking **Resume Narration** restores exact `segmentIndex`, seeks to `offsetSeconds` (via `pendingRestoreOffsetRef` or immediate `currentTime`), and resumes playback only if `wasPlaying` was true.
   - Clicking **Keep Paused** or pressing **`Escape`** closes the panel while leaving playback paused.

---

## 3. Keyboard Shortcuts (`BookPlayerView.tsx`)

- **`Space`**: Toggle audiobook play/pause (ignored when typing in `input`, `textarea`, `select`, `contentEditable`, or when a panel/dialog is open).
- **`Alt+A`**: Open/close Ask Your Narrator (captures playback snapshot on open).
- **`Escape`**: Close Ask Your Narrator (keeps playback paused) or exit fullscreen reading mode.

---

## 4. Files Added & Modified

- **Backend:**
  - `apps/api/src/companion/companion.schemas.ts` — `interactionMode` (`COMPANION` | `NARRATOR_ASK`) and `chattinessLevel` (`NONE` | `MEDIUM` | `MORE`)
  - `apps/api/src/companion/companion.service.ts` — concise spoken-friendly `NARRATOR_ASK` system prompt instructions while preserving `resolveReadingBoundary()` and `pgvector` filtering
  - `apps/api/src/companion/companion.service.spec.ts` — unit tests for `NARRATOR_ASK`, spoiler shield enforcement, and `chattinessLevel: 'NONE'`
- **Frontend:**
  - `apps/web/src/services/rest/companion.rest.ts` — `interactionMode`, `chattinessLevel`, and `transcribeSpeech()` (`POST /speech/transcribe`)
  - `apps/web/src/features/player/hooks/use-book-narration.ts` — `PlaybackSnapshot`, `pauseAtCurrentPosition()`, `resumeFromSnapshot()`
  - `apps/web/src/features/player/hooks/use-ask-narrator.ts` — session exchanges, Saaras mic recording/transcription, `NARRATOR_ASK` streaming, Bulbul answer playback
  - `apps/web/src/features/player/components/AskYourNarratorPanel.tsx` — lightweight floating drawer UI
  - `apps/web/src/features/player/components/BookPlayerView.tsx` — integration, snapshot state, and keyboard shortcuts
  - `apps/web/src/features/player/components/ask-your-narrator.spec.tsx` — frontend unit tests

---

## 5. Known Limitations

- Living Narrator (`chattiness` / ambient reactions from earlier design plans) is not yet implemented; `chattinessLevel` is accepted by the companion schema so Ask Your Narrator remains forward-compatible and always allows manual questions.
- Voice input relies on browser `MediaRecorder` support and authenticated access to `POST /api/v1/speech/transcribe`.
