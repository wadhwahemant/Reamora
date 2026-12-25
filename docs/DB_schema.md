# Reamora — Database Schema

## 1. Overview

Reamora uses PostgreSQL as its primary relational database, hosted on Supabase.

Prisma is used as the ORM and migration management tool. The pgvector extension provides vector storage and similarity search for the AI Story Companion.

The database stores:

- User accounts and preferences.
- Uploaded books and metadata.
- Chapters, pages and extracted text.
- Narration and audio segments.
- Listening progress.
- Story Companion conversations.
- Book-content embeddings.
- Translation records.
- Narrator configurations.
- Background processing jobs.

### Database technology

| Technology | Purpose |
|---|---|
| PostgreSQL | Primary database |
| Supabase | Managed database hosting |
| Prisma | ORM and migrations |
| pgvector | Vector storage and similarity search |
| Supabase Auth | Authentication |

---

## 2. Database Design Principles

1. **Relational structure:** Use normalised relational tables for application data.
2. **Original content preservation:** Store extracted book text without silently modifying its wording.
3. **Page-level mapping:** Every extracted text segment should retain its original page reference where available.
4. **Audio-text association:** Every narration segment must map to its corresponding text segment.
5. **Persistent progress:** Store listening position independently for each user and book.
6. **Spoiler-aware retrieval:** Store chapter and page metadata with every searchable content chunk.
7. **Private ownership:** Books, audio and conversations must be associated with their owners.
8. **Scalable media storage:** Store PDFs and audio in private Supabase Storage (`reamora-storage`), not as database binary objects.
9. **Extensible AI integration:** Keep provider and model metadata for generated content.
10. **Efficient retrieval:** Index frequently queried relationships and use vector indexes for semantic search.

---

## 3. Entity Relationship Overview

```mermaid
erDiagram
    USERS ||--o{ BOOKS : owns
    USERS ||--|| USER_PREFERENCES : has
    USERS ||--o{ READING_PROGRESS : tracks
    USERS ||--o{ CONVERSATIONS : starts

    BOOKS ||--o{ CHAPTERS : contains
    BOOKS ||--o{ PAGES : contains
    BOOKS ||--o{ PROCESSING_JOBS : processes

    CHAPTERS ||--o{ TEXT_SEGMENTS : contains
    PAGES ||--o{ TEXT_SEGMENTS : contains

    TEXT_SEGMENTS ||--o{ AUDIO_SEGMENTS : narrated
    TEXT_SEGMENTS ||--o{ BOOK_EMBEDDINGS : indexed

    BOOKS ||--o{ READING_PROGRESS : tracks
    CHAPTERS ||--o{ READING_PROGRESS : references

    CONVERSATIONS ||--o{ MESSAGES : contains
    BOOKS ||--o{ CONVERSATIONS : contextualises

    USERS ||--o{ USER_NARRATORS : selects
    NARRATORS ||--o{ USER_NARRATORS : selected_by

    TEXT_SEGMENTS ||--o{ TRANSLATIONS : translated
```

---

# 4. Core Tables

## 4.1 users

Stores the application-level user record.

Authentication is managed through Supabase Auth. The user ID should correspond to the Supabase Auth user UUID.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key; references Supabase Auth user |
| email | VARCHAR | User email |
| display_name | VARCHAR | User's display name |
| avatar_url | TEXT | Profile image |
| created_at | TIMESTAMPTZ | Account creation |
| updated_at | TIMESTAMPTZ | Last update |

**Relationships:**
- One user has one preferences record.
- One user owns multiple books.
- One user has multiple reading progress records.
- One user can create multiple conversations.

The application must not duplicate passwords or authentication credentials.

## 4.2 user_preferences

Stores user-specific application preferences.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| user_id | UUID | Foreign key to users |
| narration_speed | DECIMAL | Default narration speed |
| narrator_id | UUID | Selected narrator |
| companion_personality | VARCHAR | Companion personality |
| companion_mode | VARCHAR | SILENT, BALANCED or TALKATIVE |
| companion_voice_enabled | BOOLEAN | Enable spoken responses |
| spoiler_mode | VARCHAR | Spoiler preference |
| language | VARCHAR | Preferred language |
| theme | VARCHAR | Appearance preference |
| created_at | TIMESTAMPTZ | Creation timestamp |
| updated_at | TIMESTAMPTZ | Update timestamp |

