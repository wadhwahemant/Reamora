# Reamora — Hackathon Score Analysis & Improvement Strategy

**Audit Date:** 2026-12-26  
**Baseline Score:** **34 / 50**  
**Target Score:** **45+ / 50**  
**Perspective:** Independent hackathon evaluator auditing the live repository (`apps/web`, `apps/api`, `apps/api/prisma`, `docs/`, `README.md`) without assuming mocked unit tests equal working production flows.

---

## 1. Honest Estimated Score Breakdown

| Category | Estimated score | Potential score | Evidence | Missing points |
|---|---:|---:|---|---|
| **Does it work?** | **5/10** | 10 | Core code for Auth, Reader, Bulbul TTS, Emotion Analysis, Ask Your Narrator, and SQL Spoiler Shield is implemented and unit-tested (111 API tests, 81 Web tests pass with mocks). **However**, migration `20261226223000_add_admin_public_catalogue` is unapplied on the live DB, breaking `GET /books`, `POST /books/upload`, `/catalogue/*`, `/progress`, and `buildReadableBookWhere` with Prisma `P2022`/`P2021`. Also: no live deployment URL, audio cache key mismatch in `useBookNarration.ts`, and `VoiceService` rejects catalogue books. | **-5 pts:** Live DB schema out of sync (app-breaking on upload/library/catalogue); no hosted deployment; `AudioPlayer` / cache key bugs; voice Q&A fails on catalogue books. |
| **Sarvam depth** | **8/10** | 10 | Real HTTP integrations (`SarvamHttpService`) across **5 chained services**: Document AI (`/doc-ai/v1/job/parse`) → EmbeddingGemma 2 (`pgvector`); Sarvam 105B (`EmotionAnalysisService`) → `mapEmotionToBulbulDelivery` (`pace`, `pitch`, `loudness`, `temperature`, pause punctuation) → Bulbul v4 Flash; Saaras v4 STT → EmbeddingGemma 2 → SQL-bounded `pgvector` → Sarvam 105B → Bulbul v4 Flash in the same narrator voice. | **-2 pts:** Emotion modulation, Living Narrator (`activeReaction.emotion`), and Predictive Story Intelligence are **invisible in the UI** (`BookPlayerView.tsx` never renders emotion/prosody or lookahead status); unused/disconnected side modules (`Mayura`, `Prism`, `VoiceAgents`) add noise without user-facing depth. |
| **Usefulness** | **7/10** | 10 | Solves a genuine reading problem: turns PDFs/EPUBs/TXTs into expressive audiobooks with 24 `en-IN`/Indian-language voices (`hi-IN`, `bn-IN`, `ta-IN`, `te-IN`, `mr-IN`) and a **spoiler-safe** Q&A companion. | **-3 pts:** Value proposition is diluted on `/home` by `VoiceModePromoCard` (SaaS INR pricing `₹200/₹500/₹2,000` + dev gate); global `AudioPlayer` starts at segment 0 instead of resuming; `totalChapters` (`1`) and `durationSeconds` (`3600`) are hardcoded on book cards; no bookmarks. |
| **Originality** | **8/10** | 10 | Strong, cohesive differentiation: (1) SQL-enforced Spoiler Shield (`segment_index <= permittedMaxSegmentIndex` before `LIMIT`), (2) same-narrator voice continuity (pause at exact second → voice/text Q&A in the same Bulbul voice → resume), (3) emotion-aware prosody + Living Narrator (`AI Chattiness`), and (4) Predictive Story Intelligence lookahead. | **-2 pts:** Differentiation is **under-communicated in the UI**: transport bar starts collapsed (`Listen` pill), `AI Chattiness` is buried inside the typography gear modal, and `LandingView`/`FeaturesView` don't highlight Predictive Story Intelligence or Living Narrator. |
| **Polish** | **6/10** | 10 | Clean open-book two-page spread, Typography Studio, and cohesive literary palette. | **-4 pts:** `README.md` has placeholder Live URL, placeholder Demo Video, and **0 screenshots** (`docs/screenshots/` does not exist); `SettingsView.tsx:482` still says `"Stage 1: Frontend-Only Development"`; `BookPlayerBar.tsx:296` uses `NARRATORS_MOCK`; `ExploreView` mixes user uploads (`Popular Picks`) with `Reamora Catalogue`; silent `catch` blocks. |
| **Total** | **34/50** | **50** | | **16 points recoverable** |

---

## 2. Does It Work? — End-to-End User Journey Audit

Evaluating whether a first-time user or evaluator can complete the 8-step core loop **without manual DB intervention or developer assistance**:

