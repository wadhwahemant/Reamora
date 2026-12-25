# DEVELOPMENT_ROADMAP.md

# Reamora — Development Roadmap

**Product:** Reamora  
**Tagline:** Listen to more. Remember more.  
**Document Type:** Development Roadmap  
**Status:** Initial Plan  
**Approach:** MVP-first, iterative development

---

## 1. Development Philosophy

Reamora should be developed incrementally.

The first objective is not to build every proposed feature. It is to deliver a reliable end-to-end experience:

1. A user creates an account.
2. The user uploads a PDF.
3. Reamora extracts and processes the document.
4. The user opens the book in the player.
5. The user listens to AI-generated narration.
6. The user follows the corresponding text.
7. The user asks the Story Companion questions about the book.
8. Reading and listening progress is saved.

Every development phase should move us closer to this complete workflow.

### Core principles

- Build working features before adding complexity.
- Keep frontend, backend and Python processing responsibilities separate.
- Integrate Sarvam products incrementally.
- Test integrations independently before connecting them to the complete application.
- Avoid premature microservices.
- Keep API keys and sensitive operations on the server.
- Prioritise reliability, security and user experience over feature count.

---

## 2. Development Phases

| Phase | Focus | Priority |
|---|---|---|
| 0 | Project foundation and setup | Critical |
| 1 | Authentication and user management | Critical |
| 2 | PDF upload and document processing | Critical |
| 3 | Library and book management | Critical |
| 4 | AI narration and audio player | Critical |
| 5 | Text-audio synchronisation | Critical |
| 6 | Story Companion | High |
| 7 | Settings and personalisation | High |
| 8 | Additional Sarvam integrations | Medium |
| 9 | Testing, security and optimisation | Critical |
| 10 | Deployment and launch | Critical |

---

## Phase 0 — Project Foundation

**Goal:** Establish the development environment and application structure.

### Tasks

- [ ] Create the GitHub repository.
- [ ] Initialise the pnpm workspace.
- [ ] Configure Turborepo.
- [ ] Create the Next.js frontend.
- [ ] Create the NestJS backend.
- [ ] Create the Python FastAPI processing service.
- [ ] Configure TypeScript and Python development environments.
- [ ] Configure ESLint, Prettier and formatting rules.
- [ ] Set up environment variable management.
- [ ] Configure PostgreSQL through Supabase.
- [ ] Initialise Prisma.
- [ ] Configure Cloudflare R2.
- [ ] Create development and production environment configurations.
- [ ] Establish Git branching and pull request conventions.

### Initial project structure

```text
reamora/
│
├── apps/
│   ├── web/                 # Next.js frontend
│   └── api/                 # NestJS backend
│
├── services/
│   └── document-processor/  # FastAPI + Python
│
├── packages/
│   ├── types/               # Shared TypeScript types
│   ├── config/              # Shared configurations
│   └── validators/          # Shared validation schemas
│
├── prisma/
│   └── schema.prisma
│
├── docs/
│
├── package.json
├── pnpm-workspace.yaml
└── turbo.json
```

### Completion criteria

- All three applications start independently.
- Frontend can communicate with the backend.
- Backend can connect to PostgreSQL.
- Python service can receive and respond to requests.
- Environment variables are configured securely.

---

## Phase 1 — Authentication and User Management

**Goal:** Allow users to securely register and access their accounts.

### Tasks

- [ ] Integrate Supabase Auth.
- [ ] Implement registration.
- [ ] Implement login and logout.
- [ ] Implement email verification.
- [ ] Implement password reset.
- [ ] Implement protected frontend routes.
- [ ] Implement backend authentication verification.
- [ ] Create user profile records.
- [ ] Configure user-specific database access policies.
- [ ] Add account settings.

### Completion criteria

A user can register, log in, log out, recover their account and access only their own protected resources.

---

## Phase 2 — PDF Upload and Document Processing

**Goal:** Allow users to upload PDFs and convert them into structured, readable book content.

This is one of Reamora's most important technical components.

### Tasks

**Backend and storage**

- [ ] Create the document upload API.
- [ ] Validate file type and file size.
- [ ] Generate unique storage keys.
- [ ] Upload PDFs to private Cloudflare R2 storage.
- [ ] Create document records in PostgreSQL.
- [ ] Implement upload status tracking.
- [ ] Implement processing status tracking.

**Python processing service**

- [ ] Build the FastAPI processing endpoints.
- [ ] Integrate PyMuPDF for PDF inspection.
- [ ] Integrate Sarvam Document AI.
- [ ] Implement scanned PDF detection.
- [ ] Implement OCR processing where necessary.
- [ ] Extract page-level text.
- [ ] Extract available document metadata.
- [ ] Identify chapter and section boundaries.
- [ ] Preserve original page numbers.
- [ ] Store structured extraction results.
- [ ] Implement processing error handling.

