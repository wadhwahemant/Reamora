# Reamora — API Specification

**Version:** 1.0  
**Status:** Proposed API contract  
**Architecture:** Next.js + NestJS + Python FastAPI + Sarvam AI  
**Base application API:** `/api/v1`

---

# 1. Introduction

This document defines the APIs required to build Reamora.

It covers four communication layers:

1. Frontend → NestJS backend.
2. NestJS → Sarvam AI APIs.
3. NestJS → Python FastAPI processor.
4. Internal services → PostgreSQL and Supabase Storage (`reamora-storage`).

The document separates Reamora's own endpoints from external Sarvam endpoints.

## 1.1 API principles

- REST APIs for application communication.
- JSON for standard request and response bodies.
- Multipart uploads where files are submitted directly.
- Asynchronous jobs for long-running document and audio operations.
- Server-side API calls for all AI providers.
- Consistent error response formats.
- Versioned application endpoints.
- Authentication and authorisation for private resources.

---

# 2. API Architecture

```mermaid
flowchart TD
    USER["User"]
    WEB["Next.js Frontend"]
    API["NestJS REST API"]

    subgraph SARVAM["Sarvam AI APIs"]
        DOC["Document AI"]
        CHAT["Chat Completions"]
        TTS["Bulbul TTS"]
        STT["Saaras STT"]
        EMB["Embeddings"]
        TRANS["Translation"]
    end

    PY["Python FastAPI Processor"]
    DB[("PostgreSQL + pgvector")]
    STORAGE[("Supabase Storage")]

    USER --> WEB
    WEB --> API
    API --> DB
    API --> STORAGE
    API --> PY
    PY --> DOC
    API --> CHAT
    API --> TTS
    API --> STT
    API --> EMB
    API --> TRANS
```

The frontend must never call Sarvam using a secret API key.

All Sarvam requests must pass through trusted backend services.

---

# 3. Authentication and Common Conventions

## 3.1 Authentication

Reamora uses unified **Supabase Auth + Google OAuth 2.0** managed cleanly by NestJS.

Requests authenticate using either:
- `Authorization: Bearer <SUPABASE_ACCESS_TOKEN>`, or
- HTTP-only `reamora_access_token` cookie (`SameSite=Lax` in same-site dev, `SameSite=None; Secure` cross-site) set on login, signup, and Google OAuth completion.

NestJS validates both bearer JWTs and HTTP-only session cookies before accessing protected resources.

## 3.2 Common headers

```http
Content-Type: application/json
Authorization: Bearer <SUPABASE_ACCESS_TOKEN>
```

File upload requests may use multipart form data or signed R2 upload URLs.

## 3.3 Response format

Successful response:

```json
{
  "success": true,
  "data": {},
  "message": "Request completed successfully"
}
```

Error response:

```json
{
  "success": false,
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "The requested book was not found"
  }
}
```

## 3.4 Common HTTP status codes

| Status | Meaning |
|---|---|
| 200 | Successful request |
| 201 | Resource created |
| 202 | Request accepted for background processing |
| 400 | Invalid request |
| 401 | Unauthenticated |
| 403 | Forbidden |
| 404 | Resource not found |
| 409 | Resource conflict |
| 413 | File too large |
| 422 | Validation failure |
| 429 | Rate limit exceeded |
| 500 | Internal server error |
| 502 | External provider failure |
| 503 | Service unavailable |

---

# 4. Reamora Application APIs

All endpoints in this section belong to our NestJS backend.

Base URL:

```text
/api/v1
```

## 4.1 Authentication APIs

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/auth/providers` | Public | Report supported login providers (`email`, `google`) |
| GET | `/auth/google` | Public | Start Google OAuth 2.0 + PKCE flow with signed CSRF cookie |
| GET | `/auth/google/callback` | Public | Verify CSRF cookie & Google `id_token`, link/provision user, set HTTP-only cookies |
| POST | `/auth/google/session` | Public (Cookie) | Exchange HTTP-only cookies for Supabase session tokens (`{ user, session, isNewUser }`) |
| POST | `/auth/signup` | Public | Create email/password account + set HTTP-only cookies |
| POST | `/auth/login` | Public | Sign in email/password + set HTTP-only cookies |
| POST | `/auth/logout` | Public | Clear HTTP-only authentication cookies |
| GET | `/auth/me` | Protected | Get current user profile |
| PATCH | `/auth/me` | Protected | Update profile |

Authentication supports Email/Password and unified Google OAuth 2.0. Existing email accounts are linked cleanly by verified email without creating duplicate user rows.

### GET /auth/me

Response:

```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "email": "user@example.com",
    "displayName": "Reader",
    "avatarUrl": null
  }
}
```

---

## 4.2 User Preferences APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/users/preferences` | Get user preferences |
| PATCH | `/users/preferences` | Update preferences |

