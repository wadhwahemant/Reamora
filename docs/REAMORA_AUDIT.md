# Reamora — Complete Project Audit

**Audit Date:** 2026-12-26  
**Scope:** Full-stack codebase inspection (`apps/web`, `apps/api`, `apps/api/prisma`, `docs/`)  
**Mode:** Read-only audit (no source files modified)

---

## 1. Executive Summary

Reamora has transitioned from a frontend-only prototype with Next.js API routes into a **split monorepo** containing a Next.js 16 frontend (`apps/web`) and a NestJS 12 + Prisma 7 + PostgreSQL/pgvector + Supabase backend (`apps/api`).

**Key Findings:**
- **Backend (`apps/api`) compiles and passes unit tests:** `nest build` succeeds and all **14 Vitest test files (48 tests)** pass using mocked Prisma/Sarvam/Supabase dependencies. However, **no `apps/api/.env` file exists**, so live database, Supabase Storage, and live Sarvam API calls through `apps/api` are **not verified** in this environment.
- **Frontend (`apps/web`) currently fails build, typecheck, and unit tests:** `apps/web/package.json` was updated to add `@supabase/supabase-js`, `next-themes`, `vitest`, and `@testing-library/*`, but `apps/web/node_modules` has not been installed. As a result, `next build` fails (`Can't resolve '@supabase/supabase-js'`), `tsc --noEmit` fails with 26+ errors (including a real type error in `src/components/shared/auth-session-provider.tsx`), and `npm test` fails (`vitest` not found).
- **Architecture Divergence from Docs:** Several docs (`Architecture.md`, `Techstack.md`) still describe a Python FastAPI `document-processor` service and Cloudflare R2. Neither exists in the repository; PDF parsing and private storage are implemented directly in NestJS (`apps/api/src/doc-ai/`, `apps/api/src/storage/supabase-storage.provider.ts`).

---

## 2. Actual Project Architecture

| Layer | Documented Plan (`docs/`) | Actual Codebase State |
|---|---|---|
| **Frontend** | Next.js (App Router), React, TypeScript, Tailwind, shadcn/ui | `apps/web`: Next.js `16.5.3`, React `19.3.1`, TypeScript, Tailwind CSS v4, `@base-ui/react`, Zustand, TanStack Query |
| **Backend** | NestJS modular monolith (`apps/api`) | `apps/api`: NestJS `12.0.1`, Express, Zod (`StandardSchemaValidationPipe`), 11 controllers |
| **Document Processor** | Python FastAPI service (`services/document-processor`) | **Does not exist.** Implemented inside NestJS (`apps/api/src/doc-ai/`, `narration.service.ts`) |
| **Database** | PostgreSQL + Prisma + `pgvector` | `apps/api/prisma/schema.prisma`: Prisma `7.10.1` with `@prisma/adapter-pg` and `vector(768)` |
| **Authentication** | Supabase Auth | Backend `SupabaseAuthGuard` + `AuthService` + `SupabaseJwtService`; frontend `src/lib/supabase/client.ts` |
| **File Storage** | Cloudflare R2 (older docs) / Supabase private storage | `SupabaseStorageProvider` (`reamora-storage` private bucket, Service Role key backend-only) |
| **Package Manager** | `pnpm` workspace | Root `package.json` uses `npm --prefix apps/web`; `apps/api` uses `pnpm` (`node_modules/.pnpm`); `apps/web` uses `npm` |

---

## 3. Frontend Route Inventory (`apps/web/src/app/`)

