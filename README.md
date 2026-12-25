# Reamora

AI-powered, listening-first audiobook platform powered by Next.js (`apps/web`), NestJS (`apps/api`), PostgreSQL + `pgvector`, Supabase Auth & Private Storage (`reamora-storage`), and the Sarvam AI ecosystem.

## Core Capabilities

- **Document Intelligence (`Document AI`):** Extracts structured chapters, pages, and clean reading segments from PDFs.
- **Natural Narration (`Bulbul v4 Flash`):** Synthesizes and caches multi-voice narration (`en-IN` and `hi-IN`) in Supabase Storage.
- **Spoiler-Protected Story Companion (`Sarvam 105B` + `embeddinggemma-2`):** Vector RAG strictly bounded to the listener's reading progress.
- **Voice Input (`Sarvam Saaras saaras:v4`):** `POST /api/v1/speech/transcribe` transcribes English, Hindi, and Hinglish speech (`multipart/form-data`) so users can speak questions to the existing Story Companion.

## Speech-to-Text (`POST /api/v1/speech/transcribe`)

- **Auth:** `Authorization: Bearer <supabase_jwt>`
- **Input:** `multipart/form-data` with audio in `file` (or `audio`), supporting WAV, MP3, AAC, AIFF, OGG, OPUS, FLAC, MP4/M4A, AMR, WMA, WebM, and raw PCM (`pcm_s16le`), up to `25 MB` (`SPEECH_MAX_AUDIO_BYTES`).
- **Options:** `mode` (`transcribe` default, `codemix`, `verbatim`, `translit`, `translate`), `languageCode` / `language_code` (`en-IN`, `hi-IN`, `unknown`), `prompt`, and `bookId`.
- **Output:** `{ success: true, data: { transcript, language_code, language_probability, model, mode, request_id }, message }`.
- **Flow:** Transcribe via `POST /api/v1/speech/transcribe` -> review/edit transcript on frontend -> submit to `POST /api/v1/conversations/:conversationId/messages` (`inputType: "VOICE"`).

## Environment Configuration

See [`apps/api/.env.example`](./apps/api/.env.example) for all backend configuration variables, including:
- `SARVAM_API_KEY` (server-side only, never exposed to `apps/web`)
- `SARVAM_BASE_URL=https://api.sarvam.ai`
- `SARVAM_STT_MODEL=saaras:v4`

## Running & Testing Backend (`apps/api`)

```bash
pnpm --dir apps/api run build
pnpm --dir apps/api run lint
pnpm --dir apps/api run test
pnpm --dir apps/api run test:e2e
pnpm --dir apps/api run start:dev
```

For full endpoint and architecture details, see [`docs/APi.md`](./docs/APi.md) and [`docs/Architecture.md`](./docs/Architecture.md).