### PATCH /users/preferences

Request:

```json
{
  "narrationSpeed": 1.0,
  "narratorId": "uuid",
  "companionMode": "BALANCED",
  "companionVoiceEnabled": true,
  "spoilerMode": "PREVENT",
  "language": "en-IN",
  "theme": "LIGHT"
}
```

---

## 4.3 Book Library APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/books` | List user's books |
| POST | `/books` | Create book record |
| GET | `/books/:bookId` | Get book details |
| PATCH | `/books/:bookId` | Update book metadata |
| DELETE | `/books/:bookId` | Delete book |
| GET | `/books/:bookId/chapters` | List chapters |
| GET | `/books/:bookId/pages` | List pages |
| GET | `/books/:bookId/segments` | Get text segments |

### GET /books

Query parameters:

```text
?page=1
&limit=20
&search=harry
&status=READY
&sort=recent
```

Response:

```json
{
  "success": true,
  "data": {
    "books": [
      {
        "id": "uuid",
        "title": "Example Book",
        "author": "Example Author",
        "coverUrl": "https://example.com/cover",
        "totalPages": 320,
        "processingStatus": "READY"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 1
    }
  }
}
```

### GET /books/:bookId

Response:

```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "title": "Example Book",
    "author": "Example Author",
    "language": "en",
    "totalPages": 320,
    "processingStatus": "READY"
  }
}
```

---

## 4.4 E-Collection Folder APIs

Local workspace folder (`E_COLLECTION_DIR`, defaulting to `<repo-root>/collections`) for downloaded PDFs displayed and parsed on `/e-collection`:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/e-collection` | List downloaded PDFs in `collections/` matched with user parsing status |
| POST | `/e-collection/upload` | Upload `.pdf` file (`multipart/form-data`) directly into `collections/` |
| POST | `/e-collection/:fileName/parse` | Import PDF into Supabase Storage & start Sarvam Document AI parsing |
| GET | `/e-collection/:fileName/pdf` | Stream inline PDF preview safely from `collections/` |

---

# 5. Book Upload and Processing APIs

## 5.1 Upload initiation

### POST /uploads/initiate

Creates a book record and an upload session.

Request:

```json
{
  "fileName": "example-book.pdf",
  "fileSize": 12500000,
  "contentType": "application/pdf"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "bookId": "uuid",
    "uploadId": "uuid",
    "uploadUrl": "SIGNED_SUPABASE_STORAGE_UPLOAD_URL",
    "expiresAt": "2026-12-25T12:00:00Z"
  }
}
```

The upload URL is generated by our storage service. It is not a Sarvam endpoint.

## 5.2 Upload completion

### POST /uploads/:uploadId/complete

Request:

```json
{
  "bookId": "uuid",
  "storageKey": "private/books/example.pdf"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "bookId": "uuid",
    "processingStatus": "QUEUED"
  }
}
```

The backend verifies that the uploaded object exists and belongs to the requesting user before starting processing.

## 5.3 Processing status

### GET /books/:bookId/processing-status

Response:

```json
{
  "success": true,
  "data": {
    "status": "PROCESSING",
    "stage": "DOCUMENT_PARSING",
    "progressPercentage": 45,
    "message": "Extracting book content"
  }
}
```

Possible statuses:

```text
UPLOADED
VALIDATING
PROCESSING
EXTRACTING
ORGANISING
GENERATING_EMBEDDINGS
READY
FAILED
```

## 5.4 Retry processing

### POST /books/:bookId/retry-processing

Starts a new processing attempt for an eligible failed book.

The backend must prevent duplicate concurrent processing.

---

# 6. Book Player APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/books/:bookId/player` | Get player information |
| GET | `/books/:bookId/chapters/:chapterId/segments` | Get chapter text segments |
| GET | `/audio/:audioSegmentId` | Get audio access information |
| POST | `/books/:bookId/progress` | Save listening progress |
| GET | `/books/:bookId/progress` | Retrieve listening progress |

## 6.1 Get player information

### GET /books/:bookId/player

Response:

```json
{
  "success": true,
  "data": {
    "book": {
      "id": "uuid",
      "title": "Example Book",
      "author": "Example Author"
    },
    "chapters": [],
    "currentProgress": {
      "chapterId": "uuid",
      "pageNumber": 1,
      "segmentId": "uuid",
      "audioOffsetSeconds": 0
    }
  }
}
```

## 6.2 Get chapter segments

### GET /books/:bookId/chapters/:chapterId/segments

Response:

```json
{
  "success": true,
  "data": {
    "chapterId": "uuid",
    "segments": [
      {
        "id": "uuid",
        "pageNumber": 1,
        "segmentIndex": 0,
        "text": "Original extracted book text..."
      }
    ]
  }
}
```

