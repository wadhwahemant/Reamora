# Reamora — Admin System & Public Book Catalogue Architecture

## 1. Phase 1 Audit: Existing Authorization & Ingestion

### Existing Authentication & Role Infrastructure
- **Supabase JWT Verification:** `SupabaseAuthGuard` (`apps/api/src/auth/supabase-auth.guard.ts`) validates Bearer tokens and HTTP-only `reamora_access_token` cookies via `SupabaseJwtService` (`apps/api/src/auth/supabase-jwt.service.ts`) using Supabase JWKS (`ES256`/`RS256`) or `SUPABASE_JWT_SECRET` (`HS256`).
- **Database Role & Guard:** `UserRole` (`USER | ADMIN`) exists on `public.users` (`apps/api/prisma/schema.prisma`), `RolesGuard` (`apps/api/src/common/guards/roles.guard.ts`), and `@Roles('ADMIN')` (`apps/api/src/common/decorators/roles.decorator.ts`).
- **Authorized Developer/Admin Identities:** `AUTHORISED_DEV_VOICE_EMAILS` (`apps/api/src/voice/voice-conversation.schemas.ts`) lists the two existing team identities (`wadhwahemant77@gmail.com` and `tathagataryan2006@gmail.com`).
- **Identified Gap:** `AuthService.ensureUserFromClaims()` upserted users with default `role: 'USER'` and did not enforce an authoritative backend admin allowlist, and there was no `/admin` dashboard or public `CATALOGUE` book model.

### Authoritative Admin Authorization Design
1. **Server-Side Only:** `AuthService` resolves `ADMIN` strictly from PostgreSQL `users.role` and the server-side `AUTHORISED_ADMIN_EMAILS` allowlist (`wadhwahemant77@gmail.com`, `tathagataryan2006@gmail.com`, optionally extended via `ADMIN_EMAILS` server env var).
2. **Zero Client Trust:** Frontend state, `POST /auth/signup`, and `PATCH /auth/me` can never set or elevate `role`.
3. **Endpoint Enforcement:** Every `/api/v1/admin/**` route is protected globally by `SupabaseAuthGuard` plus `@UseGuards(RolesGuard)` and `@Roles('ADMIN')`.

---

## 2. Canonical Catalogue vs. Personal Books

- **Personal Books (`source = PERSONAL`):** Private to `book.userId`. Never visible in Explore or to other users.
- **Catalogue Books (`source = CATALOGUE`):** Single canonical `Book` record uploaded by an authorized `ADMIN`, with `catalogueStatus` (`DRAFT | PUBLISHED | UNPUBLISHED`), `genre`, `tags`, `isFeatured`, `sourceName`, `sourceUrl`, `licenseInfo`, `publishedAt`, and `publishedById`.
- **User Library Relationship (`UserLibraryBook`):** Adding a catalogue book to a reader's library creates a lightweight `(userId, bookId)` link without duplicating files, chapters, segments, or embeddings. `ReadingProgress`, `Conversation`, `NarratorReaction`, and favourites remain strictly user-scoped.
- **Private Storage Access:** Supabase Storage remains private (`private/users/{ownerId}/...`); backend endpoints authorize access to `PUBLISHED` catalogue books and stream or issue short-lived signed URLs server-side.