**Constraints:**
- One preferences record per user.
- narration_speed must be within supported application limits.
- companion_mode must use an allowed value.
- spoiler_mode must use an allowed value.

## 4.3 books

Stores uploaded book information.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| user_id | UUID | Owner |
| title | VARCHAR | Book title |
| author | VARCHAR | Author |
| description | TEXT | Book description |
| isbn | VARCHAR | ISBN, if available |
| publisher | VARCHAR | Publisher |
| language | VARCHAR | Book language |
| cover_url | TEXT | Cover storage URL or key |
| original_file_key | TEXT | Private Supabase Storage object key |
| file_name | VARCHAR | Original filename |
| file_size | BIGINT | File size in bytes |
| total_pages | INTEGER | Number of pages |
| processing_status | VARCHAR | Processing state |
| processing_error | TEXT | Error information |
| is_deleted | BOOLEAN | Soft deletion flag |
| created_at | TIMESTAMPTZ | Upload timestamp |
| updated_at | TIMESTAMPTZ | Last update |

**Processing statuses:**

- UPLOADED
- VALIDATING
- PROCESSING
- EXTRACTING
- ORGANISING
- GENERATING_EMBEDDINGS
- READY
- FAILED

**Relationships:**
- Belongs to one user.
- Contains multiple chapters.
- Contains multiple pages.
- Has multiple processing jobs.
- Has multiple reading progress records.

**Indexes:**
- user_id
- processing_status
- created_at

A user must only be able to access their own books.

## 4.4 chapters

Stores the logical chapter structure extracted from a book.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| book_id | UUID | Parent book |
| title | VARCHAR | Chapter title |
| chapter_number | INTEGER | Chapter order |
| start_page | INTEGER | Starting page |
| end_page | INTEGER | Ending page |
| start_segment_id | UUID | First text segment, nullable |
| end_segment_id | UUID | Last text segment, nullable |
| created_at | TIMESTAMPTZ | Creation timestamp |

**Constraints:**
- chapter_number should be unique within a book.
- start_page must not exceed end_page.
- Chapters must retain their original ordering.

Some books may not contain explicit chapter divisions. The system should support unstructured or chapterless documents.

## 4.5 pages

Stores page-level document information.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| book_id | UUID | Parent book |
| page_number | INTEGER | Original PDF page number |
| extracted_text | TEXT | Original extracted page text |
| extraction_status | VARCHAR | Extraction state |
| extraction_metadata | JSONB | Optional layout and OCR metadata |
| created_at | TIMESTAMPTZ | Creation timestamp |

**Constraints:**
- page_number must be unique within a book.
- Page ordering must remain consistent with the source PDF.

The original PDF remains in Supabase Storage (`reamora-storage`). The database stores extracted content and its references.

## 4.6 text_segments

Stores smaller, ordered portions of extracted book content.

These segments are used for narration, highlighting and AI retrieval.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| book_id | UUID | Parent book |
| chapter_id | UUID | Parent chapter, nullable |
| page_id | UUID | Source page, nullable |
| segment_index | INTEGER | Order within book |
| text | TEXT | Original extracted text |
| word_count | INTEGER | Number of words |
| character_count | INTEGER | Character count |
| start_offset | INTEGER | Optional source offset |
| end_offset | INTEGER | Optional source offset |
| created_at | TIMESTAMPTZ | Creation timestamp |

**Important:**
- Preserve the original wording.
- Maintain stable segment ordering.
- Associate segments with their original pages wherever possible.
- Do not combine text from unrelated pages without retaining page boundaries.
- Avoid arbitrary chunk boundaries that split sentences unnecessarily.

This table is central to the Book Player and Story Companion.

**Indexes:**
- book_id
- chapter_id
- page_id
- book_id + segment_index

---

# 5. Audio and Narration Tables

## 5.1 narrators

Stores available narration configurations.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| name | VARCHAR | Display name |
| description | TEXT | Voice description |
| provider | VARCHAR | AI provider |
| provider_voice_id | VARCHAR | Provider-specific voice ID |
| language | VARCHAR | Voice language |
| gender_label | VARCHAR | Optional descriptive label |
| preview_audio_key | TEXT | Preview audio storage key |
| is_active | BOOLEAN | Availability |
| created_at | TIMESTAMPTZ | Creation timestamp |

Provider voice IDs must be stored separately from internal narrator IDs.

## 5.2 user_narrators

