# Reamora — Development Roadmap

**Product:** Reamora  
**Tagline:** Listen to more. Remember more.  
**Document Type:** Development Roadmap  
**Current Stage:** Frontend-First + Initial Sarvam AI Integrations (Bulbul v4 Flash & Document AI Parse)  
**Approach:** Frontend-first with swappable services, plus Next.js server-side routes for live Sarvam TTS & PDF parsing

---

## Current Stage: Frontend-Only Development

The immediate objective is to complete a functional, responsive frontend using mock data before beginning backend implementation.

During this stage, Reamora will be built exclusively as a Next.js, React, TypeScript, Tailwind CSS, and shadcn/ui frontend application. Backend servers, databases, authentication providers, Python document processing, cloud storage, and live Sarvam AI integrations are intentionally deferred to **Phase 8 — Backend Integration (Future)**.

Other architecture and specification documents in `docs/` (`PRD.md`, `Features.md`, `Techstack.md`, `Architecture.md`, `DB_scehma.md`, `APi.md`, and `AI_Integration.md`) describe the intended long-term product and full-stack architecture and remain the reference for Phase 8.

---

## 1. Development Philosophy

Reamora is being developed in two major stages:

1. **Stage 1 — Frontend-Only Product Experience (Phases 1–7):** Deliver the complete, interactive user interface and user journey using structured mock data, simulated workflows, and clean service interfaces.
2. **Stage 2 — Backend & AI Integration (Phase 8):** Replace the mock service implementations with real NestJS APIs, PostgreSQL/Prisma persistence, Supabase Auth, Cloudflare R2 storage, Python document processing, and Sarvam AI integrations.

### Core principles for the frontend-only stage

- **Use mock data everywhere real backend data will eventually be required** (books, chapters, segments, narrators, user profiles, companion conversations, and reading progress).
- **Simulate core workflows realistically** — PDF uploads and document processing, audio playback and narration, and Story Companion responses should feel responsive and interactive.
- **Make frontend interactions functional wherever reasonably possible** (filtering, searching, opening books, navigating chapters, playing/pausing simulated narration, toggling spoilers, updating preferences in client state/localStorage).
- **Do not make actual API calls to Sarvam.**
- **Do not create database dependencies.**
- **Do not implement backend functionality.**
- **Keep components modular and reusable.**
- **Separate mock data, types, hooks, and services from UI components.**
- **Design service interfaces so that mock implementations can later be replaced by real API implementations** without rewriting UI components.

---

## 2. Development Phases Overview

| Phase | Focus | Stage | Priority |
|---|---|---|---|
| 1 | Frontend Foundation | Frontend-Only | Critical |
| 2 | Public Website | Frontend-Only | Critical |
| 3 | Main Application Interface | Frontend-Only | Critical |
| 4 | Book Player | Frontend-Only | Critical |
| 5 | Story Companion | Frontend-Only | High |
| 6 | Settings and Profile | Frontend-Only | High |
| 7 | Frontend Polish | Frontend-Only | Critical |
| 8 | Backend Integration (Future) | Full-Stack | Deferred |

---

## Phase 1 — Frontend Foundation

**Goal:** Establish the Next.js frontend project structure, design system, routing, and mock service architecture.

### Tasks

- [ ] Set up Next.js, React, and TypeScript.
- [ ] Configure Tailwind CSS and `shadcn/ui`.
- [ ] Establish a clean, modular project folder structure.
- [ ] Configure ESLint, Prettier, and TypeScript strictness rules.
- [ ] Build core reusable UI components (buttons, cards, modals/dialogs, inputs, badges, skeletons, empty states).
- [ ] Set up application routing and shared layouts (public layout vs. authenticated app shell).
- [ ] Define TypeScript domain types (books, chapters, reading segments, narrators, companion messages, user preferences).
- [ ] Design service interfaces (e.g., `LibraryService`, `PlayerService`, `CompanionService`, `SettingsService`, `AuthService`) decoupled from UI components.
- [ ] Implement mock data fixtures and mock service implementations.
- [ ] Create custom React hooks to bridge UI components and services.