| Route | File | Auth Guard | Status |
|---|---|---|---|
| `/` | `src/app/page.tsx` | Public (`LandingView`) | **BROKEN** (Build fails on missing `@supabase/supabase-js`) |
| `/about` | `src/app/about/page.tsx` | Public | **BROKEN** (Build fails) |
| `/features` | `src/app/features/page.tsx` | Public | **BROKEN** (Build fails) |
| `/login` | `src/app/login/page.tsx` | Public | **BROKEN** (Build fails) |
| `/signup` | `src/app/signup/page.tsx` | Public | **BROKEN** (Build fails) |
| `/forgot-password` | `src/app/forgot-password/page.tsx` | Public | **BROKEN** (Build fails) |
| `/auth/callback` | `src/app/auth/callback/page.tsx` | Public OAuth callback | **BROKEN** (Build fails) |
| `/onboarding` | `src/app/onboarding/page.tsx` | `AuthGuard` (`OnboardingView`) | **BROKEN** (Build fails) |
| `/home` | `src/app/home/page.tsx` | `AuthGuard` (via `AppShell`) | **BROKEN** (Build fails) |
| `/explore` | `src/app/explore/page.tsx` | `AuthGuard` (via `AppShell`) | **BROKEN** (Build fails) |
| `/library` | `src/app/library/page.tsx` | `AuthGuard` (via `AppShell`) | **BROKEN** (Build fails) |
| `/library/[playlistId]` | `src/app/library/[playlistId]/page.tsx` | `AuthGuard` (via `AppShell`) | **BROKEN** (Build fails) |
| `/narrators` | `src/app/narrators/page.tsx` | `AuthGuard` (via `AppShell`) | **BROKEN** (Build fails) |
| `/player/[bookId]` | `src/app/player/[bookId]/page.tsx` | `AuthGuard` (`BookPlayerView`) | **BROKEN** (Build fails) |
| `/settings` | `src/app/settings/page.tsx` | `AuthGuard` (via `AppShell`) | **BROKEN** (Build fails) |
| `/profile` | `src/app/profile/page.tsx` | `AuthGuard` (via `AppShell`) | **BROKEN** (Build fails) |
| `/api/sarvam/*` | *(Removed)* | — | Removed from `src/app/api/`; stale refs remain in `.next/types/validator.ts` |

---

## 4. UI/UX Audit

### Status of Previously Identified UI Issues
1. **Excessive top whitespace:** **Resolved in code** (`Topbar.tsx` reduced to `h-14`, `AppShell.tsx` main container uses `pt-2 pb-10`).
2. **Unnecessary welcome-back headings/descriptions:** **Resolved in code** across `/home`, `/explore`, `/library`, `/narrators`, and `/settings`.
3. **Explore Books top search box:** **Resolved in code** — removed from `ExploreView.tsx`; global `Topbar` `SearchBar` drives filtering.
4. **Home page felt empty:** **Resolved in code** — `HomeDashboard.tsx` now includes `ContinueListening`, `DailyQuoteCard`, `VoiceModePromoCard`, `YourLibrarySection`, `RecommendedSection`, and `RecentlyPlayedSection`.
5. **Multiple upload buttons:** **Partially resolved** — removed from `My Uploads` empty banner in `ExploreView.tsx`, but upload triggers still appear in multiple places on `/home` (`ContinueListening` empty state, `VoiceModePromoCard`, and `AudioPlayer.tsx`).
6. **Layout shifted upwards:** **Resolved in code**.

### Additional UI/UX Findings
- **Medium — Design direction drift (`VoiceModePromoCard.tsx`):** `HomeDashboard.tsx` renders `VoiceModePromoCard` with SaaS-style pricing tiers (`Paid Pass` / `₹500`) and promotional copy above `Your Library`, conflicting with the minimalist literary aesthetic in `docs/UI_UX.md`.
- **Medium — Static SVG book covers for uploaded PDFs:** `UploadDialog.tsx` assigns a static placeholder cover (`/images/covers/atomic-habits.svg`) rather than extracting or rendering the PDF's actual front page.
- **Low — Sidebar vs. Topbar navigation placement:** Navigation lives in the left `Sidebar.tsx` (with `Sheet` drawer on mobile) while `Topbar.tsx` holds search, theme toggle, and `UserMenu`.

---

## 5. Feature Completion Matrix

