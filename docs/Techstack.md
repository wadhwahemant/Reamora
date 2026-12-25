# Reamora — Technical Stack

## 1. Project Overview

Reamora is an AI-powered, listening-first book platform.

Users can:
- Upload books and PDFs.
- Listen to books through natural AI narration.
- Follow along with synchronised book text.
- Interact with an AI Story Companion.
- Ask questions using text or voice.
- Explore different narrators and voices.
- Translate passages and access multilingual experiences.
- Resume listening from their last position.

### Technology strategy

Reamora will follow a **Sarvam-first AI architecture**.

We will use Sarvam products for document intelligence, narration, language models, speech processing and other AI capabilities.

The application itself will be built using TypeScript and Python, with PostgreSQL for data and Supabase Storage (`reamora-storage`) for private file storage.

---

## 2. Frontend

| Technology | Purpose |
|---|---|
| Next.js (App Router) | Frontend framework |
| React | UI development |
| TypeScript | Frontend programming language |
| Tailwind CSS | Styling |
| shadcn/ui | UI components |
| Radix UI | Accessible component primitives |
| Lucide React | Icons |
| Motion | Animations |
| Zustand | Client-side state management |
| TanStack Query | API fetching and caching |
| React Hook Form | Form management |
| Zod | Schema validation |

### Responsibilities
- Public landing page.
- Authentication screens.
- User dashboard.
- Book library.
- Book upload interface.
- Immersive Book Player.
- Audio controls and playback interface.
- Story Companion interface.
- Narrator exploration.
- Settings and user preferences.

---

## 3. Main Backend

| Technology | Purpose |
|---|---|
| Node.js | Backend runtime |
| TypeScript | Backend programming language |
| NestJS | Backend framework |
| REST API | Client-server communication |
| Prisma | Database ORM |
| Zod / class-validator | Request validation |

### Backend responsibilities
- User authentication and authorisation.
- Book and library management.
- PDF upload coordination.
- Book metadata management.
- Listening progress management.
- Narrator and companion preferences.
- Audio generation coordination.
- Story Companion requests.
- Sarvam API integration.
- AI request orchestration.
- Processing job management.
- File access and security.

We will use a modular monolith architecture rather than introducing unnecessary microservices.

---

## 4. Python Document Processing Service

| Technology | Purpose |
|---|---|
| Python | Document processing |
| FastAPI | Python service framework |
| PyMuPDF | PDF inspection, splitting and page handling |
| Pydantic | Data validation |
| Sarvam Document AI | Primary document extraction and OCR |

### Responsibilities
1. Validate uploaded PDFs.
2. Inspect document metadata and page count.
3. Split large PDFs into supported processing batches.
4. Send documents to Sarvam Document AI.
5. Receive extracted text and structured content.
6. Preserve page numbers and reading order.
7. Organise chapters, headings and paragraphs.
8. Handle scanned documents through OCR.
9. Prepare clean text for narration and AI retrieval.

**Important:** Sarvam Document AI is our primary PDF extraction and OCR engine. PyMuPDF is used for supporting PDF operations and fallback processing.

Tesseract may be retained as an optional local OCR fallback, but it is not our primary OCR solution.

---

# 5. Sarvam AI Ecosystem

Sarvam will be our primary AI provider.

We will integrate multiple Sarvam products into Reamora, with three primary integrations prioritised for the hackathon.

## 5.1 Primary integrations

### A. Sarvam Document AI

**Purpose:** PDF intelligence and book ingestion.

Features:
- PDF parsing.
- Text extraction.
- OCR for scanned books.
- Document structure extraction.
- Metadata extraction where supported.
- Document classification.
- Document splitting where applicable.
- Translation where applicable.

Reamora usage:
- Read uploaded books.
- Extract original text.
- Identify document structure.
- Process scanned pages.
- Prepare content for narration.
- Preserve page-level information.

### B. Sarvam Bulbul

**Purpose:** AI text-to-speech.

Features:
- Natural AI narration.
- Different narrator voices.
- Spoken Story Companion responses.
- Multilingual speech generation.
- Audio generation in manageable chunks.

