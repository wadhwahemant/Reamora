# REAMORA
## Product Requirements Document (PRD)

**Product Name:** Reamora  
**Tagline:** Listen to more. Remember more.  
**Document Version:** 1.0  
**Status:** Initial Product Definition  
**Product Type:** AI-Powered Book Listening Platform  
**Platform:** Responsive Web Application

---

# 1. Product Overview

## 1.1 What is Reamora?

Reamora is an AI-powered book listening platform that transforms uploaded books and PDFs into personalized listening experiences.

Users can upload their books, listen to them through natural AI-generated narration, follow along with beautifully formatted book pages, and interact with an AI-powered Story Companion that understands the context of the book.

Unlike conventional audiobook platforms, Reamora gives users the flexibility to bring their own books and customize how they experience them.

The platform combines three primary experiences:

1. **AI Narration:** Transform written books into natural, expressive audio.
2. **Immersive Book Player:** Follow along with the book through a beautifully typeset, page-based reading interface.
3. **Story Companion:** Interact with an AI companion that understands the book and can discuss characters, events, themes and story developments without unnecessarily revealing future spoilers.

## 1.2 Product Vision

To make experiencing books more accessible, immersive and interactive through AI-powered narration and intelligent companionship.

Reamora aims to bridge the gap between traditional reading and modern audio experiences.

## 1.3 Core Philosophy

Reamora is a listening-first product, not another e-reader.

The interface should prioritize the listening experience while allowing users to follow the original book text.

The AI companion should enhance the experience without interrupting it.

---

# 2. Problem Statement

Traditional reading requires continuous visual attention and dedicated time.

Audiobook platforms provide convenience but often restrict users to available audiobook catalogs. They also generally offer limited interaction with the actual story.

Users who own PDFs or digital books may struggle to find natural narration tools that offer a cohesive listening experience.

Additionally, readers often want to discuss a story, understand unfamiliar characters or clarify events without searching through external websites and potentially encountering spoilers.

Reamora addresses these problems by combining personal book uploads, AI narration and contextual AI companionship into one platform.

---

# 3. Target Audience

## 3.1 Primary Users

- Students who want to listen to academic or educational PDFs.
- Readers who prefer listening over traditional reading.
- People who want to consume books while multitasking.
- Readers who enjoy discussing fictional stories and characters.
- Users who own digital books but lack accessible audiobook versions.

## 3.2 User Personas

**Persona A: The Busy Reader**

Wants to consume books while travelling, exercising or performing other activities.

**Persona B: The Student**

Uploads study materials and educational PDFs and listens to their content.

**Persona C: The Curious Reader**

Enjoys discussing plot developments, characters and theories with an AI companion.

---

# 4. Product Goals

1. Allow users to upload and organize their own books.
2. Convert uploaded books into listenable experiences.
3. Provide natural and customizable AI narration.
4. Synchronize narration with displayed book text.
5. Create an immersive, distraction-free listening interface.
6. Provide an AI companion with contextual understanding of the current book.
7. Maintain reading and listening progress across sessions.
8. Allow users to personalize narration and companion experiences.

## 4.1 Non-Goals (Initial MVP)

The initial version will NOT focus on:

- Becoming a full-fledged e-book reader.
- Building a social network for readers.
- Publishing or selling books.
- Creating a public audiobook marketplace.
- Supporting every document format.
- Training proprietary large language or speech models.
- Building native Android and iOS applications.
- Providing unlimited AI narration without considering API costs.

These may be considered in future versions.

---

# 5. Platform Structure

Reamora will consist of two distinct environments.

## 5.1 Public Website

Accessible without authentication.

- Landing Page
- About Reamora
- Features
- How It Works
- Login
- Sign Up

## 5.2 Authenticated Application

Accessible after successful authentication.

- Home
- Explore
- My Library
- Explore Narrators
- Book Player
- Story Companion
- Settings
- User Profile

---

# 6. Functional Requirements

## 6.1 Landing Page

**Purpose:** Introduce Reamora and encourage visitors to create an account.

### Required Elements

