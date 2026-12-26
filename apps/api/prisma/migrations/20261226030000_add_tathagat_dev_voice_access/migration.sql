-- Grant authorised developer team access to tathagataryan2006@gmail.com for interactive Voice Mode
INSERT INTO "voice_conversation_access" ("id", "email", "user_id", "access_role", "plan_code", "status", "notes")
VALUES
  (
    'a1110000-0000-4000-8000-000000000004',
    'tathagataryan2006@gmail.com',
    (SELECT "id" FROM "users" WHERE LOWER("email") = 'tathagataryan2006@gmail.com' LIMIT 1),
    'DEVELOPER',
    'DEV_TEAM',
    'ACTIVE',
    'Authorised Reamora developer team access'
  )
ON CONFLICT ("email") DO UPDATE
SET
  "user_id" = COALESCE(
    EXCLUDED."user_id",
    "voice_conversation_access"."user_id"
  ),
  "access_role" = 'DEVELOPER',
  "plan_code" = 'DEV_TEAM',
  "status" = 'ACTIVE',
  "updated_at" = CURRENT_TIMESTAMP;