## 6.3 Save progress

### POST /books/:bookId/progress

Request:

```json
{
  "chapterId": "uuid",
  "textSegmentId": "uuid",
  "pageNumber": 12,
  "audioOffsetSeconds": 42.5,
  "progressPercentage": 15.4
}
```

Response:

```json
{
  "success": true,
  "message": "Listening progress saved"
}
```

The backend validates that the referenced segment and audio position belong to the requested book.

---

# 7. Narration APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/narrators` | List available narrators |
| GET | `/narrators/:narratorId` | Get narrator details |
| POST | `/narrators/:narratorId/preview` | Generate or retrieve preview |
| POST | `/books/:bookId/narration` | Request narration |
| GET | `/audio/:audioSegmentId/status` | Get generation status |

## 7.1 Request narration

### POST /books/:bookId/narration

Request:

```json
{
  "textSegmentId": "uuid",
  "narratorId": "uuid",
  "languageCode": "en-IN"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "audioSegmentId": "uuid",
    "status": "PENDING"
  }
}
```

The backend checks for an existing reusable audio segment before generating another one.

## 7.2 Narration generation

The backend:

1. Retrieves the original text segment.
2. Retrieves narrator configuration.
3. Checks text length.
4. Calls Sarvam Bulbul.
5. Decodes the returned audio.
6. Stores audio in Supabase Storage (`reamora-storage`).
7. Saves audio metadata.
8. Returns an authorised playback URL.

---

# 8. Story Companion APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/books/:bookId/conversations` | Create conversation |
| GET | `/books/:bookId/conversations` | List conversations |
| GET | `/conversations/:conversationId` | Get conversation |
| GET | `/conversations/:conversationId/messages` | Get messages |
| POST | `/conversations/:conversationId/messages` | Send message |
| DELETE | `/conversations/:conversationId` | Delete conversation |

## 8.1 Create conversation

### POST /books/:bookId/conversations

Request:

```json
{
  "title": "Discussing the story",
  "companionMode": "BALANCED",
  "spoilerPermission": false
}
```

## 8.2 Send a message

### POST /conversations/:conversationId/messages

Request:

```json
{
  "content": "Why did the main character leave?",
  "inputType": "TEXT",
  "currentPage": 42,
  "currentSegmentId": "uuid",
  "responseMode": "TEXT"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "userMessageId": "uuid",
    "assistantMessageId": "uuid",
    "content": "The character leaves because...",
    "audioStatus": "NOT_REQUESTED"
  }
}
```

### Internal processing

1. Validate conversation ownership.
2. Retrieve the current reading position.
3. Generate query embedding.
4. Search relevant book passages.
5. Apply spoiler restrictions.
6. Send context to Sarvam 105B.
7. Store the response.
8. Optionally generate spoken output using Bulbul.

The frontend never directly controls the retrieval boundary.

---

# 9. Speech & Voice Input APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/v1/speech/transcribe` | Transcribe user speech via Sarvam Saaras (`saaras:v4`) |
| POST | `/api/v1/voice/transcribe` | Legacy alias for speech transcription |
| POST | `/api/v1/voice/dictate` | Convert speech into cleaned text (`saaras:v3`) |

## 9.1 Transcribe speech for Story Companion

### POST /api/v1/speech/transcribe

Transcribes an uploaded audio clip (`multipart/form-data`) using **Sarvam Saaras** (`SARVAM_STT_MODEL`, default `saaras:v4`). Transcription and AI answer generation are intentionally separate operations so the frontend can display and let the reader edit the transcript before calling `POST /api/v1/conversations/:conversationId/messages` (`inputType: "VOICE"`).

- **Authentication:** `Authorization: Bearer <supabase_jwt>`
- **Rate limit:** User-scoped sliding window (`20` requests / `60s` by default via `SPEECH_RATE_LIMIT_MAX_REQUESTS`, `SPEECH_RATE_LIMIT_WINDOW_MS`)
- **Max file size:** `25 MB` (`SPEECH_MAX_AUDIO_BYTES`, default `26214400`)
- **Supported audio formats (per Sarvam STT):** WAV, MP3, AAC, AIFF, OGG, OPUS, FLAC, MP4/M4A, AMR, WMA, WebM, and raw PCM (`pcm_s16le`)

#### Multipart Form Fields

| Field | Type | Required | Description |
|---|---|---|---|
| `file` (or `audio`) | File | Yes | Audio recording buffer (`audio/wav`, `audio/mpeg`, `audio/webm`, `audio/ogg`, `audio/flac`, `audio/pcm`, etc.) |
| `mode` | String | No | `transcribe` (default), `codemix` (Hinglish), `verbatim`, `translit`, or `translate` |
| `languageCode` / `language_code` | String | No | BCP-47 tag (`en-IN`, `hi-IN`, or `unknown` for automatic language detection — defaults to `unknown`) |
| `prompt` | String | No | Optional contextual hints or book/character names to bias recognition |
| `bookId` | UUID | No | Optional owned book UUID for AI telemetry attribution |

