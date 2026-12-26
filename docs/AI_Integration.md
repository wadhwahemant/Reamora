# Reamora — AI Integration Specification

## 1. Overview

Reamora is built around AI-powered book consumption.

The AI architecture enables users to:
- Upload and process books.
- Extract text from digital and scanned PDFs.
- Listen to books through natural AI narration.
- Follow along with synchronised text.
- Ask questions about books.
- Discuss characters, plots and themes.
- Interact through text and voice.
- Translate book passages.
- Discover different narrator experiences.

**Sarvam AI will be our primary AI provider.**

The system will use Sarvam's document intelligence, language models, text-to-speech, embeddings, speech recognition and translation capabilities.

### Primary integrations

| Sarvam product | Reamora responsibility | Status |
|---|---|---|
| Bulbul (`bulbul:v4-flash`) | AI narration (Narrator voice preview & Book Player) | **Implemented** |
| Document AI (Parse) | PDF parsing and text extraction | **Implemented (Parse ≤ 20 pages)** |
| Sarvam 105B | Story Companion (Streaming chat & spoiler shield) | **Implemented** |
| Embeddings (`embeddinggemma-2`) | Semantic retrieval (IndexedDB RAG) | **Implemented** |
| Saaras | Speech-to-text | Planned (Phase 8) |
| Dictate | Cleaned speech input | Planned (Phase 8) |
| Mayura / Translate | Translation | Planned (Phase 8) |
| Prism | Structured classification | Planned (Phase 8) |
| Content Studio | Audio content creation | Planned (Phase 8) |
| Voice Agents | Conversational voice experience | Planned (Phase 8) |

---

## 1.1 Implemented Integration — Sarvam Bulbul v4 Flash (Live)

The first live Sarvam AI integration in Reamora is **Text-to-Speech Narrator Preview** on the Explore Narrators screen (`/narrators`).

| Property | Value |
|---|---|
| **Model** | `bulbul:v4-flash` |
| **Upstream Endpoint** | `POST https://api.sarvam.ai/text-to-speech` |
| **Authentication** | Server-side `api-subscription-key` header |
| **Environment Variable** | `SARVAM_API_KEY` (server-only, never exposed to browser) |
| **Next.js Route Handler** | `POST /api/sarvam/tts` (`apps/web/src/app/api/sarvam/tts/route.ts`) |
| **Frontend Integration** | `NarratorPreviewPanel` & `NarratorsView` (`apps/web/src/features/narrators/`) |

### Request & Response Handling
- **Input validation:** `POST /api/sarvam/tts` validates `text` (non-empty, max 2,500 characters per Sarvam REST limits), `language_code` (BCP-47, e.g. `en-IN`, `hi-IN`), and `speaker` (verified Bulbul v4 persona IDs such as `simran_en_customer`, `shubh_enhi_ads`, `kavya_hi_conversational`, `ishita_hi_devotional`).
- **Upstream call:** Sends `{ text, language_code, model: "bulbul:v4-flash", speaker, output_audio_codec: "mp3" }` to `https://api.sarvam.ai/text-to-speech` using `process.env.SARVAM_API_KEY`.
- **Response:** Extracts the base64 MP3 payload from `audios[0]` and returns `{ audioBase64, mimeType: "audio/mpeg", requestId, model, speaker, languageCode }` to the browser for `<audio>` playback (Play, Pause, Replay).
- **Error handling:** Missing `SARVAM_API_KEY` returns `503`; validation errors return `400`; upstream `429` rate limits and API/network errors return structured JSON `{ error: { code, message } }`.

### Known Limitations (Stage 1)
- Only short narrator preview samples (≤ 2,500 characters) are synthesised on demand.
- Full-book PDF extraction, chunked chapter narration, and R2 audio caching are deferred to Phase 8.
- Sections 2–12 below describe the **planned** full-stack architecture for Phase 8.

---

## 1.2 Implemented Integration — Sarvam Document AI Parse

The second live Sarvam AI integration in Reamora is **PDF Parsing** inside the `Upload a Book` dialog (`UploadDialog` & `ParsedBookPreview`).

