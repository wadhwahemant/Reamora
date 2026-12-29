-- Reamora Visual Worlds (Visual Reader): persisted chapter visual sessions,
-- reusable character consistency references, illustrated scenes, and idempotency receipts.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'VisualArtStyle') THEN
    CREATE TYPE "VisualArtStyle" AS ENUM (
      'CINEMATIC_REALISM',
      'CLASSICAL_ILLUSTRATION',
      'FANTASY_CONCEPT_ART',
      'HISTORICAL_PAINTING'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'VisualSessionStatus') THEN
    CREATE TYPE "VisualSessionStatus" AS ENUM (
      'ANALYZING',
      'READY_FOR_GENERATION',
      'GENERATING_REFS',
      'GENERATING_SCENES',
      'COMPLETED',
      'PARTIAL',
      'FAILED'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'VisualGenerationStatus') THEN
    CREATE TYPE "VisualGenerationStatus" AS ENUM (
      'PENDING',
      'GENERATING',
      'COMPLETED',
      'FAILED'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'VisualResolution') THEN
    CREATE TYPE "VisualResolution" AS ENUM (
      'RES_1K',
      'RES_2K'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "visual_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "chapter_id" UUID,
    "chapter_number" INTEGER NOT NULL,
    "chapter_title" VARCHAR(500) NOT NULL,
    "art_style" "VisualArtStyle" NOT NULL DEFAULT 'CINEMATIC_REALISM',
    "scene_count" INTEGER NOT NULL DEFAULT 3,
    "resolution" "VisualResolution" NOT NULL DEFAULT 'RES_1K',
    "status" "VisualSessionStatus" NOT NULL DEFAULT 'ANALYZING',
    "subject_type" VARCHAR(64) NOT NULL DEFAULT 'fiction',
    "chapter_summary" TEXT,
    "visual_direction_json" JSONB,
    "locations_json" JSONB,
    "analysis_model" VARCHAR(128),
    "image_model" VARCHAR(128) NOT NULL,
    "idempotency_key" VARCHAR(128),
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "visual_sessions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "visual_sessions_user_id_idempotency_key_key"
ON "visual_sessions"("user_id", "idempotency_key");

CREATE INDEX IF NOT EXISTS "visual_sessions_user_id_book_id_chapter_number_created_at_idx"
ON "visual_sessions"("user_id", "book_id", "chapter_number", "created_at");

CREATE INDEX IF NOT EXISTS "visual_sessions_user_id_book_id_chapter_id_created_at_idx"
ON "visual_sessions"("user_id", "book_id", "chapter_id", "created_at");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'visual_sessions_user_id_fkey') THEN
    ALTER TABLE "visual_sessions"
    ADD CONSTRAINT "visual_sessions_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'visual_sessions_book_id_fkey') THEN
    ALTER TABLE "visual_sessions"
    ADD CONSTRAINT "visual_sessions_book_id_fkey"
    FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'visual_sessions_chapter_id_fkey') THEN
    ALTER TABLE "visual_sessions"
    ADD CONSTRAINT "visual_sessions_chapter_id_fkey"
    FOREIGN KEY ("chapter_id") REFERENCES "chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "visual_character_references" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "first_session_id" UUID,
    "character_key" VARCHAR(128) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "appearance" TEXT NOT NULL,
    "facial_structure" TEXT,
    "complexion" TEXT,
    "hair" TEXT,
    "approximate_age" VARCHAR(120),
    "clothing" TEXT NOT NULL,
    "body_proportions" TEXT,
    "distinctive_features" TEXT,
    "accessories" TEXT,
    "art_style" "VisualArtStyle" NOT NULL DEFAULT 'CINEMATIC_REALISM',
    "image_storage_key" TEXT,
    "generation_model" VARCHAR(128),
    "generation_status" "VisualGenerationStatus" NOT NULL DEFAULT 'PENDING',
    "is_major_character" BOOLEAN NOT NULL DEFAULT true,
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "visual_character_references_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "visual_character_references_user_id_book_id_art_style_character_key_key"
ON "visual_character_references"("user_id", "book_id", "art_style", "character_key");

CREATE INDEX IF NOT EXISTS "visual_character_references_user_id_book_id_art_style_idx"
ON "visual_character_references"("user_id", "book_id", "art_style");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'visual_character_references_user_id_fkey') THEN
    ALTER TABLE "visual_character_references"
    ADD CONSTRAINT "visual_character_references_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'visual_character_references_book_id_fkey') THEN
    ALTER TABLE "visual_character_references"
    ADD CONSTRAINT "visual_character_references_book_id_fkey"
    FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "visual_session_characters" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "character_ref_id" UUID NOT NULL,
    "role_in_chapter" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "visual_session_characters_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "visual_session_characters_session_id_character_ref_id_key"
ON "visual_session_characters"("session_id", "character_ref_id");

CREATE INDEX IF NOT EXISTS "visual_session_characters_session_id_sort_order_idx"
ON "visual_session_characters"("session_id", "sort_order");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'visual_session_characters_session_id_fkey') THEN
    ALTER TABLE "visual_session_characters"
    ADD CONSTRAINT "visual_session_characters_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "visual_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'visual_session_characters_character_ref_id_fkey') THEN
    ALTER TABLE "visual_session_characters"
    ADD CONSTRAINT "visual_session_characters_character_ref_id_fkey"
    FOREIGN KEY ("character_ref_id") REFERENCES "visual_character_references"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "visual_scenes" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "scene_number" INTEGER NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "description" TEXT NOT NULL,
    "source_context" TEXT NOT NULL,
    "location_id" VARCHAR(128),
    "location_name" VARCHAR(255),
    "location_description" TEXT,
    "character_keys" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "character_names" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "camera_direction" TEXT NOT NULL,
    "lighting" TEXT NOT NULL,
    "composition" TEXT NOT NULL,
    "image_prompt" TEXT NOT NULL,
    "aspect_ratio" VARCHAR(16) NOT NULL DEFAULT '16:9',
    "image_size" VARCHAR(16) NOT NULL DEFAULT '1K',
    "art_style_override" "VisualArtStyle",
    "image_storage_key" TEXT,
    "generation_model" VARCHAR(128),
    "generation_status" "VisualGenerationStatus" NOT NULL DEFAULT 'PENDING',
    "is_saved" BOOLEAN NOT NULL DEFAULT false,
    "saved_at" TIMESTAMPTZ(6),
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "visual_scenes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "visual_scenes_session_id_scene_number_key"
ON "visual_scenes"("session_id", "scene_number");

CREATE INDEX IF NOT EXISTS "visual_scenes_session_id_scene_number_idx"
ON "visual_scenes"("session_id", "scene_number");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'visual_scenes_session_id_fkey') THEN
    ALTER TABLE "visual_scenes"
    ADD CONSTRAINT "visual_scenes_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "visual_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "visual_generation_receipts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "idempotency_key" VARCHAR(128) NOT NULL,
    "session_id" UUID,
    "operation" VARCHAR(64) NOT NULL,
    "response_payload" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "visual_generation_receipts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "visual_generation_receipts_user_id_idempotency_key_key"
ON "visual_generation_receipts"("user_id", "idempotency_key");

CREATE INDEX IF NOT EXISTS "visual_generation_receipts_created_at_idx"
ON "visual_generation_receipts"("created_at");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'visual_generation_receipts_user_id_fkey') THEN
    ALTER TABLE "visual_generation_receipts"
    ADD CONSTRAINT "visual_generation_receipts_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