| Step | Journey Action | Status | Evidence & Failure Points |
|---:|---|---|---|
| **1** | **Sign up and log in** | **Implemented & Working** | `SignupView.tsx` → `OnboardingView.tsx` → `/home` works with Supabase Auth (`AuthService`, `SupabaseAuthGuard`). Note: `Skip for now` in `OnboardingView.tsx:532-537` does not mark `hasCompletedOnboarding(true)`. |
| **2** | **Discover an available book** | **BROKEN (Live DB)** | `GET /books` and `GET /catalogue` fail with Prisma `P2022` (`books.source does not exist`) / `P2021` (`user_library_books` missing) because `20261226223000_add_admin_public_catalogue` is unapplied. Even after migration, `/explore` is empty unless `seed-gutenberg-catalogue.ts` is run. `POST /books/upload` also fails with `P2022`. |
| **3** | **Open and read it** | **BROKEN (Live DB)** | `GET /books/:bookId` and `GET /books/:bookId/progress` call `buildReadableBookWhere` (`books/book-access.util.ts`), which queries `source` and `catalogueStatus` → fails with `P2022` on the current live DB. Once migrated, `BookPlayerView.tsx` renders the two-page spread and chapter sidebar. |
| **4** | **Start AI narration** | **BROKEN (Live DB) + Cache Bug** | `NarrationService.generateSegmentNarration` fails with `P2022` on `buildReadableBookWhere`. In the frontend, `useBookNarration.ts` caches audio under `buildAudioCacheKey(segmentId, narrator, speed)` (`L142-144`), but `togglePlay` (`L368`) and `retryCurrentSegment` (`L822`) look up `${segmentId}:${dbId}`, causing cache misses and failed retry eviction. |
| **5** | **Experience emotion-aware delivery** | **Implemented (Backend), Invisible (UI)** | `EmotionAnalysisService` (`sarvam-105b`) + `mapEmotionToBulbulDelivery` actively modulate `pace`, `pitch`, `loudness`, `temperature`, and pause punctuation sent to `BulbulService.synthesizeSpeech`. However, **no UI badge or indicator** shows detected emotion, and `activeReaction.emotion` (`BookPlayerView.tsx:543-597`) is never rendered. |
| **6** | **Ask the narrator a question** | **Partially Broken for Catalogue Books** | Text Q&A (`POST /books/:bookId/companion/stream`) works once DB is migrated. **Voice Q&A (`POST /speech/transcribe` with `bookId` or `/voice-conversation/start`) fails on catalogue books** because `VoiceService.assertOwnedBook` (`voice.service.ts:116-126`) and `VoiceConversationService.startSession` (`L173`) check `{ userId }` instead of `buildReadableBookWhere`. |
| **7** | **Receive a relevant, spoiler-safe answer** | **Implemented (Post-Migration)** | `CompanionService.retrievePassages` (`companion.service.ts:773-787`) embeds the query with `embeddinggemma-2` and enforces `ts.segment_index <= maxIndex` in PostgreSQL **before `LIMIT`**. `persistAssistantOutcome` (`L1032-1068`) synthesizes the reply in the **same `narrator.providerVoiceId`** via Bulbul. |
| **8** | **Continue reading without losing position** | **Implemented in Player / Broken in Global Footer** | Inside `BookPlayerView.tsx`, `pauseAtCurrentPosition()` → `resumeFromSnapshot(snap)` (`use-book-narration.ts:413-456`) resumes at the exact paused second, and `ProgressService` persists `segmentIndex` & `audioOffsetSeconds`. Outside the player, global `AudioPlayer.tsx:74` only plays `segments[0]` and does not resume or advance. |

**Bottom Line:** Right now, an evaluator cannot complete Steps 2–8 on a live environment without someone applying `20261226223000_add_admin_public_catalogue`, seeding the catalogue, and running both servers locally.

---

## 3. Sarvam Integration Depth Assessment

Reamora's backend does **not** treat Sarvam as a single wrapper—`SarvamHttpService` (`apps/api/src/sarvam/sarvam-http.service.ts`) handles retries (`429/502/503/504`) and logs telemetry to `prisma.aiGenerationLog`:

| Sarvam Service | Model / Endpoint | Pipeline Role (Inputs → Outputs) | Real Depth vs. Gap |
|---|---|---|---|
| **Document AI** | `doc-ai-v1` (`/doc-ai/v1/job/parse`) | PDFs → Markdown/ZIP → sanitized `TextSegment`s → triggers `EmbeddingGemma 2` indexing | **Deep.** Feeds downstream RAG and narration pipelines. |
| **EmbeddingGemma 2** | `embeddinggemma-2` (`/v2/embeddings`) | Indexes 768-dim segment vectors (`book_embeddings`) + embeds user queries for `pgvector` cosine search | **Deep.** Powers SQL-bounded RAG and `/search`. |
| **Sarvam 105B** | `sarvam-105b` (`/v2/chat/completions`) | (1) Context-window emotion analysis → Bulbul prosody; (2) Living Narrator reaction decisions; (3) Grounded, spoiler-safe companion Q&A | **Deep.** Three distinct, chained cognitive roles. |
| **Bulbul TTS** | `bulbul:v4-flash` (`/text-to-speech`) | Synthesizes book narration (with dynamic `pace`, `pitch`, `loudness`, `temperature`), Living Narrator reactions, and Ask Your Narrator replies using the **same `providerVoiceId`** | **Deep.** Same-voice continuity + emotion-driven prosody. |
| **Saaras STT** | `saaras:v4` (`/speech-to-text`) | Transcribes mic audio in `AskYourNarratorPanel` → feeds `EmbeddingGemma 2` + `Sarvam 105B` → `Bulbul` | **Good, but `bookId` check breaks on catalogue books** (`VoiceService.assertOwnedBook`). |
| **Mayura / Prism / Voice Agents / Dictate** | `mayura:v1`, `sarvam-prism`, `saaras:v3` | Exposed in `TranslationModule` / `ExtendedAiModule` / `VoiceService` | **Low user-facing impact.** Not part of the primary reading loop; avoid highlighting as core depth unless wired into the reader. |

**Key Takeaway:** The core 5-service pipeline (**Document AI → EmbeddingGemma 2 → Sarvam 105B → Bulbul v4 Flash + Saaras v4**) is genuinely sophisticated, but **evaluators cannot see it working** because emotion tags, prosody adjustments, and predictive lookahead status are stripped before reaching the UI.

---

## 4. Usefulness — Real Problem & Target Audience