| Property | Value |
|---|---|
| **Upstream Endpoints** | `POST https://api.sarvam.ai/doc-ai/v1/job/parse`<br>`GET https://api.sarvam.ai/doc-ai/v1/job/{job_id}/status`<br>`GET https://api.sarvam.ai/doc-ai/v1/job/{job_id}/download-url`<br>`GET https://api.sarvam.ai/doc-ai/v1/job/{job_id}/results?format=md` |
| **Authentication** | Server-side `api-subscription-key` header (`SARVAM_API_KEY`) |
| **Next.js Route Handlers** | `POST /api/sarvam/doc-ai/parse`<br>`GET /api/sarvam/doc-ai/jobs/[jobId]/status`<br>`GET /api/sarvam/doc-ai/jobs/[jobId]/results` |
| **Server Service & ZIP Utility** | `apps/web/src/services/server/sarvam-doc-ai.ts`, `apps/web/src/lib/zip.ts` |
| **Frontend Client & UI** | `apps/web/src/services/document-ai.service.ts`, `UploadDialog.tsx`, `ParsedBookPreview.tsx` |

### Supported Input & Validation
- Accepts `.pdf` files (`application/pdf` + `%PDF-` header check).
- Rejects empty files (`0` bytes) and files exceeding **100 MiB**.
- Enforces Sarvam Parse's **20-page limit** without silent truncation or automatic splitting.

### Language & Result Format
- Uses the `language` multipart field (default `en-IN`, selectable across `en-IN`, `hi-IN`, and supported Indic BCP-47 codes).
- Requests `output_format: "md"` (structured Markdown preserving headings, paragraphs, lists, tables, and reading order).
- Unpacks ZIP archives returned via `download-url` using Node's built-in `zlib` (`extractZipEntries`) to extract the `.md` output and `manifest.json` / `metadata/page_*.json` page counts, with fallback to `/results?format=md`.

### Async Job Lifecycle & Error Handling
- Frontend polls `/api/sarvam/doc-ai/jobs/[jobId]/status` every **5 seconds** (honouring `Retry-After` on `429`), up to a bounded maximum attempt limit.
- Stops polling on terminal states: `completed`, `partially_completed` (surfaced with an explicit warning), `failed`, and `rejected`.
- Missing `SARVAM_API_KEY` returns `503`; invalid/oversized PDFs return `400`/`413`/`422`; upstream errors return structured JSON `{ error: { code, message } }` with UI retry support.

### Known Limitations (Stage 1)
- Restricted to PDFs of **20 pages or fewer** (no automatic PDF splitting yet; deferred to Phase 8 Python processor).
- Extracted Markdown is chunked into ordered segments (≤ 2,200 characters per segment) via `parseMarkdownToBookSegments` and persisted in browser `localStorage` (`reamora-library-v1`) without database persistence.

---

## 1.3 Implemented Integration — End-to-End Book Player (`/player/[bookId]`)

The Book Player connects **Sarvam Document AI Parse** and **Sarvam Bulbul v4 Flash** into one continuous reading and listening workflow:

- **Working Functionality:**
  - Uploading a PDF (≤ 20 pages) in `UploadDialog` parses it via Document AI, chunks the Markdown into ordered segments preserving original wording, and opens `/player/[bookId]`.
  - `BookReaderPage` displays the extracted book in a typeset warm-ivory reader with active segment highlighting and section navigation.
  - `useBookNarration` generates real MP3 audio segment-by-segment via `POST /api/sarvam/tts`, caches audio per `(segmentId, narratorId)` so pause/resume and speed changes (`0.75×–2.0×`) do not regenerate audio, auto-advances across segments, and supports switching narrators mid-book without losing reading position.
  - Reading position (`segmentIndex`, `narratorId`, `playbackSpeed`) is persisted in browser `localStorage` and restored on return.
- **Partially Implemented / Stage 1 Scope:**
  - Synchronisation is segment-level (paragraph/heading), not word-level.
  - Persistence uses browser `localStorage` rather than PostgreSQL/Cloudflare R2 (deferred to Phase 8).

---

## 1.4 Implemented Integration — Story Companion (`sarvam-105b`)

The third live Sarvam AI integration in Reamora is the **AI Story Companion** inside the Book Player (`/player/[bookId]`).

| Property | Value |
|---|---|
| **Model** | `sarvam-105b` |
| **Upstream Endpoint** | `POST https://api.sarvam.ai/v2/chat/completions` |
| **Authentication** | Server-side `api-subscription-key` header (`SARVAM_API_KEY`) |
| **Next.js Route Handler** | `POST /api/sarvam/story-companion` (`apps/web/src/app/api/sarvam/story-companion/route.ts`) |
| **Context & Spoiler Guard** | `apps/web/src/lib/companion-context.ts` (`buildCompanionContext`) |
| **Frontend Hook & UI** | `useStoryCompanion`, `StoryCompanionDrawer` (`apps/web/src/features/companion/`) |