### Suggested frontend structure

```text
src/
├── app/                   # Next.js App Router pages and layouts
├── components/
│   ├── ui/                # shadcn/ui primitives
│   ├── layout/            # Sidebar, header, shells
│   ├── public/            # Landing, about, features, auth UI
│   ├── library/           # Book cards, upload simulator, filters
│   ├── player/            # Reader, audio controls, chapter nav
│   ├── companion/         # Chat UI, suggested prompts, history
│   └── settings/          # Preference panels and profile UI
├── hooks/                 # Custom hooks consuming service interfaces
├── services/
│   ├── interfaces/        # Swappable service contracts
│   └── mock/              # Mock implementations for Stage 1
├── data/                  # Realistic mock books, narrators, responses
├── types/                 # Shared TypeScript interfaces and types
└── lib/                   # Utilities, formatters, storage helpers
```

### Completion criteria

- The Next.js application builds and runs cleanly.
- Routing and layouts work for both public and app sections.
- Service interfaces, hooks, types, and mock data are cleanly separated from UI components.

---

## Phase 2 — Public Website

**Goal:** Build the public-facing marketing pages and authentication UI flows.

### Tasks

- [ ] Build the Landing page (hero, value proposition, product preview, CTA).
- [ ] Build the About page.
- [ ] Build the Features page.
- [ ] Build the Login interface (with simulated sign-in state).
- [ ] Build the Signup interface (with form validation and simulated onboarding).
- [ ] Build the Forgot Password interface (with simulated reset confirmation).

### Completion criteria

Visitors can browse the public website, understand Reamora's value proposition, and navigate smoothly through the simulated Login, Signup, and Forgot Password flows into the main application.

---

## Phase 3 — Main Application Interface

**Goal:** Build the core application shell, navigation, and discovery/library experiences using mock data.

### Tasks

- [ ] Build the Dashboard shell and responsive Sidebar/navigation.
- [ ] Build the **Home** view (Continue Listening, recently opened books, quick stats/recommendations).
- [ ] Build the **Explore** view (curated/sample books, categories, search and filtering).
- [ ] Build **My Library** (book grid/list, search, sort/filter, open book, delete/remove from mock state).
- [ ] Build a simulated PDF upload modal/flow (drag-and-drop, simulated upload progress, simulated processing states, and adding a mock book to the library).
- [ ] Build the **Explore Narrators** view (narrator cards, voice style tags, sample preview simulation, selecting a preferred narrator).

### Completion criteria

Users can navigate between Home, Explore, My Library, and Explore Narrators, search and filter mock books, simulate uploading a PDF, and launch any book into the Book Player.

---

## Phase 4 — Book Player

**Goal:** Deliver an immersive, book-like reading and listening experience (implemented with live Sarvam Bulbul v4 Flash narration and Document AI parsed PDFs).

### Tasks

- [x] Build the book-like reading interface (clean typography, comfortable line length, page/section layout).
- [x] Build section/chapter navigation (previous/next section, jump by clicking any segment).
- [x] Connect real Sarvam Bulbul v4 Flash audio playback via `/api/sarvam/tts`.
- [x] Implement playback controls:
  - Play / Pause / Resume
  - Previous / Next segment
  - Seek bar / scrub within segment
  - Playback speed selector (`0.75x`, `1.0x`, `1.25x`, `1.5x`, `1.75x`, `2.0x`)
  - In-player narrator selector (keeps current reading position)
  - Volume control and mute toggle
- [x] Implement segment-level text highlighting and auto-advance synchronisation.
- [x] Persist reading position in browser `localStorage` (`reamora-library-v1`).

### Completion criteria

A user can open a book, navigate chapters, play/pause simulated narration, see the corresponding text segment highlight and advance in sync, adjust speed/volume, and track reading progress.

---