| Domain | Feature | Status | Notes |
|---|---|---|---|
| **Auth** | Email/password login & signup | **IMPLEMENTED BUT UNVERIFIED** | NestJS `AuthController` + frontend REST client exist; frontend build broken |
| **Auth** | Google OAuth 2.0 | **IMPLEMENTED BUT UNVERIFIED** | `AuthController` `/auth/google` + `/auth/callback` exist; unit-tested with mocks |
| **Auth** | Session persistence & logout | **IMPLEMENTED BUT UNVERIFIED** | HTTP-only cookies + `AuthSessionProvider`; `event` implicit `any` TS error |
| **Auth** | Protected routes (`AuthGuard`) | **IMPLEMENTED BUT UNVERIFIED** | Applied in `AppShell`, `OnboardingView`, `BookPlayerView` |
| **Auth** | User profile | **IMPLEMENTED BUT UNVERIFIED** | `/profile` route + `UsersController` |
| **Docs** | PDF upload & validation | **IMPLEMENTED BUT UNVERIFIED** | `BooksController` validates `.pdf`, `%PDF-`, 100 MiB; frontend build broken |
| **Docs** | Private storage | **IMPLEMENTED BUT UNVERIFIED** | `SupabaseStorageProvider` (`reamora-storage`); mocked in unit tests |
| **Docs** | Document AI parsing & chapters | **IMPLEMENTED BUT UNVERIFIED** | `apps/api/src/doc-ai/` + `narration.service.ts`; live API unverified |
| **Docs** | Book cover extraction | **NOT IMPLEMENTED** | Frontend falls back to static cover SVG |
| **Docs** | Library management & delete | **IMPLEMENTED BUT UNVERIFIED** | `BooksController` soft-delete (`isDeleted`) + `LibraryView` |
| **Reader** | Book viewer & chapter nav | **IMPLEMENTED BUT UNVERIFIED** | `BookReaderPage.tsx` + `BookPlayerView.tsx` |
| **Reader** | Reading progress & resume | **IMPLEMENTED BUT UNVERIFIED** | `ProgressController` + `useLibraryStore` |
| **Reader** | Bookmarks | **NOT IMPLEMENTED** | No bookmark model in Prisma or UI |
| **Audio** | Sarvam Bulbul TTS & voices | **IMPLEMENTED BUT UNVERIFIED** | `BulbulService` in NestJS; previously verified via Next.js route (now removed) |
| **Audio** | Audio caching & playback controls | **IMPLEMENTED BUT UNVERIFIED** | `AudioSegment` table + `use-book-narration.ts` + `AudioPlayer.tsx` |
| **Companion** | Sarvam 105B LLM & streaming | **IMPLEMENTED BUT UNVERIFIED** | `CompanionService` + `SarvamLlmService` + `StoryCompanionDrawer` |
| **Companion** | Vector retrieval (`pgvector`) | **IMPLEMENTED BUT UNVERIFIED** | `BookEmbedding` `vector(768)` + `SarvamEmbeddingsService` |
| **Companion** | Spoiler protection | **IMPLEMENTED BUT UNVERIFIED** | `ReadingBoundaryState` in `CompanionService` + unit-tested |
| **Companion** | Spoken companion responses | **IMPLEMENTED BUT UNVERIFIED** | `BulbulService` synthesis in `CompanionService` |
| **Voice** | Sarvam Saaras STT & recording | **IMPLEMENTED BUT UNVERIFIED** | `SpeechController` (`/speech/transcribe`) + `VoiceConversationController` |
| **Voice** | Transcript review & voice submit | **IMPLEMENTED BUT UNVERIFIED** | `VoiceConversationPanel.tsx` + spec tests (unrun in `apps/web`) |
| **Other** | Narrators, Search, Theme, Settings | **IMPLEMENTED BUT UNVERIFIED** | UI & NestJS modules present; frontend build blocked |

---

## 6. Backend / API Audit (`apps/api`)

- **Framework & Global Config:** `configureApp()` in `apps/api/src/app.setup.ts` sets global prefix `api/v1` (excluding `/` and `/health`), CORS via `WEB_URL`, global `StandardSchemaValidationPipe`, `HttpExceptionFilter`, and `ResponseEnvelopeInterceptor`.
- **Controllers (11):** `AppController`, `AuthController`, `UsersController`, `BooksController`, `NarratorsController`, `AudioController`, `NarrationController`, `ProgressController`, `CompanionController`, `SpeechController`, `VoiceConversationController`.
- **Services:** Modular NestJS services including `SarvamHttpService`, `BulbulService`, `SarvamLlmService`, `SarvamEmbeddingsService`, `SaarasService`, `DictateService`, `SarvamTranslateService`, `SarvamPrismService`, `SarvamVoiceAgentsService`, `StorageService`, `PrismaService`.
- **Gaps:**
  - **Missing global rate limiting:** Rate limiting only exists in `AuthRateLimiterService` (login/signup) and `SpeechRateLimiterService` (speech/voice). Book uploads, narration generation, translation, and companion endpoints lack throttling.
  - **No dedicated background job queue:** `ProcessingJob` exists in Prisma, but there is no BullMQ/Trigger.dev worker process; long-running operations run in-process.

---

## 7. Database Audit (`apps/api/prisma/schema.prisma`)

- **Schema:** 17 models (`User`, `UserPreference`, `Book`, `Chapter`, `Page`, `TextSegment`, `Narrator`, `UserNarrator`, `AudioSegment`, `ReadingProgress`, `Conversation`, `Message`, `CompanionContext`, `BookEmbedding`, `ProcessingJob`, `Translation`, `AiGenerationLog`, `VoiceConversationAccess`, `VoiceConversationSession`).
- **Vector Support:** `BookEmbedding.embedding` uses `Unsupported("vector(768)")` with `postgresqlExtensions` (`vector`).
- **Integrity & Cascading:** Foreign keys use `onDelete: Cascade` for user/book-owned children, `SetNull` for optional chapter/page links, and `Restrict` on `AudioSegment.narrator`.
- **Gaps:**
  - **Missing HNSW / IVFFlat vector index** on `book_embeddings.embedding` in `schema.prisma` (must be added via raw SQL migration for fast similarity search at scale).
  - **No live DB verification:** `DATABASE_URL` and `apps/api/.env` are not configured, so migrations and actual PostgreSQL queries have not been executed.

