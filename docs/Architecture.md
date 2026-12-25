# Reamora — System Architecture

## 1. Architecture Overview

Reamora is an AI-powered, listening-first book platform that allows users to upload books, listen to AI-generated narration, follow synchronised text and interact with an AI Story Companion.

The system follows a **modular monolith architecture with a separate Python document processing service**.

The architecture consists of:

1. Frontend application — Next.js.
2. Main backend — NestJS.
3. Document processing service — Python + FastAPI.
4. AI integration layer — Sarvam ecosystem.
5. Database — PostgreSQL + pgvector.
6. Object storage — Supabase Storage (private bucket `reamora-storage`, abstracted behind `StorageProvider` for future Cloudflare R2 migration).
7. Background processing — Trigger.dev or a compatible job orchestration system.

### High-level architecture

```mermaid
flowchart TB
    USER["User"]
    WEB["Next.js Frontend"]
    API["NestJS Backend"]

    subgraph AI["Sarvam AI Ecosystem"]
        DOC["Document AI"]
        LLM["Sarvam 105B"]
        TTS["Bulbul"]
        STT["Saaras"]
        EMB["Token Factory Embeddings"]
        OTHER["Prism / Dictate / Mayura / Voice Agents"]
    end

    subgraph PROCESSING["Document Processing"]
        PY["Python FastAPI"]
        PDF["PDF Processing"]
        CHUNK["Chapter and Text Organisation"]
    end

    DB[("PostgreSQL + pgvector")]
    STORAGE[("Supabase Storage (reamora-storage)")]
    JOBS["Background Job Orchestrator"]

    USER --> WEB
    WEB <--> API
    API <--> DB
    API <--> STORAGE
    API <--> JOBS

    JOBS --> PY
    PY --> PDF
    PDF --> DOC
    DOC --> CHUNK
    CHUNK --> EMB
    CHUNK --> DB

    API --> LLM
    API --> TTS
    API --> STT
    API --> OTHER
    TTS --> STORAGE
```

---

## 2. Architectural Style

### Modular Monolith

The NestJS backend will contain multiple independent functional modules within one deployable application.

We will not initially create separate microservices for authentication, books, narration, user preferences and conversations.

### Why this approach?

- Easier development and debugging.
- Lower infrastructure complexity.
- Simpler database transactions.
- Easier deployment.
- Clear separation of responsibilities.
- Ability to extract modules into independent services later if required.

### Separate Python Service

Python will be deployed separately because document processing has different dependencies and workloads from the main application.

The Python service will handle:
- PDF inspection.
- PDF splitting.
- Sarvam Document AI integration for parsing.
- Extracted content processing.
- Page and chapter organisation.
- OCR-related processing.

---

## 3. System Components

### 3.1 Frontend — Next.js

The frontend is the primary user interface.

Responsibilities:

- Landing page and authentication.
- User dashboard.
- Book library.
- PDF upload interface.
- Book Player.
- Story Companion.
- Narrator exploration.
- Settings and profile.
- Playback and listening progress.

Communication:

The frontend communicates with NestJS through REST APIs in the full-stack architecture (Phase 8). During Stage 1 (frontend-first), Next.js server-side API routes (`/api/sarvam/tts`, `/api/sarvam/doc-ai/*`, `/api/sarvam/story-companion`, `/api/sarvam/embeddings`) securely proxy Sarvam AI requests using `SARVAM_API_KEY`, while browser IndexedDB (`reamora-vectors-v1`) stores segment embeddings until PostgreSQL + `pgvector` is introduced in Phase 8.

It does not directly communicate with Sarvam using secret API credentials.

### 3.2 Main Backend — NestJS

NestJS is the central application backend.

It manages application logic, authentication, database operations, AI orchestration and communication with other services.

Responsibilities:

- User management.
- Book management.
- Upload coordination.
- Reading progress.
- Narrator preferences.
- Companion conversations.
- AI requests.
- Audio generation coordination.
- Translation and speech workflows.
- Background job creation.
- Access control.

### 3.3 Document Processor — Python + FastAPI

The Python service handles the document ingestion pipeline.

Responsibilities:

1. Receive a processing request.
2. Retrieve the uploaded PDF securely.
3. Validate and inspect the PDF.
4. Split large PDFs into supported batches.
5. Call Sarvam Document AI.
6. Process extracted content.
7. Preserve original page references.
8. Organise chapters and paragraphs.
9. Return structured processing results.
10. Report processing status.

The service must not silently rewrite, summarise or paraphrase original book content.

### 3.4 Sarvam Integration Layer

All Sarvam communication should be managed through backend-side provider adapters.

