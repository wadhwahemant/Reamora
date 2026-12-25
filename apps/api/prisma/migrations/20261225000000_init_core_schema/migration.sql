-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "vector";

-- CreateEnum
CREATE TYPE "CompanionMode" AS ENUM ('SILENT', 'BALANCED', 'TALKATIVE');

-- CreateEnum
CREATE TYPE "SpoilerMode" AS ENUM ('PREVENT', 'ALLOW');

-- CreateEnum
CREATE TYPE "BookProcessingStatus" AS ENUM ('UPLOADED', 'VALIDATING', 'PROCESSING', 'EXTRACTING', 'ORGANISING', 'GENERATING_EMBEDDINGS', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "AudioGenerationStatus" AS ENUM ('PENDING', 'GENERATING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "MessageRole" AS ENUM ('USER', 'ASSISTANT');

-- CreateEnum
CREATE TYPE "MessageInputType" AS ENUM ('TEXT', 'VOICE');

-- CreateEnum
CREATE TYPE "ProcessingJobType" AS ENUM ('PDF_VALIDATION', 'DOCUMENT_PARSING', 'OCR_PROCESSING', 'CONTENT_ORGANISATION', 'EMBEDDING_GENERATION', 'NARRATION_GENERATION', 'TRANSLATION');

-- CreateEnum
CREATE TYPE "ProcessingJobStatus" AS ENUM ('PENDING', 'QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "display_name" VARCHAR(255) NOT NULL,
    "avatar_url" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_preferences" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "narration_speed" DECIMAL(3,2) NOT NULL DEFAULT 1.0,
    "narrator_id" UUID,
    "companion_personality" VARCHAR(100) NOT NULL DEFAULT 'Friendly & Curious',
    "companion_mode" "CompanionMode" NOT NULL DEFAULT 'BALANCED',
    "companion_voice_enabled" BOOLEAN NOT NULL DEFAULT true,
    "spoiler_mode" "SpoilerMode" NOT NULL DEFAULT 'PREVENT',
    "language" VARCHAR(32) NOT NULL DEFAULT 'en-IN',
    "theme" VARCHAR(32) NOT NULL DEFAULT 'LIGHT',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "books" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "author" VARCHAR(255),
    "description" TEXT,
    "isbn" VARCHAR(32),
    "publisher" VARCHAR(255),
    "language" VARCHAR(32) NOT NULL DEFAULT 'en-IN',
    "cover_url" TEXT,
    "original_file_key" TEXT NOT NULL,
    "file_name" VARCHAR(500) NOT NULL,
    "file_size" BIGINT NOT NULL,
    "total_pages" INTEGER,
    "processing_status" "BookProcessingStatus" NOT NULL DEFAULT 'UPLOADED',
    "processing_error" TEXT,
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "books_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chapters" (
    "id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "chapter_number" INTEGER NOT NULL,
    "start_page" INTEGER NOT NULL,
    "end_page" INTEGER NOT NULL,
    "start_segment_id" UUID,
    "end_segment_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chapters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pages" (
    "id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "page_number" INTEGER NOT NULL,
    "extracted_text" TEXT NOT NULL,
    "extraction_status" VARCHAR(64) NOT NULL DEFAULT 'COMPLETED',
    "extraction_metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "text_segments" (
    "id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "chapter_id" UUID,
    "page_id" UUID,
    "segment_index" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "word_count" INTEGER NOT NULL,
    "character_count" INTEGER NOT NULL,
    "start_offset" INTEGER,
    "end_offset" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "text_segments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "narrators" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "provider" VARCHAR(64) NOT NULL,
    "provider_voice_id" VARCHAR(255) NOT NULL,
    "language" VARCHAR(32) NOT NULL,
    "gender_label" VARCHAR(64),
    "preview_audio_key" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "narrators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_narrators" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "narrator_id" UUID NOT NULL,
    "is_favourite" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_narrators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audio_segments" (
    "id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "chapter_id" UUID,
    "text_segment_id" UUID NOT NULL,
    "narrator_id" UUID NOT NULL,
    "provider" VARCHAR(64) NOT NULL,
    "model" VARCHAR(128) NOT NULL,
    "audio_storage_key" TEXT,
    "duration_seconds" DECIMAL(10,3),
    "character_count" INTEGER NOT NULL,
    "generation_status" "AudioGenerationStatus" NOT NULL DEFAULT 'PENDING',
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audio_segments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reading_progress" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "chapter_id" UUID,
    "text_segment_id" UUID,
    "page_number" INTEGER NOT NULL DEFAULT 1,
    "audio_offset_seconds" DECIMAL(10,3) NOT NULL DEFAULT 0,
    "progress_percentage" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "last_listened_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "reading_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "companion_mode" "CompanionMode" NOT NULL DEFAULT 'BALANCED',
    "spoiler_permission" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "role" "MessageRole" NOT NULL,
    "content" TEXT NOT NULL,
    "input_type" "MessageInputType" NOT NULL DEFAULT 'TEXT',
    "audio_storage_key" TEXT,
    "model_provider" VARCHAR(64),
    "model_name" VARCHAR(128),
    "token_usage" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "companion_context" (
    "id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "text_segment_id" UUID NOT NULL,
    "relevance_score" DECIMAL(6,5),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "companion_context_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "book_embeddings" (
    "id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "chapter_id" UUID,
    "text_segment_id" UUID NOT NULL,
    "embedding" vector(768) NOT NULL,
    "embedding_model" VARCHAR(128) NOT NULL DEFAULT 'embeddinggemma-2',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "book_embeddings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "processing_jobs" (
    "id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "job_type" "ProcessingJobType" NOT NULL,
    "status" "ProcessingJobStatus" NOT NULL DEFAULT 'PENDING',
    "progress_percentage" INTEGER NOT NULL DEFAULT 0,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error_message" TEXT,
    "external_job_id" VARCHAR(255),
    "started_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "processing_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "user_preferences_user_id_key" ON "user_preferences"("user_id");

-- CreateIndex
CREATE INDEX "books_user_id_idx" ON "books"("user_id");

-- CreateIndex
CREATE INDEX "books_processing_status_idx" ON "books"("processing_status");

-- CreateIndex
CREATE INDEX "books_created_at_idx" ON "books"("created_at");

-- CreateIndex
CREATE INDEX "chapters_book_id_idx" ON "chapters"("book_id");

-- CreateIndex
CREATE UNIQUE INDEX "chapters_book_id_chapter_number_key" ON "chapters"("book_id", "chapter_number");

-- CreateIndex
CREATE INDEX "pages_book_id_idx" ON "pages"("book_id");

-- CreateIndex
CREATE UNIQUE INDEX "pages_book_id_page_number_key" ON "pages"("book_id", "page_number");

-- CreateIndex
CREATE INDEX "text_segments_book_id_idx" ON "text_segments"("book_id");

-- CreateIndex
CREATE INDEX "text_segments_chapter_id_idx" ON "text_segments"("chapter_id");

-- CreateIndex
CREATE INDEX "text_segments_page_id_idx" ON "text_segments"("page_id");

-- CreateIndex
CREATE UNIQUE INDEX "text_segments_book_id_segment_index_key" ON "text_segments"("book_id", "segment_index");

-- CreateIndex
CREATE UNIQUE INDEX "narrators_provider_provider_voice_id_key" ON "narrators"("provider", "provider_voice_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_narrators_user_id_narrator_id_key" ON "user_narrators"("user_id", "narrator_id");

-- CreateIndex
CREATE INDEX "audio_segments_book_id_idx" ON "audio_segments"("book_id");

-- CreateIndex
CREATE INDEX "audio_segments_text_segment_id_narrator_id_idx" ON "audio_segments"("text_segment_id", "narrator_id");

-- CreateIndex
CREATE INDEX "audio_segments_narrator_id_idx" ON "audio_segments"("narrator_id");

-- CreateIndex
CREATE INDEX "audio_segments_generation_status_idx" ON "audio_segments"("generation_status");

-- CreateIndex
CREATE UNIQUE INDEX "audio_segments_text_segment_id_narrator_id_model_key" ON "audio_segments"("text_segment_id", "narrator_id", "model");

-- CreateIndex
CREATE UNIQUE INDEX "reading_progress_user_id_book_id_key" ON "reading_progress"("user_id", "book_id");

-- CreateIndex
CREATE INDEX "conversations_user_id_book_id_idx" ON "conversations"("user_id", "book_id");

-- CreateIndex
CREATE INDEX "messages_conversation_id_created_at_idx" ON "messages"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "companion_context_message_id_idx" ON "companion_context"("message_id");

-- CreateIndex
CREATE INDEX "companion_context_text_segment_id_idx" ON "companion_context"("text_segment_id");

-- CreateIndex
CREATE INDEX "book_embeddings_book_id_text_segment_id_idx" ON "book_embeddings"("book_id", "text_segment_id");

-- CreateIndex
CREATE UNIQUE INDEX "book_embeddings_text_segment_id_embedding_model_key" ON "book_embeddings"("text_segment_id", "embedding_model");

-- CreateIndex
CREATE INDEX "processing_jobs_book_id_idx" ON "processing_jobs"("book_id");

-- CreateIndex
CREATE INDEX "processing_jobs_status_created_at_idx" ON "processing_jobs"("status", "created_at");

-- CreateIndex (pgvector HNSW cosine distance for Story Companion semantic RAG)
CREATE INDEX "book_embeddings_embedding_hnsw_idx" ON "book_embeddings" USING hnsw ("embedding" vector_cosine_ops);

-- Check Constraints
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_page_range_check" CHECK ("start_page" <= "end_page");
ALTER TABLE "reading_progress" ADD CONSTRAINT "reading_progress_percentage_check" CHECK ("progress_percentage" >= 0 AND "progress_percentage" <= 100);
ALTER TABLE "reading_progress" ADD CONSTRAINT "reading_progress_audio_offset_check" CHECK ("audio_offset_seconds" >= 0);
ALTER TABLE "processing_jobs" ADD CONSTRAINT "processing_jobs_progress_check" CHECK ("progress_percentage" >= 0 AND "progress_percentage" <= 100);

-- AddForeignKey
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_narrator_id_fkey" FOREIGN KEY ("narrator_id") REFERENCES "narrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "books" ADD CONSTRAINT "books_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pages" ADD CONSTRAINT "pages_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "text_segments" ADD CONSTRAINT "text_segments_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "text_segments" ADD CONSTRAINT "text_segments_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "text_segments" ADD CONSTRAINT "text_segments_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "pages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_narrators" ADD CONSTRAINT "user_narrators_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_narrators" ADD CONSTRAINT "user_narrators_narrator_id_fkey" FOREIGN KEY ("narrator_id") REFERENCES "narrators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audio_segments" ADD CONSTRAINT "audio_segments_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audio_segments" ADD CONSTRAINT "audio_segments_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audio_segments" ADD CONSTRAINT "audio_segments_text_segment_id_fkey" FOREIGN KEY ("text_segment_id") REFERENCES "text_segments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audio_segments" ADD CONSTRAINT "audio_segments_narrator_id_fkey" FOREIGN KEY ("narrator_id") REFERENCES "narrators"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reading_progress" ADD CONSTRAINT "reading_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reading_progress" ADD CONSTRAINT "reading_progress_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reading_progress" ADD CONSTRAINT "reading_progress_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reading_progress" ADD CONSTRAINT "reading_progress_text_segment_id_fkey" FOREIGN KEY ("text_segment_id") REFERENCES "text_segments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "companion_context" ADD CONSTRAINT "companion_context_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "companion_context" ADD CONSTRAINT "companion_context_text_segment_id_fkey" FOREIGN KEY ("text_segment_id") REFERENCES "text_segments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book_embeddings" ADD CONSTRAINT "book_embeddings_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book_embeddings" ADD CONSTRAINT "book_embeddings_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book_embeddings" ADD CONSTRAINT "book_embeddings_text_segment_id_fkey" FOREIGN KEY ("text_segment_id") REFERENCES "text_segments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "processing_jobs" ADD CONSTRAINT "processing_jobs_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "processing_jobs" ADD CONSTRAINT "processing_jobs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