#### Response (`200 OK`)

```json
{
  "success": true,
  "data": {
    "transcript": "Explain this chapter to me.",
    "language_code": "en-IN",
    "language_probability": 0.99,
    "model": "saaras:v4",
    "mode": "transcribe",
    "request_id": "20261226_12345678"
  },
  "message": "Speech transcribed successfully"
}
```

#### Language & Security Guarantees

- Supports English (`en-IN`), Hindi (`hi-IN`), and Hinglish (`codemix` / `unknown`), preserving `language_code` and `language_probability` without forcing translation.
- `SARVAM_API_KEY` stays strictly server-side (`api-subscription-key` header in `SarvamHttpService`).
- Audio uploads are validated in memory, forwarded directly to Sarvam, never stored permanently, and neither audio bytes nor transcript text are written to telemetry logs.
- Error codes: `MISSING_AUDIO_FILE` (`400`), `EMPTY_AUDIO_FILE` (`400`), `INVALID_AUDIO_FILE` (`400`), `UNSUPPORTED_AUDIO_FORMAT` (`415`), `FILE_TOO_LARGE` (`413`), `SAARAS_EMPTY_TRANSCRIPT` (`422`), `SPEECH_RATE_LIMITED` (`429`), `SARVAM_RATE_LIMITED` (`429`), `SARVAM_AUTH_ERROR` (`502`), `SARVAM_API_KEY_MISSING` (`503`), `SARVAM_TIMEOUT` (`504`).

## 9.2 Paid Interactive Voice Conversation Mode

- `GET /api/v1/speech/conversation/access`: Checks `voice_conversation_access` for active developer-team or paid pass entitlement (`₹200 / 1 month`, `₹500 / 3 months`, `₹2,000 / 1 year`).
- `POST /api/v1/speech/conversation/start`: Requires active entitlement (`403` otherwise); saves only an opening context summary in `voice_conversation_sessions`.
- `POST /api/v1/speech/conversation/turn`: Processes live spoken turn through `Saaras -> Sarvam 105B -> Bulbul` and increments `turn_count` without persisting full per-turn chat transcripts.

---

# 10. Search and Translation APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/books/:bookId/search` | Search book content |
| POST | `/books/:bookId/translate` | Translate a passage |
| GET | `/translations/:translationId` | Retrieve translation |

## 10.1 Book search

### GET /books/:bookId/search

Query:

```text
?q=character motivation
&page=1
&limit=10
```

Search can combine keyword search and semantic retrieval.

Results must respect the user's book ownership and spoiler boundary.

## 10.2 Translate passage

### POST /books/:bookId/translate

Request:

```json
{
  "textSegmentId": "uuid",
  "targetLanguageCode": "hi-IN"
}
```

Response:

```json
{
  "success": true,
  "data": {
    "translationId": "uuid",
    "translatedText": "अनुवादित पाठ",
    "targetLanguageCode": "hi-IN"
  }
}
```

Original text must remain unchanged.

---

# 11. Sarvam AI External API Integrations

All endpoints in this section are external Sarvam APIs.

**Base URL:**

```text
https://api.sarvam.ai
```

Official API documentation:

https://docs.sarvam.ai/

## 11.1 Authentication

Sarvam API requests use an API subscription key.

Recommended header:

```http
api-subscription-key: YOUR_SARVAM_API_KEY
```

Some speech, translation and chat APIs also support:

```http
Authorization: Bearer YOUR_SARVAM_API_KEY
```

For Document AI, use `api-subscription-key`; Bearer authentication is not supported for that API family.

Store the key in backend environment variables:

```env
SARVAM_API_KEY=
```

Never expose this key in frontend code, browser requests or public repositories.

---

# 12. Sarvam Document AI APIs

Document AI is responsible for book parsing and document intelligence.

Official overview:

https://docs.sarvam.ai/doc-ai/getting-started/overview

## 12.1 Parse a document

**Method:** POST

**Endpoint:**

```text
https://api.sarvam.ai/doc-ai/v1/job/parse
```

Purpose:
- Extract complete document content.
- Preserve reading order.
- Return Markdown, HTML or JSON.
- Process printed and scanned pages.

Important request options:

| Parameter | Purpose |
|---|---|
| language | Document language |
| output_format | `md`, `html` or `json` |
| content_type | `printed`, `handwritten` or `mixed` |
| digital_text | Read the PDF's digital text layer |
| source_url | HTTPS source document URL |
| webhook_url | Completion notification URL |