Stores narrator selections and user-specific narrator preferences.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| user_id | UUID | User |
| narrator_id | UUID | Selected narrator |
| is_favourite | BOOLEAN | Favourite status |
| created_at | TIMESTAMPTZ | Selection timestamp |

**Constraint:** user_id + narrator_id must be unique.

## 5.3 audio_segments

Stores metadata for generated narration audio.

Actual audio files are stored in Supabase Storage (`reamora-storage`).

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| book_id | UUID | Parent book |
| chapter_id | UUID | Parent chapter |
| text_segment_id | UUID | Associated text segment |
| narrator_id | UUID | Selected narrator |
| provider | VARCHAR | TTS provider |
| model | VARCHAR | TTS model |
| audio_storage_key | TEXT | Private storage object key |
| duration_seconds | DECIMAL | Audio duration |
| character_count | INTEGER | Input character count |
| generation_status | VARCHAR | Generation status |
| error_message | TEXT | Failure details |
| created_at | TIMESTAMPTZ | Generation timestamp |

**Generation statuses:**
- PENDING
- GENERATING
- COMPLETED
- FAILED

**Important:**
- One text segment can have multiple audio versions for different narrators.
- Generated audio should be reusable.
- Regeneration should not overwrite a valid existing audio version unexpectedly.
- Associate each audio file with the exact text and voice configuration used to generate it.

**Indexes:**
- book_id
- text_segment_id
- narrator_id
- generation_status

---

# 6. Listening Progress

## 6.1 reading_progress

Stores the user's listening position for each book.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| user_id | UUID | User |
| book_id | UUID | Book |
| chapter_id | UUID | Current chapter |
| text_segment_id | UUID | Current segment |
| page_number | INTEGER | Current page |
| audio_offset_seconds | DECIMAL | Offset within current audio |
| progress_percentage | DECIMAL | Overall completion |
| last_listened_at | TIMESTAMPTZ | Last listening time |
| completed_at | TIMESTAMPTZ | Completion timestamp |
| updated_at | TIMESTAMPTZ | Last update |

**Constraints:**
- One active progress record per user and book.
- progress_percentage must be between 0 and 100.
- audio_offset_seconds must not be negative.

**Unique constraint:**
- user_id + book_id

### Progress behaviour

The frontend should periodically save playback progress.

The system should preserve:
- Current book.
- Current chapter.
- Current page.
- Current text segment.
- Audio offset.
- Overall progress.

When the user returns, playback should resume from the saved position.

Progress must be associated with the user's listening session, not globally shared across users.

---

# 7. Story Companion Tables

## 7.1 conversations

Stores Story Companion conversation sessions.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| user_id | UUID | Conversation owner |
| book_id | UUID | Associated book |
| title | VARCHAR | Conversation title |
| companion_mode | VARCHAR | Conversation mode |
| spoiler_permission | BOOLEAN | Explicit spoiler permission |
| created_at | TIMESTAMPTZ | Creation timestamp |
| updated_at | TIMESTAMPTZ | Last message timestamp |

A conversation can be associated with a particular book.

## 7.2 messages

Stores individual conversation messages.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| conversation_id | UUID | Parent conversation |
| role | VARCHAR | USER or ASSISTANT |
| content | TEXT | Message content |
| input_type | VARCHAR | TEXT or VOICE |
| audio_storage_key | TEXT | Optional generated audio |
| model_provider | VARCHAR | AI provider |
| model_name | VARCHAR | Model identifier |
| token_usage | INTEGER | Usage where available |
| created_at | TIMESTAMPTZ | Message timestamp |

**Constraints:**
- Messages must belong to an existing conversation.
- Conversations must belong to the authenticated user.
- Message ordering must be chronological.

## 7.3 companion_context

Optional table for tracking the context used to generate a response.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| message_id | UUID | Assistant message |
| text_segment_id | UUID | Retrieved book passage |
| relevance_score | DECIMAL | Retrieval score |
| created_at | TIMESTAMPTZ | Timestamp |

This table provides traceability for retrieved passages and helps debug incorrect or spoiler-related answers.

It should not store unnecessary copies of entire book passages.

---

# 8. Embeddings and Semantic Search

## 8.1 book_embeddings