- Reamora branding and logo.
- Navigation bar.
- Hero section.
- Main tagline: "Listen to more. Remember more."
- Product introduction.
- Primary CTA: Get Started.
- Secondary CTA: Explore Features.
- Product demonstration or preview.
- Features overview.
- How It Works section.
- Story Companion introduction.
- Narration experience showcase.
- Footer with relevant links.

### Expected Behaviour

- Get Started redirects to registration.
- Login redirects to authentication.
- Navigation links scroll to or open relevant sections.
- Landing page must be responsive.

## 6.2 Authentication

### Sign Up

- Name.
- Email address.
- Password.
- Confirm password if required.
- Terms and privacy acknowledgement.

### Login

- Email and password.
- Google authentication (if implemented).
- Forgot password.
- Account creation link.

### Requirements

- Secure password handling.
- Input validation.
- Authentication session management.
- Protected application routes.
- Logout functionality.

## 6.3 Onboarding

**Purpose:** Introduce users to the platform and configure initial preferences.

### Requirements

- Welcome screen.
- Brief introduction to Reamora.
- Preferred narrator voice.
- Default narration speed.
- Preferred companion personality.
- Companion voice selection.
- Option to skip personalization.

Users should be able to modify these preferences later through Settings.

## 6.4 Home Dashboard

**Purpose:** Provide users with an overview of their listening activity.

### Required Elements

- Reamora branding.
- Welcome message.
- Continue Listening section.
- Recently Uploaded Books.
- Recently Opened Books.
- Upload New Book CTA.
- Quick access to My Library.
- Listening statistics (optional).

### Behaviour

- Continue Listening opens the last active book.
- Recently uploaded books display book covers and metadata.
- Upload CTA opens the book upload interface.
- Empty states guide new users towards uploading their first book.

## 6.5 Explore

**Purpose:** Help users discover available content and platform capabilities.

### Initial Requirements

- Explore page.
- Featured books from the user's library.
- Recently added books.
- Categories or genres (where metadata is available).
- Search functionality.
- Quick access to uploaded books.

**Scope Note:** A public book marketplace is not part of the initial MVP.

## 6.6 My Library

**Purpose:** Provide a centralized location for all uploaded books.

### Required Elements

- Book cover.
- Book title.
- Author (when available).
- Upload date.
- Listening progress.
- Recently opened books.
- Search and filtering.
- Sorting options.

### Supported Actions

- Open book.
- Continue listening.
- View book details.
- Delete uploaded book.
- Upload another book.

### Requirements

- Each user must have a private library.
- Books must remain associated with their respective user accounts.
- Progress should persist across sessions.
- Uploading the same book multiple times should be handled appropriately.

## 6.7 Book Upload

**Purpose:** Allow users to upload digital books.

### Initial Supported Format

- PDF.

### Upload Requirements

- Drag-and-drop upload.
- Browse files option.
- File validation.
- File size validation.
- Upload progress indicator.
- Processing status.
- Error handling.

### Processing Pipeline

1. User uploads a PDF.
2. System validates the document.
3. PDF text is extracted.
4. Document structure is identified.
5. Chapters and sections are identified where possible.
6. Extracted text is prepared for narration.
7. Book metadata and cover are generated or extracted.
8. Book becomes available in the user's library.

### Processing States

- Uploading.
- Processing.
- Extracting text.
- Preparing narration.
- Completed.
- Failed.

### Important Considerations

- Scanned PDFs may require OCR.
- Complex layouts and multi-column documents may require special processing.
- Original text should be preserved.
- Users should be informed when a document cannot be processed correctly.

## 6.8 Book Player

**Priority: Critical**

The Book Player is the most important screen in Reamora.

It must deliver an immersive listening experience rather than resemble a conventional music player.

### Design Direction

The player should resemble an elegantly typeset physical book page.

The central reading area should visually feel like an open book or a carefully designed literary page.

### Layout

**A. Left Sidebar**

- Reamora logo.
- Back to Library.
- Book information.
- Chapter navigation.
- Table of contents.

**B. Central Book Area**