---

## 8. AI Integration Audit

- **Sarvam Bulbul (`bulbul:v4-flash`):** Implemented in `apps/api/src/sarvam/bulbul/bulbul.service.ts` with text chunking (`splitTextForBulbul`) and audio caching in `AudioSegment`. **Status:** Unit-tested with mocks; live `apps/api` execution unverified (previous live test was against the now-removed Next.js `/api/sarvam/tts` route).
- **Sarvam 105B (`sarvam-105b`):** Implemented in `apps/api/src/sarvam/llm/sarvam-llm.service.ts` and `CompanionService` with SSE streaming and `ReadingBoundaryState` spoiler filtering. **Status:** Unit-tested with mocks; live `apps/api` execution unverified.
- **Sarvam Embeddings (`embeddinggemma-2`):** Implemented in `apps/api/src/sarvam/embeddings/sarvam-embeddings.service.ts` + `toPgVectorLiteral` for `pgvector`. **Status:** Code present; live DB + API unverified.
- **Sarvam Saaras (`saaras:v4`) / Dictate / Translate / Prism / Voice Agents:** Implemented as NestJS modules (`apps/api/src/sarvam/*` and `apps/api/src/voice/*`). **Status:** Unit-tested with mocks; live Sarvam API calls unverified.

---

## 9. Authentication & Security Audit

