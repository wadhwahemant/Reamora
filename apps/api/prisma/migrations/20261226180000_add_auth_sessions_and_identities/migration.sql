-- Non-destructive additive migration for production Google OAuth, multi-provider identities, and server-managed sessions.
-- Preserves all existing user accounts and application records.

ALTER TABLE "users"
ADD COLUMN IF NOT EXISTS "email_verified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "last_login_at" TIMESTAMPTZ(6);

CREATE TABLE IF NOT EXISTS "auth_identities" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "provider" VARCHAR(64) NOT NULL,
    "provider_user_id" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255),
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "profile_data" JSONB,
    "last_sign_in_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_identities_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "auth_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(128) NOT NULL,
    "previous_token_hash" VARCHAR(128),
    "previous_token_grace_until" TIMESTAMPTZ(6),
    "csrf_token_hash" VARCHAR(128) NOT NULL,
    "auth_provider" VARCHAR(32) NOT NULL DEFAULT 'google',
    "user_agent" VARCHAR(512),
    "ip_address" VARCHAR(128),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "last_rotated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_activity_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "oauth_transactions" (
    "id" UUID NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "flow_type" VARCHAR(32) NOT NULL DEFAULT 'login',
    "state_hash" VARCHAR(128) NOT NULL,
    "nonce_hash" VARCHAR(128),
    "code_verifier" VARCHAR(255) NOT NULL,
    "next_path" VARCHAR(500) NOT NULL DEFAULT '/home',
    "linking_user_id" UUID,
    "payload" JSONB,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "oauth_transactions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "auth_identities_provider_provider_user_id_key" ON "auth_identities"("provider", "provider_user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "auth_identities_user_id_provider_key" ON "auth_identities"("user_id", "provider");
CREATE INDEX IF NOT EXISTS "auth_identities_email_idx" ON "auth_identities"("email");

CREATE UNIQUE INDEX IF NOT EXISTS "auth_sessions_token_hash_key" ON "auth_sessions"("token_hash");
CREATE INDEX IF NOT EXISTS "auth_sessions_user_id_revoked_at_idx" ON "auth_sessions"("user_id", "revoked_at");
CREATE INDEX IF NOT EXISTS "auth_sessions_previous_token_hash_idx" ON "auth_sessions"("previous_token_hash");
CREATE INDEX IF NOT EXISTS "auth_sessions_expires_at_idx" ON "auth_sessions"("expires_at");

CREATE UNIQUE INDEX IF NOT EXISTS "oauth_transactions_state_hash_key" ON "oauth_transactions"("state_hash");
CREATE INDEX IF NOT EXISTS "oauth_transactions_expires_at_idx" ON "oauth_transactions"("expires_at");

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'auth_identities_user_id_fkey') THEN
        ALTER TABLE "auth_identities" ADD CONSTRAINT "auth_identities_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'auth_sessions_user_id_fkey') THEN
        ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

-- Backfill existing Google users safely into auth_identities without modifying existing IDs or deleting records.
UPDATE "users"
SET "email_verified" = true
WHERE "google_id" IS NOT NULL;

INSERT INTO "auth_identities" ("id", "user_id", "provider", "provider_user_id", "email", "email_verified", "created_at", "updated_at")
SELECT
    gen_random_uuid(),
    "id",
    'google',
    "google_id",
    "email",
    true,
    "created_at",
    CURRENT_TIMESTAMP
FROM "users"
WHERE "google_id" IS NOT NULL
ON CONFLICT ("provider", "provider_user_id") DO NOTHING;