Example conceptual request:

```json
{
  "language": "en-IN",
  "output_format": "md",
  "content_type": "printed",
  "digital_text": true
}
```

The document itself is supplied using the documented file-upload or source URL mechanism.

**Important constraints:**
- One Parse request supports up to 20 pages.
- Larger books must be divided into batches.
- Set the document language explicitly.
- Parse jobs are asynchronous.

The example above illustrates configuration fields; the actual file transport must follow the official SDK or multipart request contract.

## 12.2 Document Extract

**Method:** POST

```text
https://api.sarvam.ai/doc-ai/v1/job/extract
```

Purpose:
- Extract specified fields.
- Retrieve structured metadata.
- Return structured results with field-level information.

Reamora usage:
- Book title.
- Author.
- ISBN.
- Publisher.
- Publication information where present.

Use only when the extraction schema is defined. Parse remains the primary operation for extracting complete book content.

## 12.3 Document Split

**Method:** POST

```text
https://api.sarvam.ai/doc-ai/v1/job/split
```

Purpose:
- Identify separate documents inside a combined PDF.
- Return document boundaries and original page references.

Reamora usage:
- Optional import workflow for PDFs containing multiple separate books or documents.

Do not confuse Document Split with splitting a long book into smaller API batches. Long-document batching remains our own Python processing responsibility.

## 12.4 Document Classify

**Method:** POST

```text
https://api.sarvam.ai/doc-ai/v1/job/classify
```

Purpose:
- Identify document type.
- Return classification and reasoning information.

Reamora usage:
- Classify novels, textbooks, research documents and other supported categories where the configured classification supports them.

## 12.5 Document Translation

**Method:** POST

```text
https://api.sarvam.ai/translate/document/jobs
```

Purpose:
- Translate entire supported documents.
- Preserve document layout.

Reamora usage:
- Optional full-document translation.

For selected paragraphs and short passages, use the text translation API instead.

## 12.6 Document AI job lifecycle

All Document AI operations are asynchronous.

```text
Submit job
    ↓
Receive job_id
    ↓
Poll job status
    ↓
Retrieve results
    ↓
Download output where applicable
```

Documented endpoints:

```http
POST /doc-ai/v1/job/{parse|extract|split|classify}

GET /doc-ai/v1/job/{job_id}/status

GET /doc-ai/v1/job/{job_id}/results

GET /doc-ai/v1/job/{job_id}/download-url
```

The exact output retrieval method depends on the operation.

Python must preserve the original page references when combining batches.

---

# 13. Sarvam Chat Completions — Story Companion

**Recommended API:** Chat Completions V2.

Official documentation:

https://docs.sarvam.ai/api-reference/chat/chat-completions-v2

**Method:** POST

```text
https://api.sarvam.ai/v2/chat/completions
```

### Model IDs

| Model ID | Purpose |
|---|---|
| `sarvam-105b` | Main Story Companion |
| `sarvam-105b-conversations` | Conversational and voice-oriented workloads |

Use `sarvam-105b` as the initial primary model.

### Request example

```json
{
  "model": "sarvam-105b",
  "messages": [
    {
      "role": "system",
      "content": "You are Reamora's book companion. Answer using the supplied book context."
    },
    {
      "role": "user",
      "content": "Why did the character leave?"
    }
  ],
  "temperature": 0.4,
  "max_tokens": 1024
}
```

The request is OpenAI-compatible. The example is a minimal conceptual request; production requests must include retrieved book context and the appropriate supported parameters.

### Streaming

The API supports optional streaming using:

```json
{
  "stream": true
}
```

Reamora can use streaming for faster Story Companion responses.

### Context handling

The backend must:
- Retrieve relevant book passages.
- Enforce spoiler restrictions.
- Limit unnecessary conversation history.
- Avoid sending the entire book with every question.
- Record model usage where available.

---

# 14. Sarvam Bulbul — Text-to-Speech

Official documentation:

https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/rest-api

## 14.1 REST API

**Method:** POST

```text
https://api.sarvam.ai/text-to-speech
```

Recommended model:

```text
bulbul:v4-flash
```

### Request example

```json
{
  "text": "Welcome to Reamora.",
  "model": "bulbul:v4-flash",
  "language_code": "en-IN",
  "speaker": "simran_en_customer",
  "pace": 1.0,
  "pitch": 0.0,
  "loudness": 1.0,
  "temperature": 0.6,
  "speech_sample_rate": 22050
}
```

### Important parameters

| Parameter | Purpose |
|---|---|
| text | Text to narrate |
| model | TTS model |
| language_code | Language |
| speaker | Voice persona |
| pace | Speaking speed |
| pitch | Pitch adjustment |
| loudness | Output volume |
| temperature | Expressiveness |
| output_audio_codec | Audio format |
| speech_sample_rate | Sample rate |

