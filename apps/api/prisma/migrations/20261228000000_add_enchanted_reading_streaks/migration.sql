-- Enchanted Reading Streak System: daily reading & listening logs, per-book history,
-- streak summaries, achievements, and Timeless Hourglass protection records.

ALTER TABLE "user_preferences"
ADD COLUMN IF NOT EXISTS "daily_reading_goal_minutes" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN IF NOT EXISTS "streak_sound_enabled" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "user_reading_streaks" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "current_streak" INTEGER NOT NULL DEFAULT 0,
    "longest_streak" INTEGER NOT NULL DEFAULT 0,
    "total_reading_days" INTEGER NOT NULL DEFAULT 0,
    "last_completed_date" VARCHAR(10),
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'UTC',
    "protection_tokens" INTEGER NOT NULL DEFAULT 0,
    "last_token_awarded_at_total_days" INTEGER NOT NULL DEFAULT 0,
    "unlocked_achievements" JSONB NOT NULL DEFAULT '[]'::jsonb,
    "celebrated_milestones" JSONB NOT NULL DEFAULT '[]'::jsonb,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_reading_streaks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "user_reading_streaks_user_id_key" ON "user_reading_streaks"("user_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'user_reading_streaks_user_id_fkey'
  ) THEN
    ALTER TABLE "user_reading_streaks"
    ADD CONSTRAINT "user_reading_streaks_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "daily_reading_activities" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "activity_date" VARCHAR(10) NOT NULL,
    "reading_seconds" INTEGER NOT NULL DEFAULT 0,
    "listening_seconds" INTEGER NOT NULL DEFAULT 0,
    "daily_goal_minutes" INTEGER NOT NULL DEFAULT 10,
    "goal_completed" BOOLEAN NOT NULL DEFAULT false,
    "goal_completed_at" TIMESTAMPTZ(6),
    "is_protected" BOOLEAN NOT NULL DEFAULT false,
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'UTC',
    "last_activity_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "daily_reading_activities_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "daily_reading_activities_user_id_activity_date_key" ON "daily_reading_activities"("user_id", "activity_date");
CREATE INDEX IF NOT EXISTS "daily_reading_activities_user_id_activity_date_idx" ON "daily_reading_activities"("user_id", "activity_date");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'daily_reading_activities_user_id_fkey'
  ) THEN
    ALTER TABLE "daily_reading_activities"
    ADD CONSTRAINT "daily_reading_activities_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "daily_book_reading_activities" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "activity_date" VARCHAR(10) NOT NULL,
    "reading_seconds" INTEGER NOT NULL DEFAULT 0,
    "listening_seconds" INTEGER NOT NULL DEFAULT 0,
    "last_activity_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "daily_book_reading_activities_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "daily_book_reading_activities_user_id_activity_date_book_id_key" ON "daily_book_reading_activities"("user_id", "activity_date", "book_id");
CREATE INDEX IF NOT EXISTS "daily_book_reading_activities_user_id_last_activity_at_idx" ON "daily_book_reading_activities"("user_id", "last_activity_at");
CREATE INDEX IF NOT EXISTS "daily_book_reading_activities_book_id_idx" ON "daily_book_reading_activities"("book_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'daily_book_reading_activities_user_id_fkey'
  ) THEN
    ALTER TABLE "daily_book_reading_activities"
    ADD CONSTRAINT "daily_book_reading_activities_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'daily_book_reading_activities_book_id_fkey'
  ) THEN
    ALTER TABLE "daily_book_reading_activities"
    ADD CONSTRAINT "daily_book_reading_activities_book_id_fkey"
    FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "streak_protection_usages" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "protected_date" VARCHAR(10) NOT NULL,
    "streak_preserved" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "streak_protection_usages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "streak_protection_usages_user_id_protected_date_key" ON "streak_protection_usages"("user_id", "protected_date");
CREATE INDEX IF NOT EXISTS "streak_protection_usages_user_id_created_at_idx" ON "streak_protection_usages"("user_id", "created_at");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'streak_protection_usages_user_id_fkey'
  ) THEN
    ALTER TABLE "streak_protection_usages"
    ADD CONSTRAINT "streak_protection_usages_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "reading_activity_receipts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "idempotency_key" VARCHAR(128) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reading_activity_receipts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "reading_activity_receipts_user_id_idempotency_key_key" ON "reading_activity_receipts"("user_id", "idempotency_key");
CREATE INDEX IF NOT EXISTS "reading_activity_receipts_created_at_idx" ON "reading_activity_receipts"("created_at");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reading_activity_receipts_user_id_fkey'
  ) THEN
    ALTER TABLE "reading_activity_receipts"
    ADD CONSTRAINT "reading_activity_receipts_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