### Request, Streaming & Context Retrieval
- `buildCompanionContext` selects the current segment, immediate neighbours, and keyword-matched segments from the parsed book (up to 12,000 characters, preserving original wording, section titles, and page numbers).
- `POST /api/sarvam/story-companion` validates the payload with `zod`, sends `{ model: "sarvam-105b", messages, stream: true, temperature: 0.4, max_tokens: 1024 }` with a 45s timeout, and streams SSE tokens (`data: {"token":"..."}`) back to the drawer.

### Spoiler Protection Architecture
- `useLibraryStore` tracks `furthestSegmentIndex` per `bookId`.
- When `spoilerProtectionEnabled` is `true` (default), `buildCompanionContext` slices `segments.slice(0, Math.max(currentSegmentIndex, furthestSegmentIndex) + 1)` **before** retrieval and **never** sends future segments to the API route or Sarvam 105B.
- Readers can explicitly toggle spoiler protection on/off in `StoryCompanionDrawer`, with the current state always visible.

### Known Limitations (Stage 1)
- Uses IndexedDB (`reamora-vectors-v1`) rather than PostgreSQL + `pgvector` (deferred to Phase 8).
- Conversation threads are persisted per `bookId` in browser `localStorage` (`reamora-library-v1`).

---

## 1.5 Implemented Integration — Sarvam Embeddings & Semantic RAG (`embeddinggemma-2`)

| Property | Value |
|---|---|
| **Model** | `embeddinggemma-2` (768-dimensional unit-length float vectors) |
| **Upstream Endpoint** | `POST https://api.sarvam.ai/v2/embeddings` |
| **Authentication** | Server-side `api-subscription-key` header (`SARVAM_API_KEY`) |
| **Next.js Route Handler** | `POST /api/sarvam/embeddings` (`apps/web/src/app/api/sarvam/embeddings/route.ts`) |
| **Server Service** | `apps/web/src/services/server/sarvam-embeddings.ts` (batch size 16, `429` retry/backoff) |
| **Browser Vector Store** | `apps/web/src/lib/vector-store.ts` (IndexedDB `reamora-vectors-v1`, FNV-1a `textHash` dedup) |
| **Semantic Retrieval** | `buildSemanticCompanionContext` in `apps/web/src/lib/companion-context.ts` |

### RAG Pipeline & Spoiler Enforcement
1. `ensureBookEmbeddings` indexes parsed book segments in batches of 16, skipping unchanged segments whose `textHash` already exists in IndexedDB.
2. When a user asks a question, `buildSemanticCompanionContext` **first** slices eligible segments up to `max(currentSegmentIndex, furthestSegmentIndex)` when spoiler protection is enabled—future segments are excluded before similarity ranking.
3. The question is embedded via `POST /api/sarvam/embeddings`, ranked against eligible segment vectors using cosine similarity, and the top-K passages (plus immediate reading neighbours) are sent in chronological order to `POST /api/sarvam/story-companion` (`sarvam-105b`).
4. If embeddings are unavailable or fail, retrieval falls back gracefully to keyword matching.

### Future `pgvector` Migration (Phase 8)
- `vector-store.ts` isolates vector persistence behind `getBookVectors`, `upsertBookVectors`, and `getBookEmbeddingStatus` so Phase 8 can swap IndexedDB for PostgreSQL `pgvector` (`book_embeddings` table) without changing Story Companion UI.

---

# 2. AI Architecture

```mermaid
flowchart TD
    USER["Reader"]
    WEB["Reamora Frontend"]
    API["NestJS Backend"]

    subgraph SARVAM["Sarvam AI"]
        DOC["Document AI"]
        LLM["Sarvam 105B"]
        TTS["Bulbul"]
        EMB["Embeddings"]
        STT["Saaras"]
        DICT["Dictate"]
        TRANS["Translate"]
        PRISM["Prism"]
        VOICE["Voice Agents"]
        STUDIO["Content Studio"]
    end

    PY["Python Processing Service"]
    DB[("PostgreSQL + pgvector")]
    R2[("Cloudflare R2")]

    USER --> WEB
    WEB --> API
    API --> PY
    PY --> DOC
    PY --> DB
    PY --> EMB
    API --> DB
    API --> LLM
    API --> TTS
    API --> STT
    API --> DICT
    API --> TRANS
    API --> PRISM
    API --> VOICE
    API --> STUDIO
    API --> R2
```