- **Strongest Target Audience:**
  1. **Aspiring / busy readers** (New Year's resolution readers) who abandon long books/PDFs due to time constraints and want to switch seamlessly between reading and listening without losing their place.
  2. **Students & non-native / multilingual readers** (especially Indian-language speakers using `en-IN`, `hi-IN`, `bn-IN`, `ta-IN`, `te-IN`, `mr-IN` narrators) who want to ask *"Wait, who is this character?"* or *"Explain this passage"* without getting plot spoilers.
- **How to Communicate Value More Clearly:**
  - Frame Reamora around **3 concrete outcomes**: *"Listen with emotion, ask without spoilers, and never lose your place."*
  - Remove or de-emphasize `VoiceModePromoCard.tsx` (`₹200 / ₹500 / ₹2,000` SaaS pricing + developer gate) on `/home`, which currently makes the home screen look like an unfinished billing upsell instead of a reading sanctuary.
  - Surface real chapter counts and estimated listening durations instead of hardcoded `1 chapter` / `60 min` (`library.rest.ts:119-121`).

---

## 5. Product Differentiation Analysis (Originality)

Reamora sits between **static AI audiobook/TTS readers** (which read every sentence in a flat tone and offer no comprehension help) and **generic PDF Q&A chatbots** (which spoil the ending and force you out of the listening flow into a separate chat app).

What makes Reamora genuinely distinctive—when working and visible—is the **combination** of:
1. **Strict SQL Spoiler Shield:** Unlike prompt-only "don't spoil me" instructions that LLMs frequently violate, `CompanionService` enforces `ts.segment_index <= permittedMaxSegmentIndex` in PostgreSQL **before `LIMIT`**.
2. **Same-Narrator Continuity:** Pausing narration snapshots the exact `segmentIndex` and `audioOffsetSeconds`; the *same* Bulbul narrator answers your spoken/typed question and resumes from that exact second.
3. **Emotion-Aware Prosody + Living Narrator:** `sarvam-105b` modulates Bulbul's `pace`, `pitch`, `loudness`, and `temperature` per scene and optionally chimes in with brief, spoiler-safe reactions (`AI Chattiness`).
4. **Predictive Story Intelligence:** Background lookahead pre-analyzes and pre-warms upcoming segments so transitions stay gapless.

**Why evaluators miss it today:** None of these four differentiators are visibly surfaced during playback—the transport bar starts collapsed (`playerExpanded = false`), emotion/prosody is unrendered, and `AI Chattiness` is hidden inside the typography modal.

---

## 6. Polish & Product Presentation Audit

Issues an evaluator will immediately notice:
1. **No Live Demo, Video, or Screenshots (`README.md`):** Live Deployment URL is `"Not yet deployed"`, Demo Video is `"Placeholder"`, and `docs/screenshots/` does not exist.
2. **Stale "Stage 1" Copy (`SettingsView.tsx:482`):** The About/Docs modal still states `"Stage 1: Frontend-Only Development"`.
3. **Mock/Hardcoded Leakage:**
   - `BookPlayerBar.tsx:296` and `SettingsView.tsx:48` use static `NARRATORS_MOCK` instead of `/narrators`.
   - `ExploreView.tsx` renders `Popular Picks` from `useLibraryStore().books` (the user's own uploads) right next to `Reamora Catalogue`, and falls back to `/images/covers/atomic-habits.svg`.
   - `library.rest.ts:119-121` hardcodes `totalChapters: 1` and `estimatedDurationSeconds: 3600`.
4. **Discoverability & Silent Failures:**
   - `BookPlayerView.tsx:96` starts with `playerExpanded: false` (hiding controls behind a small `"Listen"` pill).
   - `AI Chattiness` (`NONE`/`MEDIUM`/`MORE`) is buried in `AppearanceStudioDialog.tsx:609-666` instead of near the player bar.
   - Silent `catch` blocks in `useBookNarration.ts`, `NarratorsView.tsx`, and `SettingsView.tsx` hide failed API calls.

---

## 7. Top 10 Improvements Ranked by Impact

### A. Critical Bugs to Fix Immediately (Must-Fix for "Does It Work?")

| Rank | Improvement | Categories Improved | Difficulty | Est. Time | Demo Importance |
|---:|---|---|---|---|---|
| **1** | **Apply `20261226223000_add_admin_public_catalogue` migration & seed Gutenberg catalogue** on the target DB (with explicit approval). Fixes `P2022`/`P2021` across upload, library, explore, progress, narration, and companion. | Does it work?, Polish | Low | 15 min | **Critical** (unblocks entire app) |
| **2** | **Fix `VoiceService.assertOwnedBook` & `VoiceConversationService.startSession`** to use `buildReadableBookWhere` instead of `{ userId }` so voice Q&A (`Saaras`) works on public catalogue books. | Does it work?, Sarvam depth | Low | 30 min | **Critical** (unblocks voice Q&A in demo) |
| **3** | **Fix `useBookNarration.ts` audio cache key mismatch** in `togglePlay` (`L368`) and `retryCurrentSegment` (`L822`) to use `buildAudioCacheKey(...)` so pause/resume and retry actually hit/evict cache. | Does it work?, Polish | Low | 20 min | **High** |
| **4** | **Deploy live frontend + backend** (or provide a verified staging URL) and **record a crisp 60–90s demo video + 6 screenshots** for `README.md`. | Does it work?, Polish | Medium | 2–3 hrs | **Critical** (evaluators judge what they can run/watch) |

### B. High-ROI Improvements (45+/50 Push)

| Rank | Improvement | Categories Improved | Difficulty | Est. Time | Demo Importance |
|---:|---|---|---|---|---|
| **5** | **Surface Emotion-Aware Narration & Living Narrator badge in `BookPlayerView` / `BookPlayerBar`:** Return `emotion` / `deliveryTone` from `generateSegmentNarration` and display a subtle live pill (e.g., `Tone: Tense · Pace 0.96x` + `activeReaction.emotion`) plus a direct `AI Chattiness` quick-toggle near the player. | Sarvam depth, Originality, Polish | Low–Med | 1.5 hrs | **Very High** (makes Sarvam 105B + Bulbul visibly obvious) |
| **6** | **Default `playerExpanded` to `true` (or show a clear Play/Ask bar)** in `BookPlayerView.tsx` and show the **Spoiler Shield** boundary badge (`Protected up to Ch. X · Seg Y`) directly in `AskYourNarratorPanel` / player bar. | Originality, Polish, Usefulness | Low | 45 min | **High** |
| **7** | **Clean up `/home` & `/explore` polish:** Remove/replace `VoiceModePromoCard` INR pricing upsell on `/home`, separate `Popular Picks` from personal uploads in `ExploreView.tsx`, fix stale `"Stage 1"` text in `SettingsView.tsx:482`, and use live `/narrators` in `BookPlayerBar.tsx`. | Polish, Usefulness | Low | 1.5 hrs | **High** |
| **8** | **Fix global `AudioPlayer.tsx` resume** so clicking Play on `/home` or `/explore` resumes from `readingPositions[bookId]` instead of restarting at segment 0, and compute real chapter count / duration estimates from segments. | Does it work?, Usefulness, Polish | Medium | 1.5 hrs | **Medium** |

### C. Nice-to-Have Features (Do Not Distract From Core Loop)

| Rank | Improvement | Categories Improved | Difficulty | Est. Time | Demo Importance |
|---:|---|---|---|---|---|
| **9** | **Persist `companionVoiceId` to backend `/users/preferences`** and wire `OnboardingView` `Skip for now` to `hasCompletedOnboarding(true)`. | Polish, Does it work? | Low | 45 min | **Low** |
| **10** | **Surface `PredictiveNarration` pre-warmed indicator** (e.g., subtle buffered icon on next segment) and add **Bookmarks** in the reader. | Originality, Usefulness | Medium | 2–3 hrs | **Low** |

---

## 8. Recommended 60–90 Second Demo Script

*Pre-demo: Ensure migration is applied, at least 2–3 public-domain classics (e.g., Frankenstein, Pride & Prejudice) are seeded in `/explore`, and microphone permission is granted.*

1. **0:00 – 0:15 | The Problem & Literary Home (`/home`)**
   - Show `/home` with *Continue Reading* and active Bulbul narrator.
   - **Say:** *"Most people quit reading goals because they run out of time—and existing TTS tools read every line in a flat voice while AI chatbots spoil the ending. Reamora turns any PDF, EPUB, or classic into an emotion-aware, spoiler-safe audiobook."*
2. **0:15 – 0:30 | Discover & Open-Book Spread (`/explore` → `/player/[bookId]`)**
   - Click a curated classic (or show instant EPUB metadata + embedded cover inspection). Open the two-page spread.
   - **Say:** *"Open any book in a distraction-free two-page spread with customizable typography and 24 Indian and English narrator voices."*
3. **0:30 – 0:50 | Emotion-Aware Narration & Living Narrator (`/player/[bookId]`)**
   - Press **Play**. Point out the live **Emotion/Tone** indicator (`Sarvam 105B` → `Bulbul v4 Flash` prosody modulation) and toggle **AI Chattiness** (`Medium`/`More`) to show a brief, spoiler-safe Living Narrator reaction.
   - **Say:** *"Behind the scenes, Sarvam 105B analyzes narrative tension ahead of playback and subtly adjusts Bulbul's pace, pitch, and pauses—without changing the narrator's identity."*
4. **0:50 – 1:20 | Ask Your Narrator + SQL Spoiler Shield**
   - Click **Ask Narrator** (narration pauses at the exact second). Speak a question into the mic (**Saaras v4** transcribes it), e.g., *"Why is the creature angry right now—and what happens to him at the end?"*
   - Show the **Spoiler Shield** badge (`Bounded to Segment X`), hear the **Bulbul** answer in the **same narrator voice** refusing to spoil future chapters, then click **Resume Narration** to continue from the exact paused second.
   - **Say:** *"Saaras transcribes your question, EmbeddingGemma 2 searches pgvector with a strict SQL boundary so future chapters never leak, and your narrator answers in the same voice before resuming right where you paused."*

---

## 9. Realistic Plan to Reach 45+ / 50

| Phase | Actions | Expected Score Lift |
|---|---|---:|
| **Phase 1: Unblock & Deploy (Day 1)** | Apply `20261226223000_add_admin_public_catalogue` + seed Explore catalogue; fix `VoiceService.assertOwnedBook` for catalogue books; fix `useBookNarration.ts` cache key mismatch; deploy live URL. | **Does it work?** `5 → 9` (+4) |
| **Phase 2: Make Sarvam & Originality Visible (Day 1–2)** | Surface emotion/tone badge + `AI Chattiness` quick toggle + Spoiler Shield boundary pill in `BookPlayerView`/`AskYourNarratorPanel`; expand `BookPlayerBar` by default. | **Sarvam depth** `8 → 9.5`, **Originality** `8 → 9.5` (+3) |
| **Phase 3: Polish & Presentation (Day 2)** | Capture 6 screenshots + record 75s demo video for `README.md`; remove `VoiceModePromoCard` INR upsell from `/home`; fix `SettingsView` `"Stage 1"` text, `BookPlayerBar` mock narrators, and `ExploreView` `Popular Picks` overlap. | **Polish** `6 → 9`, **Usefulness** `7 → 8.5` (+4.5) |
| **Projected Total** | | **45.5 / 50** |