Reamora usage:
- Generate book narration.
- Allow users to choose narrators.
- Generate spoken companion answers.
- Support listening speed and playback controls.

The backend must split long book text into supported TTS request sizes.

Specific model versions and request limits will be confirmed against current documentation before implementation.

### C. Sarvam 105B

**Purpose:** AI language model and conversational intelligence.

Features:
- Natural-language conversations.
- Reasoning.
- Book-related question answering.
- Contextual explanations.
- Tool calling where appropriate.

Reamora usage:
- AI Story Companion.
- Character explanations.
- Plot discussions.
- Theme and vocabulary explanations.
- Contextual book questions.
- Conversation history.
- Spoiler-aware responses.

The application will retrieve relevant book content before sending context to the model.

---

## 5.2 Additional Sarvam integrations

These products will be integrated into additional features where they provide genuine value.

### D. Token Factory — Embeddings

**Purpose:** Semantic search and book-context retrieval.

Features:
- Generate vector embeddings for book content.
- Search semantically similar passages.
- Retrieve relevant paragraphs and chapters.

Reamora usage:
- Semantic book search.
- Context retrieval for Story Companion.
- Related passage discovery.
- Chapter-level content search.

Embedding model selection will be benchmarked before final implementation.

### E. Saaras

**Purpose:** Speech-to-text.

Reamora usage:
- Convert spoken reader questions into text.
- Enable voice-based Story Companion interaction.
- Support multilingual speech input where supported.

### F. Dictate

**Purpose:** Speech transcription and text cleanup.

Reamora usage:
- Convert spoken questions into clean text.
- Remove unnecessary fillers.
- Improve readability of voice-input questions.

Saaras and Dictate will serve distinct input workflows rather than duplicate each other unnecessarily.

### G. Sarvam Prism

**Purpose:** Structured decisions and scoring.

Reamora usage:
- Book recommendation scoring.
- Book categorisation.
- Structured classification.
- Supporting spoiler-risk classification.

The backend will enforce spoiler restrictions independently. Prism will not be the security boundary.

### H. Mayura / Sarvam Translate

**Purpose:** Translation and transliteration.

Reamora usage:
- Translate book passages.
- Translate Story Companion responses.
- Support multilingual reading.
- Provide translated explanations.

Translation must preserve the meaning and context of the original content.

### I. Sarvam Content Studio

**Purpose:** Audio content creation.

Reamora usage:
- Audiobook dubbing experiments.
- Multilingual book trailers.
- Narration demonstrations.
- Additional voice experiences.

### J. Sarvam Voice Agents

**Purpose:** Conversational voice experiences.

Reamora usage:
- Hands-free Story Companion.
- Voice-based book discussions.
- Natural conversational interactions.

Voice Agents must be connected to Reamora's book context and spoiler restrictions.

### K. Sarvam Cowork

Not included as a core application integration.

It may be explored separately for internal operational workflows, such as processing reports and metadata research, if its capabilities and access make it worthwhile.

---

# 6. Database

| Technology | Purpose |
|---|---|
| PostgreSQL | Primary database |
| Supabase | Managed PostgreSQL hosting |
| Prisma | Database ORM |
| pgvector | Vector storage and similarity search |
| Supabase Auth | Authentication |

### Database responsibilities

Store:
- Users and profiles.
- Books and metadata.
- Chapters.
- Extracted book content.
- Page information.
- Narrator preferences.
- Companion preferences.
- Listening progress.
- Audio generation records.
- Processing job status.
- Conversation history.
- Translation records.
- Embedding references.

### pgvector

Used for:
- Book-content embeddings.
- Semantic retrieval.
- Similarity search.
- Contextual Story Companion retrieval.

---

# 7. File Storage

| Technology | Purpose |
|---|---|
| Supabase Storage (`reamora-storage`) | Primary private file and audio storage (modular `StorageProvider` for future R2 swap) |

Store:
- Original uploaded PDFs.
- Book covers.
- Generated narration audio.
- Companion voice responses.
- Other media assets.

