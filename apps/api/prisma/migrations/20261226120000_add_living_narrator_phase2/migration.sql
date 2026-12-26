-- Phase 2: Living Narrator (AI Chattiness preference + proactive NarratorReaction storage)
-- Non-destructive additive migration. Existing users default to MEDIUM chattiness.

CREATE TYPE "NarratorChattiness" AS ENUM ('NONE', 'MEDIUM', 'MORE');

ALTER TABLE "user_preferences"
ADD COLUMN "narrator_chattiness" "NarratorChattiness" NOT NULL DEFAULT 'MEDIUM';

CREATE TABLE "narrator_reactions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "text_segment_id" UUID NOT NULL,
    "narrator_id" UUID NOT NULL,
    "segment_index" INTEGER NOT NULL,
    "chattiness_level" "NarratorChattiness" NOT NULL,
    "reaction_type" VARCHAR(64) NOT NULL,
    "importance" DECIMAL(4,3) NOT NULL,
    "reaction_text" TEXT NOT NULL,
    "emotion" VARCHAR(32) NOT NULL DEFAULT 'neutral',
    "recommended_timing" VARCHAR(32) NOT NULL DEFAULT 'after_segment',
    "permitted_max_segment_index" INTEGER NOT NULL,
    "audio_storage_key" TEXT,
    "generation_status" "AudioGenerationStatus" NOT NULL DEFAULT 'PENDING',
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "narrator_reactions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "narrator_reactions_user_id_text_segment_id_narrator_id_key"
ON "narrator_reactions"("user_id", "text_segment_id", "narrator_id");

CREATE INDEX "narrator_reactions_user_id_book_id_segment_index_idx"
ON "narrator_reactions"("user_id", "book_id", "segment_index");

ALTER TABLE "narrator_reactions"
ADD CONSTRAINT "narrator_reactions_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "narrator_reactions"
ADD CONSTRAINT "narrator_reactions_book_id_fkey"
FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "narrator_reactions"
ADD CONSTRAINT "narrator_reactions_text_segment_id_fkey"
FOREIGN KEY ("text_segment_id") REFERENCES "text_segments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "narrator_reactions"
ADD CONSTRAINT "narrator_reactions_narrator_id_fkey"
FOREIGN KEY ("narrator_id") REFERENCES "narrators"("id") ON DELETE CASCADE ON UPDATE CASCADE;