**Frontend**

- [ ] Build the PDF upload interface.
- [ ] Implement drag-and-drop upload.
- [ ] Show upload progress.
- [ ] Show document processing status.
- [ ] Show success and failure states.
- [ ] Allow users to retry failed processing jobs.

### Completion criteria

A user can upload a PDF and receive a processed document containing structured text, page information and available metadata.

The extracted content must preserve the original wording.

---

## Phase 3 — Library and Book Management

**Goal:** Give users a place to manage their uploaded books.

### Tasks

- [ ] Build the Home dashboard.
- [ ] Build My Library.
- [ ] Display uploaded book covers.
- [ ] Display title and author metadata.
- [ ] Display processing status.
- [ ] Implement book search.
- [ ] Implement sorting and filtering.
- [ ] Implement opening a book.
- [ ] Implement deleting a book.
- [ ] Implement book-specific storage permissions.
- [ ] Implement recently opened books.
- [ ] Implement Continue Listening.

### Completion criteria

Users can upload, view, search, open and delete their books.

The dashboard should reflect actual database records rather than hardcoded sample data.

---

## Phase 4 — AI Narration and Audio Player

**Goal:** Convert extracted book content into natural AI-generated speech.

### Sarvam integration

Primary product: **Sarvam Bulbul**

### Tasks

- [ ] Verify the current Sarvam Bulbul API and model capabilities.
- [ ] Create a server-side Sarvam integration module.
- [ ] Implement text-to-speech generation.
- [ ] Implement text chunking.
- [ ] Generate audio chapter by chapter or in smaller segments.
- [ ] Store generated audio in Cloudflare R2.
- [ ] Store audio metadata in PostgreSQL.
- [ ] Implement audio generation status.
- [ ] Implement audio caching.
- [ ] Handle API failures and retryable errors.
- [ ] Implement narrator selection.
- [ ] Implement narration speed controls where supported.
- [ ] Build the audio playback interface.

### Audio player features

- [ ] Play and pause.
- [ ] Previous and next segment.
- [ ] Seek through audio.
- [ ] Playback speed.
- [ ] Volume control.
- [ ] Chapter navigation.
- [ ] Audio loading states.
- [ ] Error and retry states.

### Completion criteria

A user can open a processed book and listen to generated narration through the player.

Audio should be reusable where the same text, voice and relevant generation settings are requested.

---

## Phase 5 — Text and Audio Synchronisation

**Goal:** Make the reading experience follow the narration.

This phase is essential to Reamora's identity as a listening-first reading platform.

### Tasks

- [ ] Divide extracted content into stable reading segments.
- [ ] Associate narration segments with their source text.
- [ ] Store segment ordering.
- [ ] Store page and chapter references.
- [ ] Track the currently playing segment.
- [ ] Highlight the corresponding text in the player.
- [ ] Automatically advance to the next segment.
- [ ] Maintain text and audio progress.
- [ ] Handle seeking and navigation.
- [ ] Restore playback position after leaving the player.
- [ ] Test synchronisation across different PDF layouts.

### Important implementation note

Do not assume that generated audio will automatically provide precise word-level timestamps.

Start with segment-level synchronisation. Investigate timestamp or alignment capabilities separately before promising word-level highlighting.

### Completion criteria

The player displays the correct reading segment while its corresponding audio is playing, and users can resume from their previous position.

---

## Phase 6 — AI Story Companion

**Goal:** Give users an AI companion that understands the book they are reading.

### Sarvam integration

Primary product: **Sarvam 105B**

Retrieval support: **Sarvam Embeddings + PostgreSQL pgvector**

### Tasks

- [ ] Verify the current Sarvam chat completion API.
- [ ] Implement the LLM integration module.
- [ ] Integrate the embedding model.
- [ ] Generate embeddings for processed text chunks.
- [ ] Store embeddings using pgvector.
- [ ] Implement semantic retrieval.
- [ ] Implement book-specific context retrieval.
- [ ] Build the Story Companion chat interface.
- [ ] Implement suggested questions.
- [ ] Implement explanations of characters, events and concepts.
- [ ] Implement contextual answers.
- [ ] Implement conversation history.
- [ ] Implement conversation memory where appropriate.
- [ ] Add response loading and error states.

### Spoiler protection

Spoiler protection must be enforced by the backend.

The system should:

1. Read the user's current chapter and reading position.
2. Determine the allowed content boundary.
3. Restrict retrieval to permitted sections.
4. Generate answers using only the retrieved context.
5. Avoid revealing later events unless the user explicitly enables spoilers.

### Completion criteria

The companion can answer questions about the uploaded book using retrieved content and respects the user's spoiler preferences.

---

## Phase 7 — Settings and Personalisation

**Goal:** Let users customise their reading and listening experience.