| Service | Responsibility |
|---|---|
| Document AI | PDF parsing and OCR |
| Sarvam 105B | Story Companion |
| Bulbul | Text-to-speech |
| Token Factory Embeddings | Vector generation |
| Saaras | Speech-to-text |
| Dictate | Speech cleanup |
| Prism | Structured classification and scoring |
| Mayura / Translate | Translation |
| Content Studio | Audio content creation |
| Voice Agents | Conversational voice interaction |

The frontend should never hold Sarvam API keys.

---

## 4. Core Application Modules

The NestJS backend will be divided into the following modules.

```text
apps/api/src/
│
├── auth/
├── users/
├── books/
├── uploads/
├── document-processing/
├── chapters/
├── narration/
├── audio/
├── story-companion/
├── embeddings/
├── search/
├── translation/
├── narrators/
├── conversations/
├── progress/
├── jobs/
├── storage/
├── sarvam/
│   ├── document-ai/
│   ├── llm/
│   ├── bulbul/
│   ├── saaras/
│   ├── embeddings/
│   ├── prism/
│   ├── dictate/
│   ├── translate/
│   └── voice-agents/
│
└── common/
    ├── guards/
    ├── decorators/
    ├── filters/
    ├── interceptors/
    └── utilities/
```

Each module should expose clearly defined services and interfaces.

---

## 5. PDF Upload and Processing Flow

PDF ingestion is one of the most important workflows in Reamora.

### Processing sequence

```mermaid
sequenceDiagram
    actor User
    participant Web as Next.js
    participant API as NestJS
    participant Storage as Supabase Storage
    participant Job as Job Orchestrator
    participant Py as Python Processor
    participant Doc as Sarvam Document AI
    participant DB as PostgreSQL

    User->>Web: Upload PDF
    Web->>API: Request upload
    API->>DB: Create book and upload records
    API-->>Web: Upload permission
    Web->>Storage: Upload PDF
    Web->>API: Confirm upload
    API->>Job: Create processing job
    Job->>Py: Start document processing
    Py->>Storage: Retrieve PDF
    Py->>Py: Validate and split PDF
    Py->>Doc: Submit PDF batches
    Doc-->>Py: Extracted content
    Py->>Py: Organise pages and chapters
    Py->>DB: Save structured content
    Py->>DB: Update processing status
    Web->>API: Poll processing status
    API-->>Web: Processing completed
```

### Processing stages

**Stage 1 — Upload**

- User selects a PDF.
- Backend creates an upload record.
- File is uploaded to private Supabase Storage (`reamora-storage` under `private/users/<userId>/...`).
- Backend marks the upload as completed.

**Stage 2 — Validation**

- Verify file type and size.
- Inspect PDF readability.
- Identify page count.
- Detect potentially encrypted or corrupted files.

**Stage 3 — Document parsing**

- Python retrieves the PDF.
- Large files are split into supported batches.
- Sarvam Document AI extracts text and structure.
- OCR is used for scanned documents where supported.

**Stage 4 — Content organisation**

- Preserve page numbers.
- Organise headings and chapters.
- Preserve paragraph ordering.
- Store original extracted text.
- Generate stable text segment identifiers.

**Stage 5 — AI preparation**

- Divide text into chunks.
- Generate embeddings.
- Store embeddings and metadata.
- Mark the book as ready for narration and companion interaction.

### Processing status

A book should support these statuses:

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

The frontend should display processing progress and useful failure messages.

---

## 6. Narration Generation Architecture

Narration is generated using Sarvam Bulbul.

### Workflow

```mermaid
sequenceDiagram
    actor User
    participant Web as Book Player
    participant API as NestJS
    participant DB as PostgreSQL
    participant TTS as Sarvam Bulbul
    participant Storage as Supabase Storage

    User->>Web: Start listening
    Web->>API: Request narration segment
    API->>DB: Retrieve segment and narrator
    API->>TTS: Generate speech
    TTS-->>API: Generated audio
    API->>Storage: Store audio
    API->>DB: Save audio metadata
    API-->>Web: Return audio location
    Web->>Storage: Retrieve or stream audio
    Web->>Web: Play narration
    Web->>API: Update listening progress
    API->>DB: Persist progress
```

### Audio generation strategy

- Divide book content into manageable text segments.
- Generate audio for each segment.
- Associate audio with the original text.
- Store audio in private Supabase Storage (`reamora-storage`).
- Maintain a consistent segment order.
- Cache generated audio for reuse.
- Avoid regenerating unchanged segments unnecessarily.

### Audio metadata

Each audio record should contain:

- Book ID.
- Chapter ID.
- Text segment ID.
- Narrator ID.
- Audio storage key.
- Duration.
- Segment order.
- Generation status.