All AI requests must be routed through backend services.

The frontend must never directly access Sarvam using secret credentials.

---

# 3. Document Intelligence — PDF Processing

## 3.1 Purpose

Sarvam Document AI will be our primary PDF extraction and OCR engine.

It will convert uploaded books into structured content that Reamora can use for narration, reading and AI retrieval.

### Supported workflows

- Digital PDF text extraction.
- Scanned document OCR.
- Document structure extraction.
- Heading and paragraph identification.
- Document classification.
- Metadata extraction.
- Document splitting where appropriate.
- Document translation where appropriate.

## 3.2 PDF processing pipeline

```mermaid
flowchart TD
    A["User uploads PDF"] --> B["Upload to Cloudflare R2"]
    B --> C["Create processing job"]
    C --> D["Python PDF validation"]
    D --> E["Inspect page count and structure"]
    E --> F["Split into supported batches"]
    F --> G["Sarvam Document AI"]
    G --> H["Receive extracted content"]
    H --> I["Reconstruct page ordering"]
    I --> J["Organise chapters and paragraphs"]
    J --> K["Create text segments"]
    K --> L["Generate embeddings"]
    L --> M["Store in PostgreSQL"]
    M --> N["Mark book READY"]
```

## 3.3 Processing responsibilities

### Python service

- Inspect PDF metadata.
- Validate uploaded files.
- Detect page count.
- Split large PDFs into batches.
- Submit batches to Document AI.
- Retrieve processing results.
- Reconstruct the original page order.
- Organise extracted text.
- Prepare text for narration and embedding generation.

### Sarvam Document AI

- Extract text.
- Perform OCR where required.
- Identify document structure.
- Return structured document outputs.

## 3.4 Batch processing

The Parse API currently supports up to 20 pages per request.

Therefore:

- Divide larger books into batches.
- Maintain original page numbering.
- Track each batch independently.
- Retry failed batches without reprocessing successful batches unnecessarily.
- Combine results in the original document order.

Example:

| Batch | Original pages |
|---|---|
| 1 | 1–20 |
| 2 | 21–40 |
| 3 | 41–60 |
| 4 | 61–80 |

Batch size must remain configurable according to current provider limits.

## 3.5 Content preservation

This is a critical Reamora requirement.

The original book wording must be preserved.

The extraction pipeline must not:
- Summarise paragraphs.
- Rewrite sentences.
- Change character names.
- Remove meaningful content.
- Combine unrelated paragraphs without retaining structure.

Formatting and metadata may be added separately.

The original extracted text should remain available for verification.

## 3.6 Document metadata extraction

Where supported, use Document AI extraction to identify:

- Title.
- Author.
- ISBN.
- Publisher.
- Publication information.

Metadata should be treated as extracted suggestions, not guaranteed truth.

Users must be able to edit book metadata.

---

# 4. Text Organisation and Chunking

After extraction, the Python service prepares book content.

## 4.1 Hierarchical structure

```text
Book
 ├── Chapter 1
 │    ├── Page 1
 │    │    ├── Text Segment 1
 │    │    └── Text Segment 2
 │    └── Page 2
 │         └── Text Segment 3
 │
 └── Chapter 2
      ├── Page 3
      └── Page 4
```

## 4.2 Chunking strategy

Reamora needs different text segmentation strategies for different operations.

| Use case | Chunking approach |
|---|---|
| Book Player | Page-aware, sentence-aware segments |
| Narration | Manageable TTS segments |
| Embeddings | Semantic text chunks |
| Story Companion | Retrieved context passages |
| Translation | Paragraph or passage-level text |

Do not use one universal chunking strategy for every AI operation.

## 4.3 Chunking requirements

- Preserve sentence boundaries.
- Retain page references.
- Retain chapter references.
- Avoid splitting sentences unnecessarily.
- Keep stable segment identifiers.
- Preserve original ordering.

---

# 5. AI Narration — Sarvam Bulbul

## 5.1 Purpose

Bulbul powers Reamora's main listening experience.

It converts extracted book text into natural AI-generated speech.

### Features

- Multiple narrator voices.
- Different language options.
- Adjustable speaking speed.
- Spoken Story Companion responses.
- Audio previews.
- Cached narration.

