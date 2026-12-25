# REAMORA
## FEATURES.md — Feature Specification Document

**Product:** Reamora  
**Tagline:** Listen to more. Remember more.  
**Version:** 1.0  
**Status:** Initial Feature Specification  
**Reference:** PRD.md

---

# 1. Feature Overview

Reamora is an AI-powered book listening platform.

Its features are organized into the following modules:

1. Public Website
2. Authentication
3. User Onboarding
4. Home Dashboard
5. Book Upload and Processing
6. My Library
7. Explore
8. Explore Narrators
9. Book Player
10. Story Companion
11. Settings and Personalization
12. User Profile

Each module has its own functional requirements and acceptance criteria.

## Feature Priority Levels

| Priority | Meaning |
|---|---|
| P0 | Essential for MVP |
| P1 | Important for initial release |
| P2 | Future enhancement |

---

# 2. Public Website

**Priority:** P0

## 2.1 Landing Page

### Description
The landing page introduces Reamora and communicates its core value proposition.

### Features

- Brand logo and navigation.
- Hero section.
- Main tagline.
- Product demonstration.
- Feature highlights.
- How It Works section.
- AI narration showcase.
- Story Companion showcase.
- Call-to-action buttons.
- Footer.

### Functional Behaviour

- Get Started redirects to registration.
- Login redirects to authentication.
- Navigation links lead to relevant sections.
- CTA buttons remain accessible across screen sizes.

### Acceptance Criteria

- Landing page loads without authentication.
- All navigation links work.
- CTA buttons navigate correctly.
- Layout adapts to desktop, tablet and mobile.

## 2.2 About Page

**Priority:** P1

- Explain Reamora's purpose.
- Explain its listening-first philosophy.
- Introduce AI narration and Story Companion.

## 2.3 Features Page

**Priority:** P1

Showcase:
- AI Narration.
- Immersive Book Player.
- Story Companion.
- Voice Customization.
- Personal Library.

---

# 3. Authentication

**Priority:** P0

## 3.1 Registration

### Inputs

- Full name.
- Email.
- Password.
- Password confirmation, if implemented.
- Terms acknowledgement.

### Behaviour

- Validate required fields.
- Validate email format.
- Enforce password requirements.
- Prevent duplicate account registration.
- Create the user account.
- Establish an authenticated session.
- Redirect to onboarding or Home.

## 3.2 Login

### Inputs

- Email.
- Password.

### Behaviour

- Authenticate credentials.
- Display appropriate error messages.
- Establish a secure session.
- Redirect to Home.

### Additional Features

- Forgot password.
- Password reset.
- Logout.
- Optional Google authentication.

## 3.3 Protected Routes

The following routes require authentication:

- Home.
- Explore.
- My Library.
- Book Player.
- Story Companion.
- Settings.
- Profile.

Unauthenticated users must be redirected to Login.

---

# 4. User Onboarding

**Priority:** P1

## 4.1 Welcome Experience

Introduce users to Reamora after registration.

## 4.2 Initial Preferences

Users can select:

- Preferred narrator.
- Narration speed.
- Companion personality.
- Companion voice.

## 4.3 Skip Option

Users can skip onboarding and use default preferences.

## 4.4 Persistence

Preferences must be saved to the user's account and remain editable through Settings.

---

# 5. Home Dashboard

**Priority:** P0

## 5.1 Welcome Section

Display:
- Welcome message.
- User name.
- Short contextual greeting.

## 5.2 Continue Listening

Display the most recently active book.

Information:
- Book cover.
- Title.
- Author.
- Listening progress.
- Continue Listening button.

Behaviour:
- Clicking opens the Book Player.
- Playback resumes from the saved position.

## 5.3 Recently Uploaded

Display recently uploaded books.

Information:
- Cover.
- Title.
- Upload date.
- Processing status.

## 5.4 Recently Opened

Display books recently accessed by the user.

## 5.5 Upload Book CTA

Opens the upload interface.

## 5.6 Empty State

New users should see a welcoming empty state with a clear Upload Your First Book action.

---

# 6. Book Upload and Processing

**Priority:** P0

## 6.1 Upload Interface

### Supported Format

- PDF.

### Upload Methods