- Book cover or chapter information where appropriate.
- Chapter title.
- Original extracted book text.
- Page-like layout.
- Page number.
- Current narration sentence highlighting.
- Previous and next page navigation.

**C. Audio Player**

- Play/Pause.
- Previous page.
- Next page.
- Progress bar.
- Current playback time.
- Total duration.
- Narration speed control.
- Volume control.
- Narrator selection.
- Companion access button.

### Functional Requirements

1. Audio must play and pause reliably.
2. Narration must synchronize with displayed text.
3. Current narration position should be visually highlighted.
4. Users must be able to navigate between pages.
5. Users must be able to change narration speed.
6. Playback should continue across page transitions.
7. Listening progress must be saved.
8. Users should be able to resume from their last position.
9. Audio generation should support appropriate chunking for long documents.
10. Playback errors should be handled gracefully.

### Narration Synchronization

The system should maintain a relationship between generated audio segments and their corresponding text segments.

This allows the player to highlight the sentence currently being narrated.

### Page Design Principles

- Warm ivory or paper-inspired background.
- Elegant serif typography.
- Generous margins.
- Readable line spacing.
- Minimal visual distractions.
- Subtle sentence highlighting.
- Smooth transitions.
- Responsive layout.

The displayed text should preserve the original book's wording. Reformatting must not silently rewrite or summarize the content.

## 6.9 Story Companion

**Priority: High**

The Story Companion is Reamora's conversational AI experience.

It allows users to discuss the book they are listening to without leaving the application.

### Required Elements

- Companion name.
- Companion avatar or visual identity.
- Companion personality.
- Chat interface.
- Message history.
- Text input.
- Send button.
- Voice response playback.
- Suggested questions.

### Companion Capabilities

- Explain unfamiliar words.
- Explain characters and relationships.
- Clarify confusing events.
- Discuss plot developments.
- Explain themes and symbolism.
- Answer questions about the current chapter.
- Discuss previously encountered events.
- Provide contextual explanations.

### Personality Modes

**1. Silent**

Minimal interaction. Responds only when asked.

**2. Balanced**

Friendly, conversational and informative.

**3. Talkative**

More expressive and discussion-oriented.

### Spoiler Protection

Spoiler safety is a core requirement.

The companion should understand the user's current position in the book and avoid revealing information from later sections unless explicitly permitted.

The system should use the user's current chapter or reading position as a contextual boundary.

Users may explicitly request spoilers.

### Voice Responses

- Generate spoken responses.
- Play and pause companion audio.
- Allow users to replay responses.
- Use a separate companion voice from the narrator.

### Important Design Principle

The Story Companion must not interrupt narration automatically.

It should be accessible when the user wants to interact.

## 6.10 Explore Narrators

**Purpose:** Allow users to discover and select available narration voices.

### Required Elements

- Available narrator voices.
- Voice name.
- Voice description.
- Language/accent information where available.
- Gender presentation where available.
- Audio preview.
- Selection option.

### Requirements

- Voice previews should be available before selection.
- Selected narrator should persist.
- Narrator selection should not automatically change the companion voice.

## 6.11 Settings

**Purpose:** Allow users to customize their listening experience.

### Categories

**Narration Settings**

- Default narrator voice.
- Default narration speed.
- Narration volume.

**Companion Settings**

- Companion name (if customization is supported).
- Companion personality.
- Companion voice.
- Companion volume.
- Spoiler preference.

**Account Settings**

- Name.
- Email.
- Password management.
- Logout.
- Account deletion.

**Application Settings**

- Theme preferences.
- Accessibility preferences.
- Notification preferences (if applicable).

---

# 7. Core User Journeys

## Journey 1: New User

1. User visits Reamora landing page.
2. User selects Get Started.
3. User creates an account.
4. User completes onboarding or skips it.
5. User arrives at Home.
6. User uploads their first PDF.
7. System processes the document.
8. User opens the book player.
9. User begins listening.

## Journey 2: Returning User

1. User logs in.
2. User arrives at Home.
3. User selects Continue Listening.
4. System restores the previous listening position.
5. User resumes narration.