### Limits

- REST text limit: 2,500 characters.
- HTTP streaming text limit: 3,500 characters.
- REST response contains base64-encoded audio.
- Always specify the speaker explicitly.

### Response example

```json
{
  "request_id": "request-id",
  "audios": [
    "BASE64_ENCODED_AUDIO"
  ]
}
```

The backend must decode the audio and store it in Cloudflare R2.

## 14.2 HTTP streaming

**Method:** POST

```text
https://api.sarvam.ai/text-to-speech/stream
```

Use when audio should begin arriving before the full synthesis completes.

The response is a raw audio stream, not a JSON object containing base64 audio.

### Reamora usage

- REST for generating and caching book narration segments.
- HTTP streaming for interactive companion speech where appropriate.
- WebSocket only if a future real-time voice workflow needs a persistent connection.

---

# 15. Sarvam Embeddings — Token Factory

Official documentation:

https://docs.sarvam.ai/api/token-factory/embeddings-api

**Method:** POST

```text
https://api.sarvam.ai/v2/embeddings
```

Model:

```text
embeddinggemma-2
```

### Request example

```json
{
  "model": "embeddinggemma-2",
  "input": [
    "title: none | text: The character entered the room.",
    "task: search result | query: Why did the character enter?"
  ]
}
```

The endpoint follows the OpenAI embeddings API format.

### Response

Returns one embedding vector for each input, in input order.

EmbeddingGemma 2 produces:
- 768-dimensional vectors.
- Unit-length vectors.
- Text embeddings suitable for semantic search and RAG.

### Reamora usage

1. Extract book text.
2. Divide text into chunks.
3. Apply the appropriate document prefix.
4. Generate embeddings.
5. Store vectors in pgvector.
6. Embed user questions.
7. Search relevant book passages.

The database vector column must use the verified 768-dimensional output.

---

# 16. Saaras — Speech-to-Text

Official documentation:

https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api

**Method:** POST

```text
https://api.sarvam.ai/speech-to-text
```

Content type:

```text
multipart/form-data
```

Recommended model:

```text
saaras:v4
```

### Reamora usage

- Convert spoken questions into text.
- Enable voice-based Story Companion interaction.
- Support supported Indian languages and English.
- Preserve the raw transcription where required.

### Constraints

- REST API is intended for audio clips up to 30 seconds.
- Longer recordings should use the Batch API.
- Live voice input can use the Realtime API.

The exact multipart fields must follow the official Speech-to-Text API reference.

---

# 17. Dictate — Speech-to-Text with Text Cleanup

Official documentation:

https://docs.sarvam.ai/api/api-guides-tutorials/dictate/overview

Reamora usage:
- Convert spoken questions into polished text.
- Improve recognition of names and terminology using contextual vocabulary.
- Return the raw transcript alongside cleaned text.

Dictate is separate from Saaras.

Use Saaras when an accurate transcript is required. Use Dictate when the user wants a cleaned-up question.

**Implementation status:** Endpoint request schema and supported modes must be taken from the current Dictate API reference before implementation. Do not assume its endpoint or multipart fields from the Saaras contract.

---

# 18. Sarvam Text Translation — Mayura / Sarvam Translate

Official documentation:

https://docs.sarvam.ai/api-reference/text/translate-text

**Method:** POST

```text
https://api.sarvam.ai/translate
```

### Request example

```json
{
  "input": "Hello, how are you?",
  "source_language_code": "en-IN",
  "target_language_code": "hi-IN",
  "model": "mayura:v1"
}
```

### Response example

```json
{
  "request_id": "request-id",
  "translated_text": "नमस्ते, आप कैसे हैं?",
  "source_language_code": "en-IN"
}
```

### Reamora usage

- Translate selected book passages.
- Translate Story Companion explanations.
- Provide multilingual explanations.

Use Document Translation for whole files rather than sending entire PDFs to the short-text endpoint.

---

# 19. Additional Sarvam Integrations

These are planned capabilities, not yet frozen API contracts.

| Product | Proposed Reamora usage | API specification status |
|---|---|---|
| Sarvam Prism | Structured classification and scoring | Verify exact endpoint and schema |
| Content Studio | Audio content creation and dubbing | Verify product-specific API access |
| Voice Agents | Hands-free book companion | Verify agent API, sessions and context integration |
| Instant Voice Cloning | Personal narrator | Verify consent, access and voice-library API |
| Cowork | Internal operations | Not a core application API |

These integrations must be documented from their respective official API references before implementation.

Do not create placeholder URLs or assume that a product's dashboard functionality is automatically available through a public API.

---

# 20. Python FastAPI Internal APIs

The Python service handles document processing.

Internal service base URL:

```text
http://processor:8000
```

This is an internal deployment address, not a public production URL.