- Drag and drop.
- File browser.

### Validation

Validate:
- File extension.
- MIME type.
- File size.
- File readability.
- Document integrity.

## 6.2 Upload States

The interface must support:

1. Idle.
2. Uploading.
3. Upload completed.
4. Processing.
5. Text extraction.
6. Narration preparation.
7. Completed.
8. Failed.

## 6.3 PDF Processing

The system should:

- Extract document text.
- Identify page boundaries.
- Identify chapter headings where possible.
- Extract metadata.
- Extract an embedded cover where available.
- Generate a cover placeholder if necessary.

## 6.4 OCR

Scanned PDFs should be detected.

OCR can be introduced to extract text from scanned documents.

**MVP consideration:** OCR support may initially be limited to documents that pass through a supported processing pipeline.

## 6.5 Book Metadata

Store:

- Title.
- Author.
- Cover image.
- Total pages.
- Upload date.
- Processing status.
- Extracted text reference.

## 6.6 Error Handling

Possible errors:

- Unsupported file.
- Corrupted PDF.
- Password-protected PDF.
- Empty document.
- Text extraction failure.
- File upload failure.
- Processing timeout.

Users should receive understandable error messages.

---

# 7. My Library

**Priority:** P0

## 7.1 Book Collection

Display all uploaded books belonging to the authenticated user.

## 7.2 Book Cards

Each book should display:

- Cover image.
- Title.
- Author.
- Listening progress.
- Last opened date.

## 7.3 Search

Search books by title and author.

## 7.4 Filtering

Possible filters:

- All Books.
- Recently Opened.
- Recently Uploaded.
- In Progress.
- Completed.

## 7.5 Sorting

- Recently Added.
- Recently Opened.
- Title.
- Author.

## 7.6 Book Actions

- Open.
- Continue Listening.
- View Details.
- Delete.

Deletion should require confirmation.

## 7.7 Progress Tracking

Display progress based on the user's last listened position relative to the total playable content.

---

# 8. Explore

**Priority:** P1

## Description

A discovery interface for exploring the user's available content.

### Features

- Search.
- Recently added books.
- Genre-based browsing when metadata is available.
- Featured sections.
- Quick access to the user's library.

### Scope Limitation

Explore is not a public book marketplace in the MVP.

It should not expose private uploaded books to other users.

---

# 9. Explore Narrators

**Priority:** P1

## 9.1 Narrator Collection

Display available narration voices.

## 9.2 Narrator Information

Each narrator should have:

- Name.
- Voice description.
- Language.
- Accent, if available.
- Voice characteristics.
- Preview button.

## 9.3 Audio Preview

Users can play a short sample before choosing a voice.

## 9.4 Selection

Users can select a narrator as their default voice.

The selected narrator should be used for future narration generation.

---

# 10. Book Player

**Priority:** P0 — Core Product Feature

## 10.1 Overview

The Book Player is the central experience of Reamora.

It should feel like listening to a beautifully typeset physical book rather than using a conventional music player.

The player combines:

- Original book text.
- AI-generated narration.
- Playback controls.
- Reading position.
- Contextual companion access.

## 10.2 Layout

### A. Navigation Sidebar

Contains:

- Reamora logo.
- Back to Library.
- Book title.
- Book cover thumbnail.
- Chapter list.
- Table of contents.

### B. Central Book Page

The central area resembles an actual book page.

Display:

- Chapter title.
- Original extracted text.
- Page number.
- Current narration highlight.
- Previous page.
- Next page.

### C. Audio Player

Contains:

- Play.
- Pause.
- Previous page.
- Next page.
- Progress bar.
- Current timestamp.
- Total duration.
- Playback speed.
- Volume.
- Narrator information.
- Story Companion button.

## 10.3 Text Presentation

The text should:

- Use elegant serif typography.
- Have comfortable line spacing.
- Maintain readable margins.
- Preserve original wording.
- Support long-form content.
- Display appropriate paragraph spacing.

The page should not behave like a typical PDF viewer.

It should be a carefully formatted reading surface.

## 10.4 Narration

The system generates narration from extracted book text.

Requirements:

- Natural speech.
- Appropriate chunking.
- Consistent narrator voice.
- Playback continuity.
- Error recovery.