## 5.2 Narration workflow

```mermaid
sequenceDiagram
    actor Reader
    participant Player as Book Player
    participant API as NestJS
    participant DB as PostgreSQL
    participant Bulbul as Sarvam Bulbul
    participant R2 as Cloudflare R2

    Reader->>Player: Play book
    Player->>API: Request audio segment
    API->>DB: Check cached audio
    alt Audio exists
        DB-->>API: Existing audio record
    else Audio missing
        API->>DB: Retrieve text segment
        API->>Bulbul: Generate speech
        Bulbul-->>API: Generated audio
        API->>R2: Store audio
        API->>DB: Save audio metadata
    end
    API-->>Player: Audio access URL
    Player->>Player: Play audio
```

## 5.3 Text-to-speech model

Initial model candidate:

`bulbul:v4-flash`

The selected model must be configurable.

### Text limits

REST requests support up to 2,500 characters per request.

Therefore:
- Split longer passages into multiple requests.
- Keep segment order.
- Store each generated audio file independently.
- Handle failures at segment level.

## 5.4 Audio caching

Audio generation is expensive compared with retrieving existing audio.

Before generating narration, check whether an equivalent audio segment already exists.

A reusable audio version should be identified using:

- Text segment version or hash.
- Narrator voice ID.
- Model ID.
- Language.
- Speech configuration.

If the same content and configuration already have valid audio, reuse it.

## 5.5 Narrator system

Users should be able to:
- Browse narrator voices.
- Preview available voices.
- Select a preferred narrator.
- Change narrator for a book.
- Save narrator preferences.

The system must maintain internal narrator IDs and map them to provider-specific speaker IDs.

---

# 6. Audio and Text Synchronisation

## 6.1 Objective

The Book Player should highlight the currently narrated text.

The user should be able to follow the narration visually.

## 6.2 Initial approach

Use segment-level synchronisation.

Every audio file is associated with one text segment.

Example:

```json
{
  "audioSegmentId": "audio-123",
  "textSegmentId": "segment-456",
  "pageNumber": 12,
  "segmentIndex": 4,
  "audioDuration": 18.5
}
```

## 6.3 Playback synchronisation

The frontend tracks:
- Current audio segment.
- Playback position.
- Current text segment.
- Current page.
- Current chapter.

When a segment finishes, the next segment is loaded.

## 6.4 Future improvement

Evaluate sentence-level or word-level alignment.

Do not assume Bulbul returns exact word timestamps.

If better synchronisation is required, investigate forced alignment or a suitable timing service.

---

# 7. Story Companion — Sarvam 105B

## 7.1 Purpose

The Story Companion is one of Reamora's core differentiators.

It acts as a book-aware conversational assistant.

It should understand the book the reader is currently consuming.

### Capabilities

- Explain characters.
- Explain plot events.
- Clarify difficult vocabulary.
- Discuss themes.
- Explain relationships.
- Answer contextual questions.
- Discuss chapter events.
- Provide reading guidance.
- Respond through text and voice.

## 7.2 LLM

Initial model:

`sarvam-105b`

Alternative candidate:

`sarvam-105b-conversations`

The final model selection should be based on quality, latency, cost and supported capabilities.

## 7.3 RAG architecture

Reamora will use Retrieval-Augmented Generation.

```mermaid
flowchart TD
    A["User asks question"] --> B["NestJS receives request"]
    B --> C["Read book and reading position"]
    C --> D["Generate query embedding"]
    D --> E["Search pgvector"]
    E --> F["Filter by reading boundary"]
    F --> G["Retrieve relevant passages"]
    G --> H["Build prompt"]
    H --> I["Sarvam 105B"]
    I --> J["Generate response"]
    J --> K["Save response"]
    K --> L["Return to frontend"]
```

## 7.4 Embedding model

Initial candidate:

`embeddinggemma-2`

Expected output:
- 768 dimensions.
- Normalised vectors.

Verify the actual model output before configuring the production database.

## 7.5 Embedding workflow

1. Extract book text.
2. Divide content into semantic chunks.
3. Prepare model-specific input.
4. Generate embeddings.
5. Associate vectors with source text segments.
6. Store in pgvector.

## 7.6 Retrieval workflow

When a user asks a question:

1. Validate book ownership.
2. Retrieve current reading progress.
3. Generate the question embedding.
4. Search the selected book's embeddings.
5. Apply reading-position restrictions.
6. Retrieve relevant passages.
7. Build contextual messages.
8. Call Sarvam 105B.
9. Store the conversation response.

Do not send the entire book with every question.

---

# 8. Spoiler Protection

Spoiler protection is a fundamental feature.

The companion must not accidentally reveal future plot developments.

## 8.1 Core rule

**The model must not receive book content beyond the user's permitted reading position.**

Prompt instructions alone are insufficient.

## 8.2 Retrieval boundary

The backend must filter retrieved passages using:

- Book ID.
- Current chapter.
- Current page.
- Current text segment.
- Explicit spoiler permission.

## 8.3 Spoiler modes

| Mode | Behaviour |
|---|---|
| Prevent | Restrict answers to reached content |
| Allow | Permit access to the entire book |

A future third mode could allow spoiler warnings before revealing information.

## 8.4 Example

Reader is currently on Chapter 4.

Question:

"Does this character eventually betray the protagonist?"

Expected behaviour in Prevent mode:

The companion should not reveal future events. It may discuss the character's behaviour up to Chapter 4.

The backend must enforce this restriction before sending retrieved context to the LLM.

---

# 9. Story Companion Personalities

The companion should support different conversational styles.

| Mode | Behaviour |
|---|---|
| Silent | No unsolicited interaction |
| Balanced | Concise and helpful explanations |
| Talkative | Detailed discussion when requested |

Personality instructions should affect response tone, not factual accuracy.

The companion must:
- Avoid inventing events.
- Distinguish book facts from interpretation.
- Admit when the available context is insufficient.
- Avoid unnecessary interruptions.
- Respect spoiler settings.

---

# 10. Voice Input — Saaras and Dictate

Reamora will support voice-based questions.

## 10.1 Saaras

Purpose: Speech-to-text.

Workflow:

```text
User speaks
    ↓
Frontend captures audio
    ↓
NestJS receives audio
    ↓
Sarvam Saaras
    ↓
Transcription
    ↓
Story Companion
    ↓
Sarvam 105B
```

Use cases:
- Ask questions without typing.
- Multilingual voice questions.
- Preserve spoken wording.

## 10.2 Dictate

Purpose: Convert speech into cleaned-up text.

Workflow:

```text
User speaks
    ↓
Audio captured
    ↓
Sarvam Dictate
    ↓
Cleaned question
    ↓
Story Companion
```

Use cases:
- Remove unnecessary fillers.
- Improve readability.
- Prepare spoken questions for the companion.

Saaras and Dictate should be treated as different experiences, not interchangeable APIs.

Exact Dictate request fields must be confirmed against its current API documentation before implementation.

---

# 11. Multilingual Translation — Mayura

## 11.1 Purpose

Allow readers to understand book passages in different languages.

### Features

- Translate selected paragraphs.
- Translate explanations.
- Translate companion responses.
- Support multilingual reading.
- Generate narration in supported target languages.

## 11.2 Translation workflow

```text
User selects passage
    ↓
NestJS retrieves original text
    ↓
Sarvam Translate
    ↓
Translated passage
    ↓
Store translation
    ↓
Display in Book Player
```

## 11.3 Preservation requirements

- Never overwrite original text.
- Store translated text separately.
- Associate translations with original segment IDs.
- Track source and target languages.
- Allow users to switch back to original text.

Translation quality must be tested on literary language, dialogue, idioms and character names.

---

# 12. Sarvam Prism

## 12.1 Purpose

Prism can be explored for structured classification and scoring tasks.

Potential Reamora use cases:
- Book categorisation.
- Content classification.
- Recommendation scoring.
- Structured metadata analysis.

It may also assist with spoiler-risk classification, but it must not replace backend access restrictions.

## 12.2 Recommendation workflow

```text
Book metadata and user preferences
    ↓
Prism structured analysis
    ↓
Candidate classification or score
    ↓
Backend validation
    ↓
Book recommendations
```

Implementation is conditional on confirming the exact supported Prism API operations and schemas.

---

# 13. Sarvam Content Studio

## 13.1 Purpose

Explore audio content production features.

Potential uses:
- Multilingual audiobook previews.
- Book trailers.
- Dubbing of author interviews.
- Audio promotional content.

## 13.2 Implementation boundary

Content Studio is not required for normal book narration.

Bulbul remains the main TTS integration.