### Synchronisation

The first implementation will support segment-level synchronisation.

The Book Player will highlight the currently narrated segment.

More precise sentence-level or word-level timing can be introduced after evaluating available timing data or alignment technology.

---

## 7. Story Companion Architecture

The Story Companion uses Retrieval-Augmented Generation.

### Main components

- Sarvam 105B for language generation.
- Token Factory for embeddings.
- PostgreSQL for book text and metadata.
- pgvector for semantic retrieval.
- NestJS for retrieval and orchestration.
- Bulbul for optional spoken responses.

### RAG workflow

```mermaid
flowchart TD
    A["User asks a question"] --> B["NestJS receives request"]
    B --> C["Read current book position"]
    C --> D["Generate query embedding"]
    D --> E["Search pgvector"]
    E --> F["Apply chapter and page restrictions"]
    F --> G["Retrieve relevant book passages"]
    G --> H["Build contextual prompt"]
    H --> I["Sarvam 105B"]
    I --> J["Generate response"]
    J --> K{"Voice response requested?"}
    K -->|Yes| L["Sarvam Bulbul"]
    K -->|No| M["Return text"]
    L --> N["Return spoken response"]
```

### Spoiler protection

Spoiler protection is a backend responsibility.

Rules:

1. Read the user's current listening position.
2. Determine which chapters and passages are accessible.
3. Restrict vector search to accessible content.
4. Do not send future book content to the LLM.
5. Apply the user's spoiler preference.
6. Allow explicit spoiler access only when enabled.

The system must not rely solely on a language-model instruction to prevent spoilers.

### Companion modes

- Silent — no unsolicited spoken interaction.
- Balanced — concise explanations and responses.
- Talkative — more detailed discussion when requested.

The companion should never interrupt narration automatically.

---

## 8. Speech Input Architecture

Speech input is exposed through NestJS (`SpeechController` + `VoiceController` in `VoiceModule`, backed by `SaarasService` and `SarvamHttpService`) and stays intentionally decoupled from Story Companion response generation so the client can review or edit the transcript before sending a message.

### Saaras workflow (`POST /api/v1/speech/transcribe`)

```text
User speaks
    ↓
Audio captured in browser
    ↓
NestJS receives multipart/form-data (`Authorization: Bearer <jwt>`)
    ↓
Per-user rate limit check + MIME/extension/size/binary validation (in-memory only)
    ↓
Sarvam Saaras (`POST https://api.sarvam.ai/speech-to-text`, model `saaras:v4`)
    ↓
Transcript + detected `language_code` + `language_probability`
    ↓
Frontend displays/edits transcript → `POST /api/v1/conversations/:conversationId/messages` (`inputType: "VOICE"`)
    ↓
Existing Story Companion RAG + Sarvam 105B response (with spoiler shield)
```

Security & privacy properties:
- Spoken recordings stay in memory only for the upstream Sarvam call and are never saved permanently to disk or Supabase Storage.
- Hindi (`hi-IN`), English (`en-IN`), and Hinglish (`codemix` / `unknown` auto-detection) are transcribed as spoken without forced translation.
- Audio buffers and spoken text are never persisted into telemetry logs.

### Dictate workflow

```text
User speaks
    ↓
Audio captured
    ↓
Sarvam Dictate
    ↓
Cleaned-up question
    ↓
Story Companion
    ↓
Sarvam 105B
```

Saaras and Dictate should be treated as distinct user experiences, with separate processing paths.

---

## 9. Translation Architecture

Mayura / Sarvam Translate can support multilingual experiences.

Potential workflows:

- Translate a selected book passage.
- Translate a Story Companion response.
- Translate explanations.
- Support multilingual book discovery.
- Generate translated audio using Bulbul where supported.

Original book content must remain unchanged.

Translated text should be stored separately and associated with the original passage.

---

## 10. Database Architecture

PostgreSQL is the primary source of truth.

### Core entities

```text
User
 ├── Profile
 ├── Preferences
 ├── Books
 │    ├── Chapters
 │    │    ├── Pages
 │    │    └── TextSegments
 │    ├── AudioSegments
 │    ├── Embeddings
 │    └── ReadingProgress
 │
 ├── Conversations
 │    └── Messages
 │
 ├── NarratorPreferences
 └── ProcessingJobs