Stores vector representations of book content.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| book_id | UUID | Parent book |
| chapter_id | UUID | Parent chapter, nullable |
| text_segment_id | UUID | Associated segment |
| embedding | VECTOR(768) | Embedding vector |
| embedding_model | VARCHAR | Embedding model identifier |
| created_at | TIMESTAMPTZ | Creation timestamp |

**Important:** The initial proposed vector size is 768 for EmbeddingGemma 2. Confirm the actual output dimension of the selected Sarvam embedding endpoint before creating the production column. If the selected model differs, update the schema accordingly.

### Vector search

The Story Companion uses embeddings to retrieve relevant book passages.

Retrieval should consider:
- Book ID.
- Chapter ID.
- Page number.
- Text segment order.
- Current reading position.

### Spoiler-aware retrieval

Every retrieval query must enforce the user's current reading boundary.

The system should not retrieve future content unless the user has explicitly enabled spoilers.

Vector similarity alone must never override reading-position restrictions.

### Indexing

Use an appropriate pgvector index, such as HNSW, after evaluating dataset size and query performance.

Apply metadata filters alongside vector similarity searches.

---

# 9. Translation Tables

## 9.1 translations

Stores translated text separately from the original content.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| text_segment_id | UUID | Original text segment |
| source_language | VARCHAR | Original language |
| target_language | VARCHAR | Translated language |
| translated_text | TEXT | Translated content |
| provider | VARCHAR | Translation provider |
| model | VARCHAR | Model identifier |
| created_at | TIMESTAMPTZ | Creation timestamp |

**Constraints:**
- Keep original text unchanged.
- Avoid duplicate translations for the same segment, language and provider/model configuration where reuse is intended.
- Store language identifiers consistently.

---

# 10. Background Processing Tables

## 10.1 processing_jobs

Tracks document and AI processing operations.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| book_id | UUID | Associated book |
| user_id | UUID | Requesting user |
| job_type | VARCHAR | Processing operation |
| status | VARCHAR | Job status |
| progress_percentage | INTEGER | Completion percentage |
| attempts | INTEGER | Retry count |
| error_message | TEXT | Failure details |
| external_job_id | VARCHAR | External orchestrator ID |
| started_at | TIMESTAMPTZ | Start timestamp |
| completed_at | TIMESTAMPTZ | Completion timestamp |
| created_at | TIMESTAMPTZ | Creation timestamp |
| updated_at | TIMESTAMPTZ | Last update |

### Job types

- PDF_VALIDATION
- DOCUMENT_PARSING
- OCR_PROCESSING
- CONTENT_ORGANISATION
- EMBEDDING_GENERATION
- NARRATION_GENERATION
- TRANSLATION

### Job statuses

- PENDING
- QUEUED
- RUNNING
- COMPLETED
- FAILED
- CANCELLED

The orchestrator remains responsible for execution and retries. PostgreSQL stores application-visible job state and references.

## 10.2 document_batches

Tracks individual PDF batches sent for parsing.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| processing_job_id | UUID | Parent job |
| batch_number | INTEGER | Batch order |
| start_page | INTEGER | First source page |
| end_page | INTEGER | Last source page |
| provider_job_id | VARCHAR | Document AI job identifier |
| status | VARCHAR | Batch status |
| error_message | TEXT | Error information |
| created_at | TIMESTAMPTZ | Creation timestamp |
| updated_at | TIMESTAMPTZ | Last update |

This supports:
- Large document processing.
- Partial retries.
- Batch-level status tracking.
- Page-order reconstruction.

---

# 11. Sarvam Integration Metadata

## 11.1 ai_generation_logs

Tracks AI generation operations for usage monitoring and debugging.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| user_id | UUID | Requesting user |
| book_id | UUID | Associated book, nullable |
| operation | VARCHAR | AI operation |
| provider | VARCHAR | Provider name |
| model | VARCHAR | Model identifier |
| status | VARCHAR | Request status |
| input_units | INTEGER | Characters, tokens or pages as applicable |
| output_units | INTEGER | Generated units where available |
| latency_ms | INTEGER | Request latency |
| estimated_cost | DECIMAL | Estimated cost |
| error_code | VARCHAR | Provider error code |
| created_at | TIMESTAMPTZ | Request timestamp |

This table supports:
- API usage tracking.
- Cost monitoring.
- Failure analysis.
- Provider performance comparisons.
- Per-user usage limits.

Avoid logging API secrets, complete uploaded documents or unnecessary conversation content.

---

# 12. Database Relationships