Storage must use a private bucket (`reamora-storage`) and backend-controlled access via `SUPABASE_SERVICE_ROLE_KEY`.

Large files should not be stored directly inside PostgreSQL.

---

# 8. Story Companion — RAG Architecture

The Story Companion will use Retrieval-Augmented Generation (RAG).

| Technology | Purpose |
|---|---|
| Sarvam 105B | Generate conversational answers |
| Token Factory embeddings | Generate vector embeddings |
| PostgreSQL | Store book content and metadata |
| pgvector | Semantic retrieval |

### Workflow

1. User uploads a book.
2. Document AI extracts the text.
3. Python organises the content into chapters and chunks.
4. The embedding model generates vectors.
5. Vectors and associated metadata are stored.
6. User asks the Story Companion a question.
7. The backend retrieves relevant passages.
8. Retrieval is restricted to the user's permitted reading position.
9. Sarvam 105B receives the question and retrieved context.
10. The companion generates an answer.
11. Bulbul can convert the answer into speech.

### Spoiler protection

Spoiler protection must be enforced by backend retrieval rules.

The system must:
- Track the user's current reading position.
- Restrict retrieval to accessible content.
- Prevent future chapters from entering the model context.
- Allow explicit spoiler permission if the user enables it.

A prompt alone is not sufficient to guarantee spoiler protection.

---

# 9. Audio and Playback System

| Technology | Purpose |
|---|---|
| Sarvam Bulbul | Text-to-speech |
| HTML Audio API | Audio playback |
| React | Custom audio player |
| Zustand | Playback state |
| PostgreSQL | Listening progress |
| Supabase Storage | Audio storage (`reamora-storage`) |

### Features
- Play and pause.
- Seek and progress tracking.
- Playback speed.
- Volume controls.
- Narrator selection.
- Previous and next segment.
- Automatic progression.
- Resume listening.
- Persistent listening position.

### Synchronisation

Initially, narration will use segment-level synchronisation.

Every audio segment should be associated with:
- Book ID.
- Chapter ID.
- Page number.
- Text segment ID.
- Audio file location.
- Segment order.

Word-level timing will be explored later through forced alignment or other timing solutions if required.

---

# 10. Background Processing

| Technology | Purpose |
|---|---|
| Trigger.dev | Background workflow orchestration |
| Python FastAPI | Document processing |
| PostgreSQL | Job metadata and status |

Background workflows:
- PDF ingestion.
- Document AI parsing.
- OCR processing.
- Chapter organisation.
- Embedding generation.
- Audio generation.
- Translation.
- Audio storage.
- Retry and failure recovery.

Trigger.dev is the initial orchestration candidate. Its integration with the Python processing service must be validated before implementation.

Redis + BullMQ may be considered if a separate queue is required.

---

# 11. Authentication and Security

| Technology | Purpose |
|---|---|
| Supabase Auth | Authentication |
| NestJS guards | API authorisation |
| HTTPS | Secure communication |
| Supabase Storage (`reamora-storage`) | Private file storage (backend service-role access) |
| Environment variables | Secret management |
| Zod / class-validator | Input validation |

Security requirements:
- Never expose Sarvam API keys to the frontend.
- Keep AI provider requests server-side.
- Restrict users to their own books and audio.
- Validate uploaded documents.
- Apply upload size limits.
- Use signed URLs or authenticated media access.
- Rate-limit expensive AI operations.
- Protect user conversations and uploaded documents.

---

# 12. Deployment and Hosting

| Technology | Purpose |
|---|---|
| Vercel | Frontend hosting |
| Railway / Render | NestJS backend hosting |
| Railway / Render | Python processing service |
| Supabase | Database, authentication, and private object storage (`reamora-storage`) |

Final backend hosting will be selected after testing deployment reliability, worker support, cost and performance.

---

# 13. Testing and Monitoring

| Technology | Purpose |
|---|---|
| Vitest | Unit testing |
| Playwright | End-to-end testing |
| Jest / Supertest | Backend testing |
| Pytest | Python service testing |
| Sentry | Error monitoring |
| PostHog | Product analytics |
| OpenTelemetry | Future tracing |