## Journey 3: Story Companion

1. User opens a book.
2. User starts narration.
3. User pauses playback.
4. User opens Story Companion.
5. User asks a question about the current story.
6. Companion generates a contextual answer.
7. User listens to the voice response.
8. User returns to narration.

## Journey 4: Personalization

1. User opens Settings.
2. User selects a narrator.
3. User adjusts narration speed.
4. User selects a companion personality.
5. User selects a companion voice.
6. Preferences are saved.
7. Future sessions use the selected preferences.

---

# 8. Design Requirements

## 8.1 Overall Design Philosophy

Reamora should feel:

- Minimalist.
- Literary.
- Premium.
- Calm.
- Immersive.
- Modern.

Avoid cartoonish interfaces, excessive gradients, unnecessary cards and overly playful visual elements.

## 8.2 Visual Direction

The design should combine modern editorial design with minimalist brutalist influences.

### Suggested Colour Direction

| Purpose | Colour |
|---|---|
| Primary background | Warm Ivory |
| Secondary background | Soft Lavender |
| Primary text | Deep Charcoal |
| Secondary text | Muted Grey |
| Accent | Deep Purple |
| Book page | Warm Paper |
| Borders | Soft Neutral Grey |

Exact colour values will be finalized in UI_UX_GUIDELINES.md.

### Typography

- Serif typography for book content.
- Modern sans-serif typography for application navigation and controls.
- Strong typographic hierarchy.
- Comfortable reading sizes.

### Layout Principles

- Symmetrical layouts where appropriate.
- Consistent spacing.
- Minimal navigation.
- Clear visual hierarchy.
- Responsive components.
- Consistent interaction patterns.

## 8.3 Navigation

The authenticated application should use a persistent navigation system.

Suggested navigation:

- Home
- Explore
- My Library
- Explore Narrators
- Settings

The Book Player should have a dedicated immersive layout with reduced navigation distractions.

---

# 9. Technical and Integration Requirements

Detailed implementation decisions will be documented separately in TECH_STACK.md and ARCHITECTURE.md.

The product will require the following technical capabilities:

| Component | Requirement |
|---|---|
| Frontend | Responsive web application |
| Authentication | Secure user authentication |
| Database | Persistent user and book data |
| File Storage | Private PDF storage |
| PDF Processing | Text extraction and document parsing |
| OCR | Support for scanned documents where feasible |
| AI Narration | Text-to-speech integration |
| AI Companion | Context-aware language model |
| Speech Recognition | Optional voice-input integration |
| Audio Player | Custom playback and synchronization |
| Progress Tracking | Persistent playback position |

### AI Integration Considerations

Potential services include:

- Sarvam AI Bulbul for narration.
- Sarvam AI Saaras for speech recognition.
- An LLM provider for Story Companion responses.

These are candidates, not finalized dependencies.

The architecture should avoid unnecessary vendor lock-in.

---

# 10. Non-Functional Requirements

## 10.1 Performance

- Application navigation should feel responsive.
- Audio playback should begin as quickly as practical.
- Narration should support chunk-based generation.
- Long documents must not block the entire application.
- Background processing should be supported.

## 10.2 Security

- Secure authentication.
- Private user book storage.
- Authorization checks on book access.
- Secure API communication.
- Input validation.
- Protection against unauthorized file access.
- Safe handling of uploaded documents.

## 10.3 Reliability

- Playback should recover from temporary failures.
- Listening progress should be saved reliably.
- Upload failures should provide useful feedback.
- Processing failures should not corrupt existing books.

## 10.4 Scalability

The architecture should support:

- Multiple concurrent users.
- Large PDF documents.
- Multiple narration requests.
- Background processing jobs.
- Increasing audio storage requirements.

## 10.5 Accessibility

- Keyboard-accessible controls.
- Clear focus states.
- Sufficient text contrast.
- Screen-reader-friendly controls.
- Adjustable narration speed.
- Readable typography.

---

# 11. Privacy and Content Considerations

Users will upload personal documents and books.

