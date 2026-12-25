-- CreateTable
CREATE TABLE "translations" (
    "id" UUID NOT NULL,
    "text_segment_id" UUID NOT NULL,
    "source_language" VARCHAR(32) NOT NULL,
    "target_language" VARCHAR(32) NOT NULL,
    "translated_text" TEXT NOT NULL,
    "provider" VARCHAR(64) NOT NULL,
    "model" VARCHAR(128) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "translations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_generation_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "book_id" UUID,
    "feature" VARCHAR(64) NOT NULL,
    "provider" VARCHAR(64) NOT NULL,
    "model" VARCHAR(128) NOT NULL,
    "status" VARCHAR(32) NOT NULL,
    "input_units" INTEGER,
    "output_units" INTEGER,
    "latency_ms" INTEGER,
    "error_message" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_generation_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "translations_text_segment_id_target_language_idx" ON "translations"("text_segment_id", "target_language");

-- CreateIndex
CREATE UNIQUE INDEX "translations_text_segment_id_target_language_provider_model_key" ON "translations"("text_segment_id", "target_language", "provider", "model");

-- CreateIndex
CREATE INDEX "ai_generation_logs_user_id_created_at_idx" ON "ai_generation_logs"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_generation_logs_book_id_feature_idx" ON "ai_generation_logs"("book_id", "feature");

-- AddForeignKey
ALTER TABLE "translations" ADD CONSTRAINT "translations_text_segment_id_fkey" FOREIGN KEY ("text_segment_id") REFERENCES "text_segments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_generation_logs" ADD CONSTRAINT "ai_generation_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_generation_logs" ADD CONSTRAINT "ai_generation_logs_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE SET NULL ON UPDATE CASCADE;