| Parent | Child | Relationship |
|---|---|---|
| users | user_preferences | One-to-one |
| users | books | One-to-many |
| users | reading_progress | One-to-many |
| users | conversations | One-to-many |
| books | chapters | One-to-many |
| books | pages | One-to-many |
| books | processing_jobs | One-to-many |
| chapters | text_segments | One-to-many |
| pages | text_segments | One-to-many |
| text_segments | audio_segments | One-to-many |
| text_segments | book_embeddings | One-to-many |
| text_segments | translations | One-to-many |
| conversations | messages | One-to-many |
| messages | companion_context | One-to-many |
| users | user_narrators | One-to-many |
| narrators | user_narrators | One-to-many |

---

# 13. Important Indexes and Constraints

Recommended indexes:

| Table | Index |
|---|---|
| books | user_id |
| books | processing_status |
| chapters | book_id + chapter_number |
| pages | book_id + page_number |
| text_segments | book_id + segment_index |
| text_segments | chapter_id |
| audio_segments | text_segment_id + narrator_id |
| reading_progress | user_id + book_id (unique) |
| conversations | user_id + book_id |
| messages | conversation_id + created_at |
| book_embeddings | book_id + text_segment_id |
| processing_jobs | status + created_at |
| document_batches | processing_job_id + batch_number |

Use foreign keys to enforce referential integrity.

Use cascading deletes only where the lifecycle is clearly defined. Book deletion should account for associated audio files and storage objects rather than assuming a database cascade deletes files in R2.

---

# 14. Data Lifecycle and Deletion

### Book deletion

When a user deletes a book:

1. Mark the book as deleted.
2. Prevent new access and processing requests.
3. Cancel pending jobs where possible.
4. Delete or schedule deletion of associated audio and PDF objects.
5. Remove associated extracted text, embeddings and translations according to the retention policy.
6. Remove or anonymise related progress and conversation data as appropriate.
7. Record completion of cleanup.

Storage cleanup must be reliable even when a deletion operation partially fails.

### User deletion

When an account is deleted:
- Delete or anonymise application data according to the retention policy.
- Remove private files and generated audio.
- Revoke access to outstanding signed URLs where feasible.
- Handle associated conversations and progress records.
- Respect applicable legal and data-retention requirements.

---

# 15. Suggested Prisma and PostgreSQL Conventions

- UUID primary keys.
- `created_at` and `updated_at` timestamps.
- UTC timestamps using `TIMESTAMPTZ`.
- Snake_case database column names.
- Explicit foreign keys.
- Unique constraints for user-specific records.
- JSONB only for flexible metadata.
- Separate migrations for PostgreSQL extensions and pgvector-specific objects when necessary.

### pgvector and Prisma

Prisma will manage the relational schema.

Vector-specific functionality may require:
- PostgreSQL migrations using raw SQL.
- Prisma raw queries for similarity search.
- Explicit vector index creation.

Do not assume ordinary Prisma CRUD operations provide every pgvector feature.

---

# 16. Initial Implementation Priorities

### Phase 1 — Core application

Create:
- users
- user_preferences
- books
- chapters
- pages
- text_segments
- reading_progress

### Phase 2 — Narration

Create:
- narrators
- user_narrators
- audio_segments

### Phase 3 — Story Companion

Create:
- conversations
- messages
- book_embeddings
- companion_context

### Phase 4 — Processing and AI

Create:
- processing_jobs
- document_batches
- ai_generation_logs

### Phase 5 — Extended capabilities

Create:
- translations
- additional voice and AI metadata where needed

Build the database incrementally through Prisma migrations.

---

# 17. Final Database Direction

Reamora will use PostgreSQL as its single source of truth for structured application data.

Supabase hosts the database, authentication, and private object storage (`reamora-storage`). Prisma manages relational data, while pgvector supports semantic retrieval. Storage access sits behind a modular `StorageProvider` interface so Cloudflare R2 can be swapped in later if required.

The most important database relationships are:

1. Book → Chapters → Pages → Text Segments.
2. Text Segments → Audio Segments.
3. Text Segments → Embeddings.
4. User → Book → Reading Progress.
5. User → Conversation → Messages.

These relationships form the foundation of Reamora's listening experience and AI Story Companion.

**Schema status:** This is the proposed logical schema. Exact Prisma models, vector dimensions, database indexes and migration details must be validated during implementation against the selected Sarvam API models and actual processing behaviour.