## 20.1 Health check

### GET /health

Response:

```json
{
  "status": "healthy",
  "service": "reamora-processor"
}
```

## 20.2 Process a PDF

### POST /internal/documents/process

Request:

```json
{
  "jobId": "uuid",
  "bookId": "uuid",
  "storageKey": "private/books/example.pdf",
  "language": "en-IN",
  "outputFormat": "md"
}
```

Response:

```json
{
  "success": true,
  "jobId": "uuid",
  "status": "QUEUED"
}
```

The processor retrieves the private file from R2 and executes the parsing pipeline.

## 20.3 Get processing status

### GET /internal/documents/jobs/:jobId

Response:

```json
{
  "jobId": "uuid",
  "status": "PROCESSING",
  "stage": "DOCUMENT_PARSING",
  "progressPercentage": 45
}
```

## 20.4 Cancel processing

### POST /internal/documents/jobs/:jobId/cancel

Cancels an eligible processing job where cancellation is supported.

All internal endpoints require service-to-service authentication.

---

# 21. Backend Module Responsibilities

| Module | Responsibility |
|---|---|
| AuthModule | User authentication |
| UsersModule | Profiles and preferences |
| BooksModule | Book management |
| UploadsModule | File upload coordination |
| ProcessingModule | Document processing coordination |
| NarrationModule | Narration generation |
| AudioModule | Audio metadata and access |
| CompanionModule | AI conversations |
| EmbeddingsModule | Vector generation and retrieval |
| SearchModule | Book search |
| TranslationModule | Passage translation |
| NarratorsModule | Narrator configurations |
| ProgressModule | Listening progress |
| SarvamModule | Provider integration adapters |
| JobsModule | Background job management |
| StorageModule | Modular object storage (`SupabaseStorageProvider` for `reamora-storage`) |

---

# 22. Sarvam Integration Adapter Architecture

Do not scatter direct HTTP requests throughout the application.

Create provider-specific services behind internal interfaces.

Suggested structure:

```text
apps/api/src/sarvam/
│
├── sarvam.module.ts
│
├── document-ai/
│   ├── document-ai.service.ts
│   ├── document-ai.client.ts
│   └── document-ai.types.ts
│
├── llm/
│   ├── sarvam-llm.service.ts
│   ├── sarvam-llm.client.ts
│   └── sarvam-llm.types.ts
│
├── bulbul/
│   ├── bulbul.service.ts
│   ├── bulbul.client.ts
│   └── bulbul.types.ts
│
├── embeddings/
│   ├── embeddings.service.ts
│   └── embeddings.types.ts
│
├── saaras/
│   ├── saaras.service.ts
│   └── saaras.types.ts
│
└── translate/
    ├── translate.service.ts
    └── translate.types.ts
```

Benefits:
- Centralised authentication.
- Easier API version changes.
- Consistent error handling.
- Easier testing.
- Provider replacement if required.
- Clear separation between application logic and external APIs.

---

# 23. Environment Variables

Example `.env.example`:

```env
# Application
NODE_ENV=development
PORT=5000
WEB_URL=http://localhost:3000

# Database
DATABASE_URL=
DIRECT_URL=

# Supabase Auth & Storage
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_JWT_SECRET=
SUPABASE_JWT_AUDIENCE=authenticated
SUPABASE_STORAGE_BUCKET=reamora-storage
STORAGE_SIGNED_URL_TTL_SECONDS=900

# Sarvam
SARVAM_API_KEY=
SARVAM_BASE_URL=https://api.sarvam.ai
SARVAM_LLM_MODEL=sarvam-105b
SARVAM_TTS_MODEL=bulbul:v4-flash
SARVAM_EMBEDDING_MODEL=embeddinggemma-2
SARVAM_STT_MODEL=saaras:v4
SARVAM_REQUEST_TIMEOUT_MS=45000
SPEECH_MAX_AUDIO_BYTES=26214400
SPEECH_RATE_LIMIT_MAX_REQUESTS=20
SPEECH_RATE_LIMIT_WINDOW_MS=60000

# Python processor
PROCESSOR_BASE_URL=
PROCESSOR_SERVICE_TOKEN=

# Background jobs
TRIGGER_SECRET_KEY=
TRIGGER_API_URL=
```

Never commit real secrets to GitHub.

Do not expose service-role credentials or provider keys to the frontend.

---

# 24. Error Handling and Retry Strategy

## 24.1 Application errors

Use consistent error codes.

| Error code | Meaning |
|---|---|
| BOOK_NOT_FOUND | Book does not exist |
| BOOK_NOT_READY | Processing incomplete |
| INVALID_PDF | Invalid document |
| PROCESSING_FAILED | Document processing failure |
| AUDIO_GENERATION_FAILED | TTS failure |
| COMPANION_REQUEST_FAILED | LLM failure |
| SPOILER_ACCESS_DENIED | Content access restriction |
| STORAGE_ERROR | File storage failure |
| RATE_LIMIT_EXCEEDED | Request limit reached |