```

### Main tables

| Table | Responsibility |
|---|---|
| users | User records |
| profiles | User profile information |
| preferences | Narration and companion preferences |
| books | Book metadata |
| chapters | Chapter information |
| pages | Page mapping |
| text_segments | Extracted text |
| audio_segments | Generated narration metadata |
| reading_progress | Listening position |
| conversations | Companion conversations |
| messages | Conversation messages |
| processing_jobs | Background processing status |
| embeddings | Book-content vector references |
| translations | Translated passage records |
| narrators | Available narrator configurations |

The detailed schema, constraints and relationships will be defined in `DB_SCHEMA.md`.

---

## 11. Storage Architecture

### PostgreSQL

Stores:
- Structured application data.
- Book metadata.
- Extracted text.
- Reading progress.
- Conversations.
- Processing metadata.
- Vector embeddings.

### Supabase Storage (`reamora-storage`)

Primary object storage via the backend `StorageProvider` interface (kept modular so Cloudflare R2 can be plugged in later without changing callers).

Stores:
- Original PDFs (`private/users/<userId>/books/<bookId>/...`).
- Book covers.
- Generated narration (`private/users/<userId>/audio/<bookId>/...`).
- Companion audio.
- Other media assets.

### Storage security

- Private bucket (`reamora-storage`).
- Backend-only `SUPABASE_SERVICE_ROLE_KEY` (never exposed to the frontend).
- Signed upload/download URLs and authenticated backend streaming.
- User ownership checks (`userId` scoped paths and database queries).
- No publicly exposed uploaded books.
- No API secrets in frontend code.

---

## 12. Background Job Architecture

Long-running operations must not block normal API requests.

### Background workflows

| Job | Responsibility |
|---|---|
| PDF processing | Extract book content |
| OCR | Process scanned documents |
| Content organisation | Organise pages and chapters |
| Embedding generation | Prepare semantic search |
| Narration generation | Generate audio chunks |
| Translation | Translate selected content |
| Audio storage | Store generated audio |
| Cleanup | Remove expired temporary files |

Trigger.dev is the initial orchestration candidate.

Its communication with Python workers must be validated before implementation.

A Redis + BullMQ queue or another compatible worker system can be considered if required.

### Reliability requirements

- Retry failed jobs.
- Maintain job status.
- Prevent duplicate processing.
- Support partial recovery.
- Record error details.
- Make processing operations idempotent where possible.

---

## 13. API Communication

The frontend communicates with NestJS through REST APIs in the full-stack architecture (Phase 8). During Stage 1 (frontend-first), Next.js server-side API routes (`/api/sarvam/tts`, `/api/sarvam/doc-ai/*`, `/api/sarvam/story-companion`, `/api/sarvam/embeddings`) securely proxy Sarvam AI requests using `SARVAM_API_KEY`, while browser IndexedDB (`reamora-vectors-v1`) stores segment embeddings until PostgreSQL + `pgvector` is introduced in Phase 8.

Python communicates with the main backend through authenticated service-to-service requests or the selected job orchestration mechanism.

### API modules

```text
/api/v1/
│
├── auth/
├── users/
├── books/
├── uploads/
├── processing/
├── chapters/
├── narration/
├── audio/
├── progress/
├── companion/
├── conversations/
├── narrators/
├── search/
├── speech/ (served via `SpeechController` / `VoiceModule` at `/api/v1/speech/transcribe`)
├── translation/
└── settings/
```

The complete endpoint contracts will be documented separately in `API_SPECIFICATION.md`.

---

## 14. Security Architecture

Security must be enforced across all application layers.

### Authentication
- Supabase Auth.
- Protected backend routes.
- Access tokens validated by NestJS.

### Authorisation
- Users can only access their own books.
- Users can only access their own generated audio.
- Companion conversations are private.
- Administrative operations require elevated permissions.

### AI security
- Sarvam API keys remain server-side.
- Validate all AI requests.
- Apply rate limits.
- Enforce user-level quotas.
- Restrict document and audio access.
- Apply backend-enforced spoiler boundaries.

### File security
- Validate PDF uploads.
- Enforce file-size limits.
- Use private storage.
- Validate file access permissions.
- Avoid trusting uploaded filenames and metadata.

---

## 15. Deployment Architecture

```mermaid
flowchart TB
    USER["Users"]

    subgraph VERCEL["Vercel"]
        WEB["Next.js Application"]
    end

    subgraph BACKEND["Railway / Render"]
        API["NestJS API"]
        PY["Python FastAPI Processor"]
        WORKER["Background Worker"]
    end

    subgraph SUPABASE["Supabase"]
        DB[("PostgreSQL + pgvector")]
        AUTH["Supabase Auth"]
        STORAGE[("Supabase Storage (reamora-storage)")]
    end

    SARVAM["Sarvam AI APIs"]

    USER --> WEB
    WEB --> API
    WEB --> AUTH
    API --> DB
    API --> STORAGE
    API --> WORKER
    WORKER --> PY
    PY --> SARVAM
    API --> SARVAM
```

### Hosting responsibilities

| Platform | Responsibility |
|---|---|
| Vercel | Next.js frontend |
| Railway / Render | NestJS backend |
| Railway / Render | Python processor and workers |
| Supabase | PostgreSQL, authentication, and private Storage (`reamora-storage`) |
| Sarvam | AI APIs |

Final backend and worker hosting choices will be based on cost, performance and deployment testing.

---

## 16. Error Handling and Observability

The system should provide consistent logging and error handling.

### Important failure cases

- Invalid or corrupted PDF.
- Document AI request failure.
- OCR extraction failure.
- Partial document processing.
- Embedding generation failure.
- TTS generation failure.
- Missing audio segments.
- LLM timeout.
- Translation failure.
- Storage upload failure.
- Database connection failure.

### Monitoring

- Sentry for errors.
- PostHog for product analytics.
- Structured backend logs.
- Processing job logs.
- AI request latency and usage tracking.

AI provider calls should record:
- Provider and model.
- Request type.
- Latency.
- Token or character usage where available.
- Cost where available.
- Success or failure status.

Avoid logging complete private book content or sensitive user conversations unnecessarily.

---

## 17. Scalability Strategy

Reamora will scale incrementally.

### Phase 1 — MVP

- Modular NestJS backend.
- One Python processing service.
- PostgreSQL.
- Supabase Storage (`reamora-storage`, behind a modular `StorageProvider`).
- Sarvam integrations.
- Background jobs.
- Basic caching.

### Phase 2 — Growth

- Better audio caching.
- Parallel document processing.
- Improved embedding retrieval.
- Job concurrency controls.
- Database indexing.
- Performance monitoring.

### Phase 3 — Scale

- Dedicated worker pools.
- Independent processing capacity.
- Advanced audio caching.
- More sophisticated queues.
- Database optimisation.
- Independent service extraction only where justified.

We will not introduce microservices prematurely.

---

## 18. Key Architectural Decisions

| Decision | Selected approach | Reason |
|---|---|---|
| Frontend | Next.js | Full-featured React application |
| Main backend | NestJS | Modular TypeScript backend |
| Document processing | Python + FastAPI | Document-processing ecosystem |
| PDF intelligence | Sarvam Document AI | Primary extraction and OCR |
| Main LLM | Sarvam 105B | Story Companion |
| TTS | Sarvam Bulbul | AI narration |
| Embeddings | Token Factory | Semantic retrieval |
| Database | PostgreSQL | Relational data |
| Vector search | pgvector | Book-context retrieval |
| Storage | Supabase Storage (`reamora-storage`) | Private media storage (modular `StorageProvider` for future R2 migration) |
| Authentication | Supabase Auth | Managed authentication |
| Background jobs | Trigger.dev candidate | Asynchronous workflows |
| Architecture | Modular monolith | Simpler initial development |

---

## 19. Important Implementation Constraints

1. Original book wording must be preserved.
2. Page and chapter references must survive document processing.
3. PDF processing must support asynchronous execution.
4. Audio generation must be chunked.
5. Audio segments must map back to text segments.
6. Reading progress must persist.
7. Story Companion retrieval must enforce spoiler boundaries.
8. Sarvam credentials must remain server-side.
9. AI integrations must use internal service interfaces.
10. Expensive AI operations must have usage controls.
11. Processing jobs must support retries and recovery.
12. API limits, supported formats and model availability must be checked against current Sarvam documentation.

---

## 20. Related Documentation

| Document | Purpose |
|---|---|
| README.md | Project overview and setup |
| PRD.md | Product requirements |
| FEATURES.md | Feature specifications |
| TECH_STACK.md | Technology choices |
| UI_UX_GUIDELINES.md | Visual and interaction design |
| ARCHITECTURE.md | System design and communication |
| DB_SCHEMA.md | Database structure |
| API_SPECIFICATION.md | Backend API contracts |
| AI_INTEGRATION.md | Sarvam integrations and workflows |
| DEVELOPMENT_ROADMAP.md | Implementation phases |

---

**Final Architecture Direction**

Reamora will use Next.js and TypeScript for the user-facing application, NestJS for application logic, and Python for document processing.

Sarvam will power the AI layer, while PostgreSQL and pgvector manage application data and contextual book retrieval. Supabase Storage (`reamora-storage`) stores uploaded books and generated audio behind a modular `StorageProvider` abstraction.

The architecture prioritises a reliable listening experience, original content preservation, spoiler-aware AI interactions, secure storage and incremental scalability.