## Phase 5 — Story Companion

**Goal:** Build the interactive AI Story Companion chat interface powered by Sarvam 105B.

### Tasks

- [x] Build the Story Companion chat drawer integrated into `/player/[bookId]`.
- [x] Implement suggested literary questions.
- [x] Implement streaming Sarvam 105B responses via `POST /api/sarvam/story-companion`.
- [x] Implement Sarvam Embeddings (`embeddinggemma-2`) + IndexedDB semantic RAG retrieval (`buildSemanticCompanionContext`).
- [x] Build the conversation history UI (persisted in `localStorage` per book, with New Chat / Clear).
- [x] Implement spoiler preference controls (enforced at context-retrieval time using `furthestSegmentIndex`).

### Completion criteria

Users can open the Story Companion, click suggested questions or ask custom ones, receive realistic simulated responses with loading states, view conversation history, and control spoiler behaviour.

---

## Phase 6 — Settings and Profile

**Goal:** Allow users to personalise their reading, narration, companion, and account interfaces.

### Tasks

- [ ] Build the Settings page layout with clear sections.
- [ ] Implement narrator preferences (default narrator, default playback speed, auto-play settings).
- [ ] Implement companion preferences (companion tone/personality mode, default spoiler protection setting).
- [ ] Implement appearance settings (theme mode, reader font size/spacing preferences).
- [ ] Build Profile and account interfaces (display name, email, avatar, simulated password/account actions).
- [ ] Persist preferences locally (e.g., via `localStorage` behind the mock `SettingsService`) so changes apply across the app.

### Completion criteria

Users can update their narrator, companion, appearance, and profile settings, and those preferences visibly affect the player, companion, and UI across sessions.

---

## Phase 7 — Frontend Polish

**Goal:** Elevate the frontend to production-grade UI quality, responsiveness, accessibility, and test coverage before backend work begins.

### Tasks

- [ ] Audit and refine responsive design across mobile, tablet, and desktop viewports.
- [ ] Ensure consistent loading, empty, and error states across all views and flows (including simulated error/retry states).
- [ ] Add thoughtful animations and transitions (page transitions, player drawer, segment highlight transitions, micro-interactions).
- [ ] Audit accessibility (keyboard navigation, focus management, ARIA labels, colour contrast, screen-reader support for player and chat controls).
- [ ] Review UI consistency (spacing, typography, component variants, copy).
- [ ] Set up frontend testing (Vitest + React Testing Library for components/hooks/mock services, and optionally Playwright for key UI flows).
- [ ] Verify no backend, database, or live Sarvam API dependencies exist in the codebase.

### Completion criteria

The entire frontend is responsive, accessible, visually cohesive, covered by frontend tests, and ready for backend APIs to be plugged into its service interfaces.

---

## Phase 8 — Backend Integration (Future)

**Goal:** Connect the completed frontend to the full-stack backend, storage, processing pipeline, and Sarvam AI services.

> **Note:** Do not start Phase 8 until Phases 1–7 are complete. Refer to `Architecture.md`, `DB_scehma.md`, `APi.md`, and `AI_Integration.md` for full technical specifications.

### Tasks

- [ ] Set up the NestJS backend (`apps/api`).
- [ ] Configure PostgreSQL and Prisma schema (`DB_scehma.md`).
- [ ] Integrate Supabase Auth for real registration, login, session management, and route protection.
- [ ] Configure Supabase Storage (`reamora-storage`) for private PDF and generated audio storage (modular `StorageProvider` for future Cloudflare R2 migration).
- [ ] Build the Python FastAPI document processing service (PyMuPDF + Sarvam Document AI + OCR + chapter/segment extraction).
- [ ] Integrate Sarvam AI services (Bulbul for narration, Sarvam 105B + Embeddings + pgvector for Story Companion).
- [ ] Enforce server-side spoiler protection and user-level resource permissions.
- [ ] Replace Stage 1 mock service implementations with real API client implementations matching the existing service interfaces.
- [ ] Run end-to-end integration testing, security hardening, and production deployment.