### Tasks

- [ ] Build the Settings page.
- [ ] Implement narrator selection.
- [ ] Implement companion voice selection where supported.
- [ ] Implement narration speed preferences.
- [ ] Implement volume preferences.
- [ ] Implement companion personality modes.
- [ ] Implement spoiler preferences.
- [ ] Implement appearance preferences.
- [ ] Persist preferences in the database.
- [ ] Apply preferences across sessions.

### Completion criteria

User preferences are saved and consistently applied across the application.

---

## Phase 8 — Additional Sarvam Integrations

**Goal:** Expand Reamora's AI capabilities after the core experience works.

These integrations are optional and must not delay the MVP.

| Sarvam product | Potential use | Priority |
|---|---|---|
| Document AI | PDF extraction and OCR | Core |
| Bulbul | Book narration | Core |
| Sarvam 105B | Story Companion | Core |
| Embeddings | Semantic retrieval | High |
| Saaras | Voice-based questions | Medium |
| Dictate | Speech input refinement | Medium |
| Mayura / Translate | Multilingual reading | Low |
| Prism | Classification or scoring | Experimental |
| Content Studio | Advanced audio workflows | Experimental |
| Voice Agents | Hands-free companion | Experimental |

### Tasks

- [ ] Evaluate Saaras for voice-based questions.
- [ ] Evaluate Dictate for speech input refinement.
- [ ] Evaluate multilingual translation.
- [ ] Investigate Prism's available capabilities.
- [ ] Investigate Content Studio integration.
- [ ] Investigate Voice Agents integration.
- [ ] Verify API access, pricing and technical constraints.
- [ ] Add integrations only when they provide meaningful product value.

**Important:** The table describes potential use cases, not confirmed API capabilities. Verify current documentation, access requirements and supported workflows before implementation.

---

## Phase 9 — Testing, Security and Optimisation

**Goal:** Make Reamora reliable enough for real users.

### Frontend testing

- [ ] Configure Vitest.
- [ ] Write component tests.
- [ ] Test authentication flows.
- [ ] Test upload interactions.
- [ ] Test the audio player.
- [ ] Test Story Companion interactions.
- [ ] Configure Playwright for end-to-end tests.

### Backend testing

- [ ] Test authentication and authorisation.
- [ ] Test document APIs.
- [ ] Test library APIs.
- [ ] Test playback progress APIs.
- [ ] Test AI integration modules.
- [ ] Test background processing workflows.
- [ ] Test error handling and retry behaviour.

### Python testing

- [ ] Configure Pytest.
- [ ] Test PDF extraction.
- [ ] Test OCR workflows.
- [ ] Test document parsing failures.
- [ ] Test large documents.
- [ ] Test page and chapter mapping.

### Security

- [ ] Validate all incoming requests.
- [ ] Implement rate limiting.
- [ ] Enforce user-level resource permissions.
- [ ] Secure file upload and download access.
- [ ] Keep AI API keys server-side.
- [ ] Use private storage buckets.
- [ ] Implement secure signed URLs.
- [ ] Review database access policies.
- [ ] Avoid logging sensitive document contents.
- [ ] Implement safe error responses.

### Performance

- [ ] Optimise PDF processing.
- [ ] Use background jobs for long-running tasks.
- [ ] Cache generated audio.
- [ ] Optimise database queries.
- [ ] Implement pagination where appropriate.
- [ ] Test large PDFs.
- [ ] Test concurrent uploads.
- [ ] Test concurrent audio generation.
- [ ] Monitor AI API latency and costs.

### Completion criteria

Critical user journeys work reliably, security checks pass and the application handles expected workloads without major failures.

---

## Phase 10 — Deployment and Launch

**Goal:** Deploy Reamora to a production environment.

### Deployment architecture

| Component | Deployment |
|---|---|
| Frontend | Vercel |
| NestJS backend | Railway or Render |
| Python processor | Railway or Render |
| Database | Supabase PostgreSQL |
| File storage | Cloudflare R2 |
| Authentication | Supabase Auth |
| Monitoring | Sentry |
| Product analytics | PostHog |

Final hosting choices should be based on integration testing, performance and cost.

### Tasks

- [ ] Configure production environment variables.
- [ ] Deploy the frontend.
- [ ] Deploy the NestJS backend.
- [ ] Deploy the Python processing service.
- [ ] Configure production database access.
- [ ] Configure Cloudflare R2.
- [ ] Configure production CORS.
- [ ] Configure domain and DNS.
- [ ] Configure HTTPS.
- [ ] Configure error monitoring.
- [ ] Configure analytics.
- [ ] Run production smoke tests.
- [ ] Test the complete upload-to-listening workflow.
- [ ] Test Story Companion in production.
- [ ] Prepare a demo account and sample book.

### Completion criteria