| Severity | File | Symbol / Area | Finding & Recommended Fix |
|---|---|---|---|
| **Critical** | `apps/web/package.json`, `apps/web/src/lib/supabase/client.ts` | `createClient` | `@supabase/supabase-js` is imported in client code but missing from `node_modules`, breaking `next build`. Run `npm install` in `apps/web`. |
| **High** | `apps/api/src/app.module.ts` | `ObserveModule.forRoot` | Hardcoded fallback placeholder strings `'YOUR_APP_KEY'` / `'YOUR_APP_SECRET'`. Only register `ObserveModule` when `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` are set. |
| **High** | `apps/api/src/` (all non-auth/speech controllers) | Global rate limiting | `BooksController`, `NarrationController`, `CompanionController`, and `TranslationModule` have no rate limiting, risking Sarvam API quota exhaustion. Add `@nestjs/throttler` globally. |
| **Medium** | `apps/api/src/config/env.schema.ts` | `validateEnv` | `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, and `SARVAM_API_KEY` are optional at boot. Enforce required vars in `production`. |
| **Low** | `apps/web/.env.local` | `SARVAM_API_KEY` | Unused in `apps/web` after removing Next.js `/api/sarvam/*` routes; move `SARVAM_API_KEY` exclusively to `apps/api/.env`. |

- **Verified Good Practices:** `SupabaseAuthGuard` is registered globally via `APP_GUARD`; `SupabaseStorageProvider` uses the Service Role key strictly server-side with private signed URLs; `BooksService` validates `%PDF-` magic bytes and ownership (`assertBookOwnership` / `findOwnedBook`).

---

## 10. Testing & Build Results (Actual Command Outputs)

| Workspace | Command | Exit Code | Result |
|---|---|---|---|
| `apps/api` | `npm run test` (`vitest run`) | `0` | **PASS** — 14 test files, 48 tests passed (mocked DB/Sarvam/Supabase). |
| `apps/api` | `npm run build` (`nest build`) | `0` | **PASS** — Compiled cleanly. |
| `apps/api` | `npm run lint` (`oxlint --type-aware src/ test/`) | `1` | **FAIL** — `spawnSync tsgolint.exe UNKNOWN` (`errno: -4094` on Windows/sandbox). |
| `apps/web` | `npm run lint` (`eslint`) | `0` | **PASS** — 0 errors. |
| `apps/web` | `npm run typecheck` (`tsc --noEmit`) | `2` | **FAIL** — 26+ errors: missing `@supabase/supabase-js`, `vitest`, `@testing-library/react`; stale `.next/types/validator.ts` referencing deleted `/api/sarvam/*`; `src/components/shared/auth-session-provider.tsx(64,42)` implicit `any` on `event`. |
| `apps/web` | `npm run build` (`next build`) | `1` | **FAIL** — `Module not found: Can't resolve '@supabase/supabase-js'` in `src/lib/supabase/client.ts`. |
| `apps/web` | `npm test` (`vitest run`) | `1` | **FAIL** — `'vitest' is not recognized` (not installed in `apps/web/node_modules`). |

---

## 11. Performance Findings

- **High — Missing pgvector index:** `apps/api/prisma/schema.prisma` (`BookEmbedding`) lacks an HNSW/IVFFlat index, which will degrade semantic search to sequential scans as book segments grow.
- **Medium — Unoptimized `<img>` tags:** Book cards and narrator portraits use raw `<img>` with `eslint-disable` instead of `next/image` or sized thumbnails.
- **Medium — In-process Document AI & TTS:** Long PDF parsing and multi-segment Bulbul TTS run inside HTTP/in-process NestJS flows rather than a dedicated background worker queue.
- **Good:** `useBookNarration` (`apps/web/src/features/player/hooks/use-book-narration.ts`) implements next-segment prefetching (`prefetchSegmentAt`) and audio URL caching.

---

## 12. Critical Bugs

1. **[Critical] `apps/web` build & tests completely broken** — `apps/web/package.json` dependencies (`@supabase/supabase-js`, `vitest`, `@testing-library/react`, etc.) are not installed in `apps/web/node_modules` (`src/lib/supabase/client.ts:1`).
2. **[High] TypeScript implicit `any` error** — `apps/web/src/components/shared/auth-session-provider.tsx:64` (`onAuthStateChange((event) => ...)` fails `tsc --noEmit` with `TS7006`).
3. **[High] Stale `.next/types/validator.ts`** — References deleted `src/app/api/sarvam/*` routes, causing 6 `TS2307` errors during `tsc --noEmit` until `.next` is cleaned and rebuilt.
4. **[High] Missing `apps/api/.env` runtime configuration** — `apps/api` cannot connect to PostgreSQL, Supabase, or Sarvam until `.env` is populated from `apps/api/.env.example`.

---

## 13. Missing Features

- **Bookmarks:** Not present in `schema.prisma` or `apps/web/src/features/player/`.
- **PDF Front-Page / Cover Extraction:** Not implemented; uploaded PDFs use a static fallback cover image.
- **pgvector HNSW Index Migration:** Not yet defined in SQL migrations.
- **Real Payment Checkout for Interactive Voice Pass:** `VoiceModePromoCard.tsx` displays pricing tiers but shows a `"coming soon"` toast.
- **End-to-End Integration Tests against Live DB:** `apps/api` `test:e2e` has not been run against a live PostgreSQL instance.

---

## 14. Recommended Improvements

1. Run `npm install` in `apps/web`, clear `apps/web/.next`, and fix the implicit `any` type on `event` in `apps/web/src/components/shared/auth-session-provider.tsx:64`.
2. Re-run `npm run typecheck`, `npm test`, and `npm run build` in `apps/web` to restore a green frontend build.
3. Configure `apps/api/.env` (Supabase PostgreSQL `DATABASE_URL`, `SUPABASE_*`, `SARVAM_API_KEY`), run `npx prisma migrate deploy` and `narrators.seed.ts`, and verify live `apps/api` endpoints.
4. Add global `@nestjs/throttler` rate limiting in `apps/api/src/app.module.ts` and an HNSW index on `book_embeddings.embedding`.
5. Remove `VoiceModePromoCard` pricing clutter from `/home` (or move to `/settings` / `/profile`) and consolidate duplicate `Upload a Book` triggers to align with `docs/UI_UX.md`.
6. Update `docs/Architecture.md` and `docs/Techstack.md` to reflect that Document AI runs in NestJS (`apps/api`) and storage uses Supabase Storage (not Python FastAPI or Cloudflare R2).

---

## 15. Prioritized Development Roadmap

1. **P0 — Unblock Frontend Build & Typecheck:** Install `apps/web` dependencies, remove stale `.next`, fix `auth-session-provider.tsx` TS7006, and pass `typecheck`, `vitest`, and `next build`.
2. **P0 — Live Backend & Database Wiring:** Configure `apps/api/.env`, apply Prisma migrations + `pgvector` HNSW index, seed narrators, and verify live `/api/v1` auth, PDF upload/parse, Bulbul TTS, and Story Companion RAG end-to-end.
3. **P1 — Security & Stability:** Add global `@nestjs/throttler`, guard `ObserveModule` registration, and enforce production env checks in `env.schema.ts`.
4. **P1 — Missing Core Features & UI Polish:** Implement PDF cover extraction, player bookmarks, and align `/home` with `docs/UI_UX.md`.
5. **P2 — Scale & Ops:** Move Document AI and batch TTS into a background job queue and run Playwright E2E tests across all 17 routes.