Therefore:

- Uploaded files must remain private by default.
- Users must be able to delete their books.
- Stored files should be deleted according to the account deletion policy.
- Third-party AI processing should be disclosed.
- User documents should not be used for model training without appropriate authorization.
- Copyright and user-upload rights must be considered.
- The application should not present copyrighted books as publicly downloadable content.

---

# 12. MVP Scope and Prioritization

The initial release should focus on delivering a complete listening experience rather than implementing every possible feature.

## Phase 1: Foundation

- Project setup.
- Landing page.
- Authentication.
- User profile.
- Database setup.
- Application navigation.

## Phase 2: Book Management

- PDF upload.
- File validation.
- PDF text extraction.
- Book metadata.
- Book cover handling.
- My Library.
- Home dashboard.

## Phase 3: Narration Experience

- Text-to-speech integration.
- Audio generation.
- Custom Book Player.
- Page navigation.
- Audio controls.
- Playback speed.
- Text synchronization.
- Listening progress persistence.

## Phase 4: Story Companion

- Companion interface.
- Context-aware question answering.
- Personality modes.
- Spoiler protection.
- Voice responses.

## Phase 5: Personalization and Polish

- Narrator selection.
- Companion voice selection.
- Settings.
- Error states.
- Responsive design.
- Performance improvements.
- Testing and deployment.

---

# 13. Success Metrics

The success of Reamora should be evaluated using measurable product metrics.

| Metric | Purpose |
|---|---|
| User registrations | Measure acquisition |
| Successful PDF uploads | Measure activation |
| First playback completion | Measure onboarding success |
| Average listening duration | Measure engagement |
| Returning listeners | Measure retention |
| Companion interactions | Measure AI engagement |
| Narration failure rate | Measure reliability |
| Upload processing success | Measure document pipeline quality |

Initial numeric targets will be defined after establishing baseline usage.

---

# 14. Future Scope

Features that may be considered after the MVP:

- EPUB and DOCX support.
- Advanced OCR.
- Book summaries.
- AI-generated chapter summaries.
- Book notes and bookmarks.
- Listening history and statistics.
- Multiple languages.
- Multiple companion personalities.
- Voice-based conversations.
- AI-generated discussion questions.
- Personalized recommendations.
- Mobile applications.
- Offline audio playback.
- Shared book discussions.

These features are not mandatory for the first release.

---

# 15. Risks and Challenges

| Risk | Mitigation |
|---|---|
| Poor PDF extraction | Validate extraction and handle complex documents |
| Robotic narration | Evaluate voices and offer voice selection |
| High AI costs | Chunk processing, caching and usage limits |
| Audio latency | Generate audio progressively |
| Incorrect text synchronization | Maintain text-to-audio segment mapping |
| Companion hallucinations | Ground responses in extracted book content |
| Spoilers | Enforce current-position context boundaries |
| Large file uploads | File limits and background processing |
| Copyright concerns | Private uploads and clear user responsibilities |

---

# 16. Product Acceptance Criteria

The initial MVP can be considered functionally complete when:

1. A user can create an account and log in.
2. A user can upload a supported PDF.
3. The system can extract readable text.
4. The uploaded book appears in My Library.
5. The user can open the Book Player.
6. The user can listen to AI-generated narration.
7. The player can synchronize narration with displayed text.
8. The user can navigate between pages.
9. The user can adjust playback speed.
10. Listening progress persists across sessions.
11. The user can interact with the Story Companion.
12. The companion can answer questions grounded in the current book.
13. Spoiler protection works within its defined limitations.
14. The user can configure narrator and companion preferences.
15. Core application functionality works on desktop and mobile browsers.

---

# 17. Final Product Definition

Reamora is an AI-powered book listening platform that transforms personal digital books into immersive audio experiences.

Through natural AI narration, an elegant book-inspired player and a contextual Story Companion, Reamora allows users to listen to, follow and engage with their books in a more personal way.

**Reamora — Listen to more. Remember more.**

---

**End of PRD.md**

**Next Documentation:** FEATURES.md