Content Studio should be added only where its dedicated capabilities provide an advantage over direct API generation.

---

# 14. Sarvam Voice Agents

## 14.1 Purpose

Create a hands-free conversational experience.

Potential feature:

**Talk to your book.**

The reader can speak naturally with the Story Companion.

Capabilities:
- Voice conversations.
- Follow-up questions.
- Hands-free interaction.
- Spoken explanations.
- Conversational book discussions.

## 14.2 Context integration

A generic voice agent is not sufficient.

The agent must be connected to:
- The current book.
- The user's reading position.
- Retrieved book context.
- Spoiler restrictions.
- User companion preferences.

Any integration must preserve the same backend security rules as the regular Story Companion.

Voice Agents are an additional experience, not a replacement for our custom narration pipeline.

---

# 15. AI Cost Management

AI usage must be monitored carefully.

The main cost-generating operations are:

| Operation | Cost driver |
|---|---|
| Document AI | Pages processed |
| Bulbul | Characters generated |
| Sarvam 105B | Input and output tokens |
| Embeddings | Input tokens |
| Saaras | Audio duration |
| Translation | Text volume |
| Voice Agents | Session usage |

## 15.1 Cost optimisation

- Reuse generated audio.
- Cache embeddings.
- Avoid repeated PDF parsing.
- Process documents in batches.
- Retrieve only relevant book passages.
- Limit unnecessary conversation history.
- Generate narration only when needed.
- Apply per-user usage limits.

## 15.2 Usage tracking

Track:
- Provider.
- Model.
- Operation.
- User.
- Book.
- Request latency.
- Input usage.
- Output usage.
- Estimated cost.
- Success or failure.

---

# 16. AI Failure Handling

AI services can fail or become unavailable.

The system must support recovery.

| Failure | Handling |
|---|---|
| Document parsing failure | Retry failed batch |
| OCR failure | Mark affected pages and offer recovery |
| Embedding failure | Retry embedding job |
| TTS failure | Retry audio segment |
| LLM timeout | Show retry option |
| Translation failure | Preserve original passage |
| STT failure | Offer text input |
| Voice Agent unavailable | Fall back to standard companion chat |

Retries must be bounded and use exponential backoff for transient failures.

Invalid requests should not be retried automatically.

---

# 17. AI Security and Privacy

Requirements:

1. All provider credentials remain server-side.
2. Users can only process their own books.
3. Uploaded PDFs remain private.
4. Book content is sent only when required for an AI operation.
5. Retrieval is restricted by book ownership.
6. Spoiler restrictions are enforced in backend code.
7. Conversation history is protected by ownership checks.
8. Avoid unnecessary logging of private book text.
9. Apply rate limits to expensive AI requests.
10. Track provider usage and failures.

Voice cloning, if introduced, requires explicit user consent and compliance with applicable voice rights and provider policies.

---

# 18. AI Testing Strategy

## Document AI testing

Test with:
- Normal digital novels.
- Scanned novels.
- Textbooks.
- PDFs with tables.
- PDFs with multiple columns.
- Large PDFs.
- Corrupted PDFs.

Measure:
- Text extraction accuracy.
- Page mapping accuracy.
- Chapter reconstruction.
- OCR quality.
- Processing latency.
- Cost per book.

## Bulbul testing

Evaluate:
- Pronunciation.
- Naturalness.
- Voice consistency.
- Long-form listening quality.
- Segment transitions.
- Language support.
- Audio generation latency.

## Story Companion testing

Evaluate:
- Factual accuracy.
- Character understanding.
- Plot understanding.
- Context retrieval quality.
- Spoiler prevention.
- Response latency.
- Hallucination frequency.

## Embedding testing

Evaluate:
- Retrieval relevance.
- Query understanding.
- Character name retrieval.
- Semantic search.
- Multilingual performance.

## Voice testing

Evaluate:
- Transcription accuracy.
- Language support.
- Noise handling.
- Proper-name recognition.
- Latency.

---

# 19. Implementation Roadmap

## Phase 1 — Document Intelligence

- Integrate Document AI.
- Build PDF ingestion.
- Implement page batching.
- Implement OCR.
- Preserve page and chapter references.
- Save structured text.

## Phase 2 — Narration

- Integrate Bulbul.
- Build narrator configuration.
- Implement text chunking.
- Generate audio.
- Store audio in R2.
- Implement caching.
- Build segment-level synchronisation.

## Phase 3 — Story Companion

