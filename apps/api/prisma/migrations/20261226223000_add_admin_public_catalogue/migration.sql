-- Admin System & Public Book Catalogue (unapplied; await explicit approval before running prisma migrate deploy)

CREATE TYPE "BookSource" AS ENUM ('PERSONAL', 'CATALOGUE');
CREATE TYPE "CatalogueStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'UNPUBLISHED');

ALTER TABLE "books"
ADD COLUMN "source" "BookSource" NOT NULL DEFAULT 'PERSONAL',
ADD COLUMN "catalogue_status" "CatalogueStatus",
ADD COLUMN "genre" VARCHAR(100),
ADD COLUMN "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "source_name" VARCHAR(255),
ADD COLUMN "source_url" TEXT,
ADD COLUMN "license_info" TEXT,
ADD COLUMN "is_featured" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "published_at" TIMESTAMPTZ(6),
ADD COLUMN "published_by_id" UUID;

CREATE INDEX "books_source_catalogue_status_idx" ON "books"("source", "catalogue_status");

CREATE TABLE "user_library_books" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "is_favourite" BOOLEAN NOT NULL DEFAULT false,
    "added_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_library_books_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "user_library_books_user_id_book_id_key" ON "user_library_books"("user_id", "book_id");
CREATE INDEX "user_library_books_user_id_added_at_idx" ON "user_library_books"("user_id", "added_at");
CREATE INDEX "user_library_books_book_id_idx" ON "user_library_books"("book_id");

ALTER TABLE "user_library_books"
ADD CONSTRAINT "user_library_books_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_library_books"
ADD CONSTRAINT "user_library_books_book_id_fkey"
FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;