### Completion criteria

All mock services are replaced by real backend implementations, and the end-to-end workflow (**Upload → Process → Read → Listen → Understand → Resume**) works with real data and AI services.

---

## 3. Scope Summary (Frontend-Only Stage)

### In scope for Phases 1–7

- Complete Next.js + React + TypeScript + Tailwind CSS + shadcn/ui frontend.
- Swappable service interfaces with realistic mock implementations.
- Public website (Landing, About, Features, Auth UIs).
- Main app shell (Dashboard, Sidebar, Home, Explore, My Library, Explore Narrators).
- Simulated PDF upload and processing UI.
- Book Player with simulated audio playback, controls, and segment-level text highlighting.
- Story Companion chat UI with suggested questions, mock responses, history, and spoiler controls.
- Settings and Profile interfaces with local persistence.
- Responsive design, loading/empty/error states, animations, accessibility, and frontend tests.

### Out of scope until Phase 8

- NestJS backend APIs.
- PostgreSQL / Prisma / pgvector database setup.
- Supabase Auth integration.
- Supabase Storage (`reamora-storage`) private file storage.
- Python FastAPI PDF/OCR processing service.
- Live Sarvam AI API calls (Document AI, Bulbul, Sarvam 105B, Embeddings, etc.).

---

## 4. Development Order and Dependencies

```text
Phase 1: Frontend Foundation (Setup, UI Kit, Layouts, Types, Mock Services)
     |
     v
Phase 2: Public Website (Landing, About, Features, Auth UIs)
     |
     v
Phase 3: Main Application Interface (Dashboard, Home, Explore, Library, Narrators)
     |
     v
Phase 4: Book Player (Reader, Chapter Nav, Simulated Audio & Sync, Progress UI)
     |
     v
Phase 5: Story Companion (Chat UI, Suggested Questions, Mock AI, History, Spoilers)
     |
     v
Phase 6: Settings and Profile (Narrator, Companion, Appearance, Account UIs)
     |
     v
Phase 7: Frontend Polish (Responsiveness, States, Animations, A11y, Tests)
     |
     v
Phase 8: Backend Integration (Future — NestJS, DB, Auth, R2, Python, Sarvam)
```

---

## 5. Development Rules (Frontend-Only Stage)

1. **Frontend only for Phases 1–7:** Do not introduce database clients, backend servers, or external AI API calls.
2. **Respect architectural boundaries:** Keep mock data, TypeScript types, custom hooks, and service implementations separate from UI components.
3. **Code to interfaces:** UI components and hooks should consume service interfaces so mock services can be swapped for real API services in Phase 8 with minimal refactoring.
4. **Keep components modular and reusable:** Avoid monolithic page files; compose smaller, well-structured components.
5. **Make interactions genuinely usable:** Simulate state transitions, playback timers, search/filtering, and local persistence rather than building static mockups.
6. **Handle all UI states:** Every view must account for loading, empty, and error states.
7. **Preserve long-term docs:** Keep `PRD.md`, `Features.md`, `Techstack.md`, `Architecture.md`, `DB_scehma.md`, `APi.md`, and `AI_Integration.md` intact as the blueprint for Phase 8.

---

## 6. Definition of Done

### For Phases 1–7 (Frontend-Only Stage)

A frontend feature is complete when:

- The UI is responsive, accessible, and matches the design system.
- Interactions work smoothly using mock services and realistic mock data.
- Business logic, mock data, types, and services are cleanly separated from UI components.
- Service interfaces are structured for future real API replacement.
- Loading, empty, and error states are implemented.
- Relevant frontend tests pass with no backend or external API dependencies.

### For Phase 8 (Backend Integration — Future)

A feature is production-complete when:

- Its mock service is replaced by a real API implementation.
- Backend validation, database persistence, authentication, and authorisation work end to end.
- Integration and end-to-end tests pass with real data.