## 24.2 External provider errors

When Sarvam returns an error:

1. Record the HTTP status and safe error details.
2. Do not expose provider credentials or internal stack traces.
3. Retry transient failures with exponential backoff.
4. Avoid automatic retries for invalid requests.
5. Track provider request IDs when returned.
6. Update associated job status.
7. Notify the frontend with a meaningful application error.

## 24.3 Idempotency

For expensive operations:
- Prevent duplicate document parsing jobs.
- Reuse completed audio segments.
- Reuse embeddings when source content has not changed.
- Use stable job IDs.
- Store provider request IDs.
- Make retries safe.

---

# 25. Rate Limits and Usage Management

The backend must track:
- PDF pages processed.
- Document AI requests.
- TTS characters generated.
- LLM token usage.
- Embedding input tokens.
- Speech input duration.
- Translation requests.
- Per-user AI usage.

Provider limits must be configurable rather than hard-coded into frontend logic.

Respect Sarvam's current API rate limits and subscription quotas.

---

# 26. API Testing Strategy

### Frontend APIs
- Authentication.
- Book library.
- Upload workflow.
- Player and progress.
- Companion interactions.

### Sarvam integrations
- Document AI parsing.
- Extract and classification.
- Bulbul audio generation.
- 105B responses.
- Embedding generation.
- Saaras transcription.
- Dictate cleanup.
- Translation.

### Python service
- PDF validation.
- Page splitting.
- Batch ordering.
- Document parsing.
- Error recovery.

### Testing tools

| Tool | Purpose |
|---|---|
| Vitest | Unit tests |
| Jest / Supertest | NestJS API tests |
| Pytest | Python service tests |
| Playwright | End-to-end tests |
| Postman / Bruno | API manual testing |

Use mocked provider responses for ordinary automated tests. Run separate controlled integration tests against real Sarvam APIs.

---

# 27. Official Sarvam Documentation

The following documentation is the source of truth for external request contracts.

| Integration | Official documentation |
|---|---|
| Authentication | https://docs.sarvam.ai/api-reference/authentication |
| Document AI overview | https://docs.sarvam.ai/doc-ai/getting-started/overview |
| Document Parse | https://docs.sarvam.ai/doc-ai/parse/overview |
| Chat Completions V2 | https://docs.sarvam.ai/api-reference/chat/chat-completions-v2 |
| Bulbul REST | https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/rest-api |
| Bulbul streaming | https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/streaming-api/http-stream |
| Embeddings | https://docs.sarvam.ai/api/token-factory/embeddings-api |
| Saaras Speech-to-Text | https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api |
| Dictate | https://docs.sarvam.ai/api/api-guides-tutorials/dictate/overview |
| Text Translation | https://docs.sarvam.ai/api-reference/text/translate-text |
| Document Translation | https://docs.sarvam.ai/api/api-guides-tutorials/document-ai/overview |

Documentation must be rechecked before implementation because API contracts, supported models and limits can change.

---

# 28. Implementation Priority

## Phase 1 — Core APIs

- Authentication.
- User preferences.
- Book upload.
- Book library.
- Document processing.
- Book chapters and text segments.

## Phase 2 — Narration

- Narrator list.
- Narration generation.
- Audio storage.
- Audio playback.
- Listening progress.

## Phase 3 — Story Companion

- Conversation creation.
- Message APIs.
- Embeddings.
- Semantic retrieval.
- Sarvam 105B.
- Spoiler protection.
- Bulbul spoken responses.

## Phase 4 — Voice and Translation

- Saaras.
- Dictate.
- Text translation.
- Multilingual narration.

## Phase 5 — Additional Sarvam capabilities

- Prism.
- Content Studio.
- Voice Agents.
- Voice cloning.

Only implement these after verifying their API availability, schemas and actual product requirements.

---

# 29. Final API Architecture Direction

Reamora will expose its own versioned REST API through NestJS.

The Python FastAPI service will handle document processing and communicate with Sarvam Document AI.

Sarvam APIs will provide:
- Document intelligence.
- Language model responses.
- Text-to-speech.
- Embeddings.
- Speech-to-text.
- Translation.

PostgreSQL stores structured data and retrieval metadata. Supabase Storage (`reamora-storage`, behind a modular `StorageProvider` interface) stores original PDFs and generated audio.

All external AI calls will remain server-side, with provider adapters, usage tracking, retries and consistent error handling.

**This document defines the proposed application contracts and the verified external API operations. Exact request schemas for integrations marked as pending must be copied from their current official API references before production implementation.**