## 10.5 Text-Audio Synchronization

The system must maintain a mapping between audio segments and corresponding text segments.

While audio is playing:

- Current sentence should be highlighted.
- Highlighting should update as narration progresses.
- Text should automatically scroll when necessary.
- Users should be able to follow the narration visually.

## 10.6 Playback Controls

### Play/Pause

Start or pause narration.

### Previous/Next Page

Navigate through book content.

### Narration Speed

Initial supported speed options:

- 0.75x
- 1x
- 1.25x
- 1.5x
- 1.75x
- 2x

### Progress Bar

Display playback progress and allow seeking where supported by the audio player.

### Volume

Control narration volume independently of companion volume.

## 10.7 Playback Persistence

Save:

- Current book.
- Current page.
- Current text position.
- Current audio position.
- Playback progress.
- Last listened timestamp.

Users should resume from the correct position after leaving and returning.

## 10.8 Page Transitions

Page changes should feel smooth and unobtrusive.

Automatic page advancement should happen when narration reaches the end of the current page.

Manual navigation must also be supported.

## 10.9 Companion Access

A dedicated button should open Story Companion without losing playback position.

The companion should receive the current book and listening context.

---

# 11. Story Companion

**Priority:** P0

## 11.1 Overview

Story Companion is an AI-powered conversational assistant that understands the book being listened to.

It should feel like discussing a book with someone who has read it alongside the user.

## 11.2 Interface

Display:

- Companion name.
- Companion avatar.
- Personality indicator.
- Chat history.
- Message input.
- Send button.
- Voice playback controls.
- Suggested questions.

## 11.3 Personality Modes

### Silent

- Responds only when asked.
- Minimal conversational style.
- No unsolicited commentary.

### Balanced

- Friendly.
- Helpful.
- Conversational.
- Moderate explanations.

### Talkative

- Expressive.
- More detailed explanations.
- More conversational responses.

## 11.4 Context Awareness

The companion receives relevant context:

- Current book title and author.
- Current section/chapter and page number (when available).
- Current and furthest listening/reading position.
- Keyword-retrieved passages from parsed book segments (with Sarvam Embeddings + `pgvector` planned for Phase 8).
- Conversation history persisted per book.

## 11.5 Supported Questions

Examples:

- Who is this character?
- What just happened?
- Why did the character make this decision?
- Explain this paragraph.
- What does this word mean?
- What is the relationship between these characters?

## 11.6 Spoiler Protection

The companion must respect the user's current progress.

Requirements:

- Identify the user's current reading boundary.
- Restrict answers to information available up to that boundary by default.
- Avoid revealing future plot developments.
- Allow explicit spoiler permission from the user.

## 11.7 Voice Responses

The companion should be able to convert responses into speech.

Requirements:

- Separate companion voice.
- Play and pause.
- Replay response.
- Independent volume setting.

## 11.8 Conversation Management

- Preserve conversation history.
- Allow starting a new conversation.
- Maintain book-specific context.
- Handle unclear or unrelated questions gracefully.

---

# 12. Settings

**Priority:** P1

## 12.1 Narration Settings

- Default narrator.
- Narration speed.
- Narration volume.

## 12.2 Companion Settings

- Companion personality.
- Companion voice.
- Companion volume.
- Companion name, if supported.
- Spoiler preferences.

## 12.3 Appearance

- Light theme.
- Dark theme.
- Reading surface preferences.

## 12.4 Account Settings

- Update name.
- Update email.
- Change password.
- Logout.
- Delete account.

All changes should persist.

---

# 13. User Profile

**Priority:** P1

Display:

- Profile name.
- Email.
- Account creation date.
- Listening statistics.
- Library information.

Allow users to edit basic profile information.

---

# 14. Audio and AI Processing Features

**Priority:** P0

## 14.1 Text-to-Speech

The system should convert extracted text into audio using an external TTS provider.

Potential integration:
- Sarvam AI Bulbul.

Requirements:

- Text chunking.
- Voice selection.
- Audio generation.
- Audio storage or caching.
- Error handling.
- Playback synchronization.

## 14.2 Speech Recognition

Potential integration:
- Sarvam AI Saaras.

This can support future voice-based companion input.