Important test cases:
- PDF extraction accuracy.
- Scanned PDF OCR.
- Page and chapter preservation.
- Audio generation.
- Playback synchronisation.
- Listening progress persistence.
- Story Companion accuracy.
- Spoiler prevention.
- Voice input.
- Translation quality.
- API security.
- Background job recovery.

---

# 14. Monorepo Structure

```text
reamora/
│
├── apps/
│   ├── web/                  # Next.js frontend
│   ├── api/                  # NestJS backend
│   └── processor/            # Python FastAPI service
│
├── packages/
│   ├── shared-types/         # Shared TypeScript types
│   ├── api-contracts/        # API contracts and schemas
│   └── ui/                   # Shared UI components
│
├── docs/
│   ├── README.md
│   ├── PRD.md
│   ├── FEATURES.md
│   ├── TECH_STACK.md
│   ├── UI_UX_GUIDELINES.md
│   ├── ARCHITECTURE.md
│   ├── DB_SCHEMA.md
│   ├── API_SPECIFICATION.md
│   ├── AI_INTEGRATION.md
│   └── DEVELOPMENT_ROADMAP.md
│
├── package.json
├── pnpm-workspace.yaml
├── turbo.json
└── README.md
```

### Monorepo tooling

- pnpm workspaces.
- Turborepo.
- Python dependencies managed separately.

---

# 15. Final Technology Summary

| Layer | Technology |
|---|---|
| Frontend | Next.js + React |
| Frontend language | TypeScript |
| Styling | Tailwind CSS + shadcn/ui |
| Main backend | NestJS + Node.js |
| Backend language | TypeScript |
| Document processing | Python + FastAPI |
| PDF extraction and OCR | Sarvam Document AI |
| PDF utilities | PyMuPDF |
| Main LLM | Sarvam 105B |
| Text-to-speech | Sarvam Bulbul |
| Embeddings | Token Factory |
| Speech-to-text | Saaras |
| Speech cleanup | Dictate |
| Structured scoring | Sarvam Prism |
| Translation | Mayura / Sarvam Translate |
| Audio creation | Content Studio |
| Voice interaction | Voice Agents |
| Database | PostgreSQL |
| Database hosting | Supabase |
| ORM | Prisma |
| Vector search | pgvector |
| Storage | Supabase Storage (`reamora-storage`) |
| Authentication | Supabase Auth |
| Background workflows | Trigger.dev |
| Frontend hosting | Vercel |
| Backend hosting | Railway / Render |
| Testing | Vitest + Playwright + Pytest |
| Monitoring | Sentry + PostHog |

---

# 16. Architectural Principles

1. **Sarvam-first AI:** Prefer Sarvam services for supported AI capabilities.
2. **Listening-first experience:** Design the platform around narration and audio.
3. **Original text preservation:** Never silently rewrite the original book content.
4. **Modular monolith:** Avoid unnecessary microservices.
5. **Provider abstraction:** Keep Sarvam integrations behind internal service interfaces.
6. **Asynchronous processing:** Long-running document and audio jobs must run in the background.
7. **Spoiler-aware retrieval:** Enforce reading-position restrictions in the backend.
8. **Secure storage:** Keep PDFs and audio files private.
9. **Cost awareness:** Track document processing, embedding, narration and translation costs.
10. **Failure recovery:** Background jobs must support retries and partial recovery.
11. **Scalability:** Keep large media outside the relational database.
12. **Testing before expansion:** Validate each Sarvam integration with actual book content before relying on it in production.

---

## Final Direction

Reamora will use TypeScript for the application and primary backend, Python for document processing, and Sarvam as its primary AI ecosystem.

The three primary hackathon integrations are:

1. Sarvam Document AI.
2. Sarvam Bulbul.
3. Sarvam 105B.

Additional Sarvam products will support semantic retrieval, voice interaction, translation, classification and audio experiences.

All model versions, API limits, pricing, product access and hackathon scoring eligibility must be verified against current official documentation before implementation.