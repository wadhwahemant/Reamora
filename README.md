# Reamora

> **Every book has a voice. Every reader has a companion.**

![Next.js](https://img.shields.io/badge/Next.js-16.5-black?logo=next.js)
![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=black)
![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7.10-2D3748?logo=prisma)
![Supabase](https://img.shields.io/badge/Supabase-Auth%20%26%20Storage-3ECF8E?logo=supabase&logoColor=black)
![Sarvam AI](https://img.shields.io/badge/Sarvam%20AI-Bulbul%20%7C%20105B%20%7C%20Saaras%20%7C%20DocAI-6B4C82)

**Reamora** is an AI-powered reading and audiobook platform that transforms PDFs, EPUBs, and plain-text books into expressive, interactive listening experiences—combining emotion-aware narration, proactive companion reactions, voice Q&A, and strict spoiler protection.

Repository: [`github.com/wadhwahemant/Reamora`](https://github.com/wadhwahemant/Reamora)

---

## Table of Contents

- [Project Overview](#project-overview)
- [Core Features](#core-features)
- [Demo](#demo)
- [Screenshots](#screenshots)
- [Technology Stack](#technology-stack)
- [Architecture](#architecture)
- [Installation & Local Development](#installation--local-development)
- [Environment Variables](#environment-variables)
- [Project Structure](#project-structure)
- [Sarvam AI Integrations](#sarvam-ai-integrations)
- [API Documentation](#api-documentation)
- [Testing](#testing)
- [Deployment](#deployment)
- [Security](#security)
- [Roadmap](#roadmap)
- [Contributors & Credits](#contributors--credits)

---

## Project Overview

Traditional e-readers and static text-to-speech tools read every paragraph in the same flat cadence and offer no way to ask questions about characters or plot without risking spoilers. Reamora bridges reading and listening in a single literary workspace:

- **Multi-Format Book Ingestion:** Upload personal **PDF**, **EPUB**, or **TXT** books (plus local **E-Collection** folder ingestion) with automatic metadata, cover, chapter, and segment extraction.
- **Emotion-Aware Storytelling:** Sarvam 105B analyzes narrative tone and emotional intensity across surrounding context windows, mapping them to subtle, identity-preserving Bulbul v4 Flash prosody controls (`pace`, `pitch`, `loudness`, `temperature`).
- **Living Narrator:** Configurable **AI Chattiness** (`NONE`, `MEDIUM`, `MORE`) lets the narrator share brief, spoiler-safe spoken reactions after pivotal twists or emotional moments using the same Bulbul voice.
- **Ask Your Narrator & Story Companion:** Pause narration at any moment to ask text or voice questions (via Sarvam Saaras STT), grounded in `pgvector` semantic retrieval and strictly bounded to your current reading progress.
- **Predictive Story Intelligence:** Non-blocking background lookahead (1–2 segments ahead) pre-analyzes upcoming transitions and pre-generates audio for seamless playback.
- **Public Catalogue & Admin Curation:** Authorized administrators can upload, edit, publish, and feature curated public-domain classics in **Explore**, while readers add them to their personal library with independent reading progress.

---

## Core Features

- **Open-Book Reader & Typography Studio:** Two-page desktop spread (responsive single page on mobile), collapsible chapter sidebar, customizable fonts (`Literata`, `Lora`, `Merriweather`, `Source Serif 4`, `Georgia`), appearance presets, and synchronized phrase-level narration highlighting.
- **24 Verified Narrator Personas:** English (`en-IN`), Hindi (`hi-IN`), and regional Indian language voices (`bn-IN`, `ta-IN`, `te-IN`, `mr-IN`) powered by `bulbul:v4-flash`, with live voice auditioning on `/narrators`.
- **Unified Audio Controls:** Independent book-level reading progress slider and segment-level audio seek slider (`0:04 / 0:24`), `0.75x`–`2x` playback speed dropdown, mute/unmute with volume memory, and synchronized controls across book audio, Living Narrator reactions, and Ask Your Narrator answers.
- **Intelligent Content Filtering:** Optional skipping or hiding of front/back matter (dedications, table of contents, acknowledgements, indexes, references) without altering the underlying book.
- **Personal Library & Collections:** Create private or public collections, favourite books/collections, and manage personal uploads separately from the public catalogue.
- **Admin Dashboard (`/admin`):** Server-authorized dashboard for managing catalogue overview metrics, uploading EPUB/PDF/TXT books, replacing covers, editing metadata, and publishing/unpublishing titles.

---

## Demo

- **Live Deployment URL:** *Not yet deployed — add verified URL here once deployed.*
- **Demo Video (60–90s):** *Placeholder — record and link walkthrough video here.*

For a complete step-by-step evaluator walkthrough and recording script, see [`docs/DEMO_GUIDE.md`](./docs/DEMO_GUIDE.md).

### Recommended 60–90 Second Walkthrough
1. **Landing & Auth (`/` → `/home`):** Show Reamora's literary landing experience, sign in (or Development Preview), and open the Home sanctuary.
2. **Explore & Book Player (`/explore` → `/player/[bookId]`):** Open a curated book in the two-page spread, toggle Chapters, and adjust typography/appearance.
3. **Emotion-Aware Narration & Player Controls:** Start Bulbul playback, show speed/volume/audio-seek controls, and demonstrate Living Narrator's **AI Chattiness** (`None` / `Medium` / `More`).
4. **Ask Your Narrator & Story Companion:** Pause narration, ask a question via text or microphone (**Saaras**), hear the spoken **Bulbul** answer in the same narrator voice, and show the **Spoiler Shield** boundary.

---

## Screenshots

> Screenshots are pending capture from a running local/staging instance. Existing cover and narrator SVG/image assets live in `apps/web/public/images/`.

| Screen | Status | Planned Asset Path |
|---|---|---|
| **Home Dashboard** | *Placeholder — capture needed* | `docs/screenshots/home-dashboard.png` |
| **Explore Catalogue** | *Placeholder — capture needed* | `docs/screenshots/explore-catalogue.png` |
| **Open-Book Reader & Narration** | *Placeholder — capture needed* | `docs/screenshots/book-reader.png` |
| **Story Companion & Ask Your Narrator** | *Placeholder — capture needed* | `docs/screenshots/story-companion.png` |
| **Explore Narrators** | *Placeholder — capture needed* | `docs/screenshots/explore-narrators.png` |
| **Admin Dashboard** | *Placeholder — capture needed* | `docs/screenshots/admin-dashboard.png` |

---

## Technology Stack

| Layer | Technologies Used |
|---|---|
| **Frontend** | Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`, TypeScript, Tailwind CSS v4, `@base-ui/react`, shadcn UI primitives, Zustand `5.1`, `@tanstack/react-query`, `lucide-react`, `sonner` |
| **Backend** | NestJS `12` (Express platform), TypeScript, Zod `4`, `jose` (JWKS / JWT verification), Multer |
| **Database & ORM** | PostgreSQL (Supabase) with `pgvector` extension, Prisma `7.10` (`@prisma/adapter-pg`) |
| **Auth & Storage** | Supabase Auth (Email/Password + Google OAuth 2.0 + HTTP-only cookies), Supabase Private Storage (`reamora-storage`) |
| **AI Services** | Sarvam AI (`bulbul:v4-flash`, `sarvam-105b`, `embeddinggemma-2`, `saaras:v4`, `doc-ai-v1`, plus backend modules for `mayura:v1`, `saaras:v3`, `sarvam-prism`) |
| **Testing & Tooling** | Vitest `5`, Testing Library (`@testing-library/react`), Supertest, ESLint, `oxlint`, Prettier |

---

## Architecture

```mermaid
flowchart LR
    User["Reader / Admin (Browser)"] --> Web["Next.js 16 Frontend (apps/web)"]
    Web -->|"HTTPS + Bearer JWT / HTTP-only Cookie"| API["NestJS 12 REST API (apps/api /api/v1)"]
    API -->|"JWKS / HS256 Verify"| SupaAuth["Supabase Auth"]
    API -->|"Prisma 7 + pgvector"| DB[("PostgreSQL (Supabase)")]
    API -->|"Signed URLs / Private Streams"| Storage["Supabase Private Storage"]
    API -->|"Document AI, 105B, Bulbul, Saaras, Embeddings"| Sarvam["Sarvam AI Platform"]
```

### Major Data Flows

1. **Book Upload & Processing:**
   - **PDFs** are validated (`%PDF-` header, max 100 MiB), uploaded to private Supabase Storage, and submitted to **Sarvam Document AI** (`/doc-ai/v1/job/parse`). Finalization downloads the parsed markdown/ZIP archive, sanitizes artifacts, splits into chapters and `TextSegment`s (`<= 2,200` chars), and indexes 768-dim embeddings in `pgvector`.
   - **EPUB / TXT** files are extracted locally via `extractEpubBook` / `extractTxtBook` (`POST /api/v1/books/:bookId/process-text`) into chapters, segments, covers, and embeddings.
2. **Emotion-Aware & Predictive Narration:**
   - `EmotionAnalysisService` analyzes segment context windows with `sarvam-105b`, caches results (24h TTL), and maps emotion/intensity to `bulbul:v4-flash` parameters (`pace`, `pitch`, `loudness`, `temperature`). Audio MP3s are stored in Supabase Storage (`AudioSegment`) and cached with signed URLs.
   - `PredictiveNarrationService` runs non-blocking lookahead (1–2 segments ahead) and cancels stale jobs on chapter/narrator/speed jumps.
3. **Story Companion & Voice Q&A:**
   - User questions (typed or transcribed via **Sarvam Saaras** `saaras:v4`) are embedded with `embeddinggemma-2` and queried against `book_embeddings` in PostgreSQL **with `ts.segment_index <= permittedMaxSegmentIndex` enforced in SQL before `LIMIT`** so future plot events cannot leak. `sarvam-105b` generates grounded replies, optionally spoken by `bulbul:v4-flash`.

---

## Installation & Local Development

### Prerequisites
- **Node.js** `20+` (or `24+`) and **npm** / **pnpm**
- A **PostgreSQL** database with the `vector` (`pgvector`) extension (e.g., Supabase)
- A **Supabase** project (Auth + private Storage bucket `reamora-storage`)
- A **Sarvam AI** API subscription key (`SARVAM_API_KEY`)

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/wadhwahemant/Reamora.git
cd Reamora
npm install
npm --prefix apps/api install
npm --prefix apps/web install
```

### 2. Configure Environment Variables

Copy the example templates and fill in your credentials (never commit `.env` or `.env.local`):

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

### 3. Generate Prisma Client & Apply Migrations

```bash
cd apps/api
npx prisma generate
npx prisma migrate deploy
cd ../..
```

### 4. Start Backend & Frontend Servers

In terminal 1 (Backend on `http://localhost:5000`, global prefix `/api/v1`):
```bash
npm --prefix apps/api run start:dev
```

In terminal 2 (Frontend on `http://localhost:3000`):
```bash
npm run dev
```

Open [`http://localhost:3000`](http://localhost:3000) in your browser.

---

## Environment Variables

### Backend (`apps/api/.env`)

| Variable | Required | Description | Where to Obtain |
|---|---|---|---|
| `NODE_ENV` | Yes | `development`, `production`, or `test` | Local / host config |
| `PORT` | No | API port (default `5000`) | Local / host config |
| `WEB_URL` | Yes | Allowed frontend origin (default `http://localhost:3000`) | Frontend URL |
| `DATABASE_URL` | Yes | PostgreSQL pooled connection string | Supabase Database settings |
| `DIRECT_URL` | Yes | Direct / session-pooler PostgreSQL URL for Prisma CLI | Supabase Database settings (port `5432`) |
| `REDIS_URL` | No | Optional Redis cache URL (falls back to in-memory LRU) | Redis provider |
| `E_COLLECTION_DIR` | No | Local PDF folder for `/e-collection` (defaults to `<repo>/collections`) | Local filesystem path |
| `SUPABASE_URL` | Yes | Supabase project URL | Supabase Project Settings → API |
| `SUPABASE_ANON_KEY` | Yes | Supabase public anon key | Supabase Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Backend-only service role key for Storage & admin auth | Supabase Project Settings → API |
| `SUPABASE_JWT_SECRET` | Optional | HS256 fallback secret for JWT verification | Supabase Project Settings → API |
| `SUPABASE_JWT_AUDIENCE` | No | Expected JWT audience (default `authenticated`) | Supabase Auth settings |
| `SUPABASE_STORAGE_BUCKET` | Yes | Private storage bucket name (default `reamora-storage`) | Supabase Storage |
| `STORAGE_SIGNED_URL_TTL_SECONDS` | No | Signed URL expiry in seconds (default `900`) | Config |
| `GOOGLE_CLIENT_ID` | Optional | Google OAuth 2.0 client ID | Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | Optional | Google OAuth 2.0 client secret | Google Cloud Console |
| `GOOGLE_CALLBACK_URL` | Optional | OAuth callback URL (`http://localhost:5000/api/v1/auth/google/callback`) | Backend URL |
| `AUTH_COOKIE_SECRET` | Optional | HMAC secret for OAuth state cookie signing | Random 32-byte hex |
| `ADMIN_EMAILS` | Optional | Comma-separated extra server-authorized admin emails | Team admin list |
| `SARVAM_API_KEY` | Yes (AI) | Server-side Sarvam AI subscription key | [Sarvam AI Dashboard](https://dashboard.sarvam.ai/) |
| `SARVAM_BASE_URL` | No | Sarvam API base URL (default `https://api.sarvam.ai`) | Sarvam AI docs |
| `SARVAM_LLM_MODEL` | No | Default `sarvam-105b` | Sarvam AI |
| `SARVAM_TTS_MODEL` | No | Default `bulbul:v4-flash` | Sarvam AI |
| `SARVAM_EMBEDDING_MODEL` | No | Default `embeddinggemma-2` | Sarvam AI |
| `SARVAM_STT_MODEL` | No | Default `saaras:v4` | Sarvam AI |
| `SARVAM_DICTATE_MODEL` | No | Default `saaras:v3` | Sarvam AI |
| `SARVAM_TRANSLATE_MODEL` | No | Default `mayura:v1` | Sarvam AI |
| `SARVAM_PRISM_MODEL` | No | Default `sarvam-prism` | Sarvam AI |
| `SARVAM_VOICE_AGENT_API_KEY` | Optional | Separate Voice Agent key if applicable | Sarvam AI |
| `SARVAM_VOICE_AGENT_BASE_URL` | No | Default `https://apps.sarvam.ai/api` | Sarvam AI |
| `SARVAM_REQUEST_TIMEOUT_MS` | No | HTTP timeout in ms (default `45000`) | Config |

### Frontend (`apps/web/.env.local`)

| Variable | Required | Description | Where to Obtain |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Public Supabase project URL | Supabase Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public Supabase anon key | Supabase Project Settings → API |
| `NEXT_PUBLIC_API_URL` | Yes | Backend API base URL (`http://localhost:5000/api/v1`) | NestJS API URL |
| `NEXT_PUBLIC_DEV_PREVIEW_MODE` | No | Dev-only UI preview bypass (`false` in production) | Local development |

---

## Project Structure

```text
Reamora/
├── apps/
│   ├── api/                        # NestJS 12 REST API
│   │   ├── prisma/
│   │   │   ├── schema.prisma       # PostgreSQL + pgvector schema
│   │   │   └── migrations/         # Prisma SQL migrations
│   │   └── src/
│   │       ├── auth/               # Supabase JWT guard, OAuth, admin allowlist
│   │       ├── books/              # Personal book upload, streaming, metadata
│   │       ├── catalogue/          # Admin catalogue, public Explore API, Gutenberg seeder
│   │       ├── collections/        # User & admin-curated collections
│   │       ├── companion/          # Story Companion RAG & spoiler shield
│   │       ├── doc-ai/             # Sarvam Document AI & EPUB/TXT extractors
│   │       ├── e-collection/       # Per-user local PDF collection folder
│   │       ├── narration/          # Bulbul TTS, EmotionAnalysis, Living Narrator, Predictive
│   │       ├── narrators/          # 24 seeded Bulbul narrator personas & previews
│   │       ├── progress/           # Per-user reading & playback progress
│   │       ├── sarvam/             # Sarvam HTTP client & product adapters
│   │       ├── storage/            # Private Supabase Storage facade
│   │       ├── translation/        # Mayura translation endpoints (backend)
│   │       └── voice/              # Saaras STT & Live Voice Conversation endpoints
│   └── web/                        # Next.js 16 Frontend
│       ├── public/images/          # Book covers & narrator portraits
│       └── src/
│           ├── app/                # App Router pages (/home, /explore, /player/[bookId], /admin, ...)
│           ├── components/         # AppShell, Sidebar, Topbar, UserMenu, UI primitives
│           ├── features/           # Feature modules (admin, auth, companion, dashboard, e-collection, explore, library, narrators, player, profile, settings)
│           ├── services/           # Typed REST & mock service clients
│           └── stores/             # Zustand stores (auth, library, player, settings)
├── docs/                           # Architecture, AI, Demo, & Phase specifications
└── package.json                    # Root convenience scripts
```

---

## Sarvam AI Integrations

### End-to-End Wired in Frontend & Backend
| Sarvam Product | Model / Endpoint | Role in Reamora |
|---|---|---|
| **Bulbul** | `bulbul:v4-flash` (`/text-to-speech`) | Audiobook narration, 24 narrator previews, Living Narrator reactions, Clarify Aloud, and Ask Your Narrator spoken replies |
| **Sarvam LLM** | `sarvam-105b` (`/v2/chat/completions`) | Emotion & predictive narrative analysis, Living Narrator reactions, Story Companion streaming chat, and Ask Your Narrator |
| **Document AI** | `doc-ai-v1` (`/doc-ai/v1/job/parse`) | PDF layout parsing into structured markdown, chapters, and segments (with `printed`, `handwritten`, `mixed`, and `digitalText` options) |
| **Sarvam Embeddings** | `embeddinggemma-2` (`/v2/embeddings`) | 768-dim vector indexing into PostgreSQL `pgvector` for spoiler-bounded Story Companion RAG |
| **Saaras** | `saaras:v4` (`/speech-to-text`) | Voice questions in Ask Your Narrator (`POST /api/v1/speech/transcribe`) and Live Voice Conversation (`/speech/conversation/turn`) |

### Backend-Implemented (Not Yet Exposed in Frontend UI)
- **Mayura (`mayura:v1`):** Cached segment translation endpoints exist in `apps/api/src/translation/translation.module.ts` (`/books/:bookId/translate`).
- **Dictate (`saaras:v3`):** Formatted speech dictation endpoint exists at `POST /api/v1/voice/dictate`.
- **Sarvam Prism (`sarvam-prism`) & Voice Agents:** Classification and voice-agent context endpoints exist in `apps/api/src/ai/extended-ai.module.ts`.

---

## API Documentation

All API routes are served under `/api/v1` and protected globally by `SupabaseAuthGuard` unless marked `@Public()`. See [`docs/APi.md`](./docs/APi.md) for detailed schemas.

| Route Group | Purpose |
|---|---|
| `/api/v1/auth/*` | Signup, login, Google OAuth 2.0, token refresh, logout, `/auth/me` |
| `/api/v1/books/*` | Personal book upload (PDF/EPUB/TXT), metadata, signed URLs, private PDF/audio streaming |
| `/api/v1/catalogue/*` | Published public catalogue discovery, detail view, and `Add to My Library` (`UserLibraryBook`) |
| `/api/v1/admin/books/*` | `@Roles('ADMIN')` protected overview, upload, metadata edit, cover replace, publish/unpublish, delete |
| `/api/v1/books/:bookId/parse` & `/doc-ai/jobs/*` | Sarvam Document AI job submission, polling, finalization, and `/process-text` for EPUB/TXT |
| `/api/v1/e-collection/*` | User-isolated E-Collection PDF listing, upload, streaming, and Document AI parsing |
| `/api/v1/books/:bookId/narration*` | Segment narration, batch generation, predictive lookahead, Living Narrator reactions (`/reactions/evaluate`) |
| `/api/v1/narrators*` | List 24 narrators, toggle favourites, generate & stream voice previews |
| `/api/v1/books/:bookId/conversations*` & `/conversations/*` | Spoiler-bounded Story Companion chat, SSE streaming, Ask Your Narrator, and Bulbul message audio |
| `/api/v1/speech/*` | Saaras `saaras:v4` transcription (`/speech/transcribe`) and interactive voice conversation turns |
| `/api/v1/collections*` & `/progress*` & `/users/preferences` | Collections, per-user reading progress, and reader/narration preferences |

---

## Testing

### Backend (`apps/api`)
```bash
npm --prefix apps/api run lint          # oxlint --type-aware
npm --prefix apps/api run build         # NestJS TypeScript build
npm --prefix apps/api run test          # Vitest unit suite (mocked external providers)
npm --prefix apps/api run test:e2e      # End-to-end Vitest suite
```

### Frontend (`apps/web`)
```bash
npm --prefix apps/web run lint          # ESLint (Next.js + React Compiler rules)
npm --prefix apps/web run typecheck     # tsc --noEmit
npm --prefix apps/web run test          # Vitest + Testing Library suite
npm --prefix apps/web run build         # Production Next.js build
```

---

## Deployment

- **Frontend (`apps/web`):** Standard Next.js 16 production build (`npm run build` / `npm run start`), suitable for Vercel or Node hosting. `NEXT_PUBLIC_DEV_PREVIEW_MODE` is ignored in production builds.
- **Backend (`apps/api`):** Standard NestJS build (`npm run build` / `node dist/main`), requiring PostgreSQL (`pgvector`), Supabase Auth/Storage credentials, and `SARVAM_API_KEY`.
- **Database:** Schema changes are managed through versioned Prisma migrations in `apps/api/prisma/migrations/` via `npx prisma migrate deploy`.

---

## Security

- **Server-Side JWT Verification:** `SupabaseAuthGuard` verifies every protected request against Supabase JWKS or `SUPABASE_JWT_SECRET` (Bearer token or HTTP-only `reamora_access_token` cookie).
- **Authoritative Admin Roles:** `ADMIN` privileges are enforced strictly server-side via `RolesGuard` + PostgreSQL `users.role` + server-side `AUTHORISED_ADMIN_EMAILS` / `ADMIN_EMAILS`. Frontend payloads cannot elevate roles.
- **Private Storage & Personal Book Isolation:** Supabase Storage bucket (`reamora-storage`) stays private; personal uploads (`source = PERSONAL`) are isolated per `userId`, and public catalogue books (`source = CATALOGUE`) are readable only when `catalogueStatus = 'PUBLISHED'` via server-authorized streams and short-lived signed URLs.
- **SQL-Level Spoiler Protection:** `CompanionService` and `LivingNarratorService` enforce `ts.segment_index <= permittedMaxSegmentIndex` in PostgreSQL before `LIMIT`, preventing unread plot disclosures.
- **Secret Isolation:** `SARVAM_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `GOOGLE_CLIENT_SECRET` are strictly backend-only and never exposed to `apps/web`.

---

## Roadmap

### Completed
- Multi-format book upload & parsing (PDF via Sarvam Document AI, EPUB/TXT extraction, E-Collection)
- Emotion-aware Bulbul v4 Flash narration across 24 voices
- Living Narrator proactive reactions with configurable `AI Chattiness` (`NONE` / `MEDIUM` / `MORE`)
- Ask Your Narrator & Story Companion with `pgvector` RAG, Saaras STT, and SQL-enforced Spoiler Shield
- Predictive Story Intelligence background lookahead & cache invalidation
- Admin Dashboard & Public Book Catalogue with Project Gutenberg seeder

### Planned
- Frontend UI wiring for segment-level **Mayura** translation and **Sarvam Prism** auto-tagging
- Capturing live application screenshots & walkthrough demo video
- Enabling production payment checkout for Live Voice Conversation plans

---

## Contributors & Credits

- **Reamora Team:** Built by the Reamora engineering team for the Sarvam AI Year-End Hackathon.
- **AI & Infrastructure:** Powered by [Sarvam AI](https://www.sarvam.ai/), [Supabase](https://supabase.com/), [Next.js](https://nextjs.org/), and [NestJS](https://nestjs.com/).
- **Public-Domain Classics:** Source texts attributed to [Project Gutenberg](https://www.gutenberg.org/) (verified public domain in India and the US), paired with original Reamora-generated covers.