- Integrate Sarvam 105B.
- Integrate embeddings.
- Implement pgvector.
- Build RAG.
- Implement spoiler boundaries.
- Add conversation persistence.

## Phase 4 — Voice and Translation

- Integrate Saaras.
- Integrate Dictate.
- Integrate Mayura.
- Support spoken companion responses.

## Phase 5 — Extended Sarvam Products

- Explore Prism.
- Explore Content Studio.
- Explore Voice Agents.
- Evaluate additional voice capabilities.

---

# 20. Final AI Architecture Decisions

| Area | Selected approach |
|---|---|
| PDF extraction | Sarvam Document AI |
| PDF preprocessing | Python + PyMuPDF |
| Main LLM | Sarvam 105B |
| Narration | Sarvam Bulbul |
| Embeddings | Token Factory |
| Vector storage | PostgreSQL + pgvector |
| Speech input | Saaras |
| Speech cleanup | Dictate |
| Translation | Mayura / Sarvam Translate |
| Classification | Prism, subject to API validation |
| Audio creation | Content Studio, optional |
| Conversational voice | Voice Agents, optional |

## Final Direction

Reamora's AI system will be built around three primary experiences:

1. **Read:** Document AI turns uploaded books into structured, usable content.
2. **Listen:** Bulbul transforms book text into natural narration.
3. **Understand:** Sarvam 105B, supported by embeddings and retrieval, powers the Story Companion.

Additional Sarvam products will extend the experience through speech input, translation, classification and conversational voice.

The highest priority is accuracy, reliable long-form narration, contextual understanding and spoiler protection—not simply the number of AI integrations.

All model versions, endpoint schemas, request limits, pricing and product access must be verified against current official Sarvam documentation before production implementation.

---

# 21. Phase 3 Implementation Note — Ask Your Narrator

Phase 3 (**Ask Your Narrator**) is implemented on top of the existing Story Companion (`sarvam-105b` + `pgvector`), Saaras (`saaras:v4`), and Bulbul (`bulbul:v4-flash`) services:

- **Companion Schema & Prompting:** `POST /api/v1/companion/conversations/:conversationId/messages/stream` accepts `interactionMode: "COMPANION" | "NARRATOR_ASK"` and optional `chattinessLevel: "NONE" | "MEDIUM" | "MORE"`. `NARRATOR_ASK` instructs `sarvam-105b` to respond concisely for spoken delivery while preserving server-enforced `resolveReadingBoundary()` and `segmentIndex <= permittedMaxSegmentIndex` spoiler filtering.
- **Voice Input:** `POST /api/v1/speech/transcribe` (Saaras) transcribes recorded questions into an editable draft without auto-submitting.
- **Spoken Answer & Exact Resumption:** Answers are synthesized with the active audiobook `narratorId` via Bulbul while pausing audiobook playback, and closing via **Resume Narration** restores the exact `segmentIndex` and `offsetSeconds`.
- See [ASK_YOUR_NARRATOR_PHASE_3.md](./ASK_YOUR_NARRATOR_PHASE_3.md) for full details.

---

# 22. Phase 4 Implementation Note — Predictive Story Intelligence

Phase 4 (**Predictive Story Intelligence**) extends `EmotionAnalysisService` and `NarrationService` with non-blocking lookahead and background audio preparation:

- **Predictive Lookahead (`EmotionAnalysisService.analyzeUpcomingWindow`):** Analyses the next 1–2 segments ahead of playback (`v2` schema with `narrative_tone`, `scene_type`, `dialogue_continuation`, `character_references`, `significant_events`, `tension_progression`, `emotional_transition`, `confidence`) while preserving emotional and dialogue speaker continuity.
- **Background Pre-generation & Cancellation (`PredictiveNarrationService`):** Exposes `POST /api/v1/books/:bookId/narration/predictive/prepare`, `POST /cancel`, and `GET /metrics` with duplicate job prevention, epoch-based cancellation on chapter jumps or narrator/language/speed/book changes, and signature-aware audio caching.
- **Spoiler Isolation:** Predictive metadata is strictly isolated from `CompanionService` (`resolveReadingBoundary()`) and `LivingNarratorService` (`BEYOND_READING_BOUNDARY`).
- See [PREDICTIVE_STORY_INTELLIGENCE_PHASE_4.md](./PREDICTIVE_STORY_INTELLIGENCE_PHASE_4.md) for full details.