Reamora is publicly accessible and the complete MVP workflow works in production.

---

## 3. Recommended MVP Scope

The MVP should focus on the smallest complete version of Reamora.

### Must have

- User registration and login.
- PDF upload.
- PDF text extraction.
- Book library.
- Book player.
- Sarvam Bulbul narration.
- Segment-level text and audio synchronisation.
- Playback progress persistence.
- Sarvam 105B Story Companion.
- Basic spoiler protection.
- Basic settings.

### Should have

- Multiple narrator choices.
- Narration speed preferences.
- Suggested companion questions.
- Resume listening.
- Basic OCR support.
- Audio caching.
- Processing retry functionality.

### Could have

- Voice-based companion interaction.
- Multilingual translation.
- Advanced companion personalities.
- Advanced narrator discovery.
- Hands-free voice agent.
- Additional Sarvam products.

### Not required for the first MVP

- Public book marketplace.
- Social reading features.
- Community discussions.
- User-created narrator marketplace.
- Advanced recommendation engine.
- Native Android or iOS applications.

---

## 4. Development Order and Dependencies

Some features depend on earlier systems being completed.

```text
Project Setup
     |
     v
Authentication
     |
     v
PDF Upload and Storage
     |
     v
Document Processing
     |
     v
Library
     |
     v
AI Narration
     |
     v
Audio Player
     |
     v
Text-Audio Synchronisation
     |
     v
Playback Progress
     |
     v
Story Companion
     |
     v
Personalisation
     |
     v
Testing and Optimisation
     |
     v
Production Deployment
```

Some work can happen in parallel:

- Frontend screen development and backend API development.
- Database schema work and API contract design.
- Python document processing and NestJS integration preparation.
- Testing infrastructure and feature development.

However, integrations should not be considered complete until the connected workflow has been tested end to end.

---

## 5. Suggested Development Milestones

These are planning estimates, not fixed deadlines. Actual duration depends on API access, implementation complexity and available development time.

| Milestone | Estimated duration | Deliverable |
|---|---:|---|
| M1 | 1 week | Project foundation |
| M2 | 1 week | Authentication |
| M3 | 2 weeks | PDF upload and processing |
| M4 | 1 week | Library |
| M5 | 2 weeks | Narration and player |
| M6 | 1 week | Text-audio synchronisation |
| M7 | 2 weeks | Story Companion |
| M8 | 1 week | Settings and personalisation |
| M9 | 1–2 weeks | Testing and optimisation |
| M10 | 1 week | Production deployment |

**Estimated total:** Approximately 13–14 weeks.

This is a preliminary estimate for a focused development effort. It should be revised after the first working PDF-processing and narration prototypes.

---

## 6. Technical Risks and Mitigation

| Risk | Impact | Mitigation |
|---|---|---|
| Sarvam API limitations | High | Test APIs early and isolate integrations |
| Large PDF processing | High | Use background jobs and chunked processing |
| Poor PDF extraction | High | Validate extraction quality and support OCR |
| Audio generation latency | High | Generate segments asynchronously and cache results |
| Text-audio mismatch | High | Begin with segment-level synchronisation |
| AI hallucinations | High | Use retrieval-grounded responses |
| Spoiler leakage | High | Enforce retrieval boundaries server-side |
| High AI costs | Medium | Cache outputs and track usage |
| Database performance | Medium | Index frequently queried fields |
| Storage costs | Medium | Monitor retention and storage usage |

---

## 7. Development Rules

The following rules should guide implementation:

1. Do not build the entire application in one enormous coding session.
2. Complete one functional module before moving to the next.
3. Keep business logic out of frontend components.
4. Keep external AI integrations behind dedicated service modules.
5. Validate data at API boundaries.
6. Use background processing for long-running tasks.
7. Maintain clear database relationships and ownership rules.
8. Write tests for critical workflows.
9. Never expose API keys in frontend code.
10. Update documentation when architecture or API contracts change.
11. Do not add optional AI integrations simply to increase the number of integrations.
12. Verify third-party API documentation before implementing against it.

---

## 8. Definition of Done

A feature is not complete merely because its interface has been created.

A feature is considered complete when:

- Its frontend interface works.
- Its backend logic is implemented.
- Database operations work correctly.
- Validation and error handling exist.
- Authentication and authorisation are enforced where required.
- Loading, empty and failure states are handled.
- Relevant tests pass.
- The feature works with real data.
- Documentation is updated where necessary.

---

## 9. Final MVP Success Criteria

Reamora's first release should demonstrate the following complete experience:

**Upload → Process → Read → Listen → Understand → Resume**

A user should be able to upload a PDF, receive structured book content, listen to natural AI narration while following the text, ask contextual questions through the Story Companion, and return later to continue from the saved position.

That is the first meaningful version of Reamora.

Everything beyond that should build on a stable foundation.