Not required for the first MVP.

## 14.3 LLM Integration

The companion should use an LLM provider for:

- Question answering.
- Contextual explanations.
- Character discussions.
- Story analysis.
- Spoiler-aware responses.

The system must ground answers in retrieved book content.

## 14.4 AI Cost Management

- Reuse previously generated narration where possible.
- Avoid unnecessary regeneration.
- Cache appropriate audio segments.
- Apply usage limits where necessary.
- Track API consumption.

---

# 15. Global Application Features

These features apply throughout the application.

## 15.1 Responsive Design

Support:

- Desktop.
- Tablet.
- Mobile.

The Book Player should adapt its layout to smaller screens without sacrificing essential playback functionality.

## 15.2 Notifications

Display appropriate feedback for:

- Upload completion.
- Processing failure.
- Settings saved.
- Account errors.
- Playback errors.

## 15.3 Loading States

Use loading indicators or skeletons for:

- Dashboard.
- Library.
- Book processing.
- Audio generation.
- Companion responses.

## 15.4 Error States

Every major feature should have:

- Loading state.
- Success state.
- Empty state.
- Error state.

## 15.5 Accessibility

- Keyboard navigation.
- Accessible controls.
- Focus indicators.
- Readable typography.
- Appropriate contrast.
- Screen-reader labels.

---

# 16. Future Features

These features are outside the initial MVP.

| Feature | Description | Priority |
|---|---|---|
| EPUB Support | Upload EPUB books | P2 |
| DOCX Support | Upload Word documents | P2 |
| Advanced OCR | Better scanned document support | P2 |
| Book Summaries | AI-generated summaries | P2 |
| Bookmarks | Save important positions | P2 |
| Notes | Personal annotations | P2 |
| Listening Statistics | Detailed listening analytics | P2 |
| Multiple Languages | Multilingual narration | P2 |
| Offline Listening | Download generated audio | P2 |
| Voice Conversation | Speak directly with companion | P2 |
| AI Recommendations | Personalized discovery | P2 |
| Mobile Applications | Native mobile apps | P2 |

---

# 17. Feature Dependencies

Some features depend on other modules.

| Feature | Dependency |
|---|---|
| Home Dashboard | Authentication, Book Management |
| My Library | Authentication, PDF Processing |
| Book Player | PDF Extraction, TTS, Audio Player |
| Text Highlighting | Text-Audio Synchronization |
| Listening Progress | Book Player, Database |
| Story Companion | LLM, Book Context Retrieval |
| Spoiler Protection | Reading Position, Context Retrieval |
| Voice Responses | TTS Integration |
| Explore Narrators | TTS Provider |
| Settings | User Preferences |

---

# 18. MVP Feature Checklist

## Foundation
- [ ] Landing Page
- [ ] Registration
- [ ] Login
- [ ] Authentication
- [ ] Onboarding
- [ ] Application Navigation

## Book Management
- [ ] PDF Upload
- [ ] File Validation
- [ ] PDF Text Extraction
- [ ] Book Metadata
- [ ] Book Cover
- [ ] My Library
- [ ] Home Dashboard

## Listening
- [ ] Book Player
- [ ] Book Page Interface
- [ ] TTS Integration
- [ ] Play/Pause
- [ ] Page Navigation
- [ ] Narration Speed
- [ ] Progress Bar
- [ ] Text Synchronization
- [ ] Progress Persistence

## AI Companion
- [ ] Companion Interface
- [ ] Text Questions
- [ ] Contextual Responses
- [ ] Personality Modes
- [ ] Spoiler Protection
- [ ] Voice Responses

## Personalization
- [ ] Narrator Selection
- [ ] Companion Voice
- [ ] Narration Settings
- [ ] Companion Settings
- [ ] Account Settings

---

# 19. Final Feature Definition

Reamora's core experience revolves around three interconnected features:

**1. AI Narration**

Transform uploaded books into natural listening experiences.

**2. Immersive Book Player**

Let users follow the original book through an elegant, synchronized page-based interface.

**3. Story Companion**

Allow users to discuss, understand and explore their books through a contextual AI companion.

Everything else exists to support these three experiences.

**Reamora — Listen to more. Remember more.**

---

**End of FEATURES.md**