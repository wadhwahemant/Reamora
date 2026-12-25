-- CreateTable
CREATE TABLE "voice_conversation_access" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "user_id" UUID,
    "access_role" VARCHAR(32) NOT NULL DEFAULT 'DEVELOPER',
    "plan_code" VARCHAR(64) NOT NULL DEFAULT 'DEV_TEAM',
    "status" VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    "expires_at" TIMESTAMPTZ(6),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "voice_conversation_access_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voice_conversation_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "opening_summary" TEXT NOT NULL,
    "language_code" VARCHAR(32),
    "spoiler_permission" BOOLEAN NOT NULL DEFAULT false,
    "turn_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "voice_conversation_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "voice_conversation_access_email_key" ON "voice_conversation_access"("email");

-- CreateIndex
CREATE UNIQUE INDEX "voice_conversation_access_user_id_key" ON "voice_conversation_access"("user_id");

-- CreateIndex
CREATE INDEX "voice_conversation_access_status_idx" ON "voice_conversation_access"("status");

-- CreateIndex
CREATE INDEX "voice_conversation_sessions_user_id_book_id_created_at_idx" ON "voice_conversation_sessions"("user_id", "book_id", "created_at");

-- AddForeignKey
ALTER TABLE "voice_conversation_access" ADD CONSTRAINT "voice_conversation_access_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voice_conversation_sessions" ADD CONSTRAINT "voice_conversation_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voice_conversation_sessions" ADD CONSTRAINT "voice_conversation_sessions_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed initial authorised developer team members for interactive voice conversation mode
INSERT INTO "voice_conversation_access" ("id", "email", "user_id", "access_role", "plan_code", "status", "notes")
VALUES
  (
    'a1110000-0000-4000-8000-000000000001',
    'wadhwahemant77@gmail.com',
    (SELECT "id" FROM "users" WHERE LOWER("email") = 'wadhwahemant77@gmail.com' LIMIT 1),
    'DEVELOPER',
    'DEV_TEAM',
    'ACTIVE',
    'Authorised Reamora developer team access'
  ),
  (
    'a1110000-0000-4000-8000-000000000002',
    'extra1111mail@gmail.com',
    (SELECT "id" FROM "users" WHERE LOWER("email") = 'extra1111mail@gmail.com' LIMIT 1),
    'DEVELOPER',
    'DEV_TEAM',
    'ACTIVE',
    'Authorised Reamora developer team access'
  ),
  (
    'a1110000-0000-4000-8000-000000000003',
    'extra1111mmail@gmail.com',
    (SELECT "id" FROM "users" WHERE LOWER("email") = 'extra1111mmail@gmail.com' LIMIT 1),
    'DEVELOPER',
    'DEV_TEAM',
    'ACTIVE',
    'Authorised Reamora developer team access'
  )
ON CONFLICT ("email") DO UPDATE
SET
  "user_id" = COALESCE(EXCLUDED."user_id", "voice_conversation_access"."user_id"),
  "access_role" = 'DEVELOPER',
  "plan_code" = 'DEV_TEAM',
  "status" = 'ACTIVE',
  "updated_at" = CURRENT_TIMESTAMP;
