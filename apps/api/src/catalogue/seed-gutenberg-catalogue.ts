/**
 * Repeatable, idempotent public-domain catalogue seeder for Reamora.
 *
 * Usage (after applying Prisma migration 20261226180000_add_admin_public_catalogue):
 *   Dry run:  npx tsx src/catalogue/seed-gutenberg-catalogue.ts --dry-run
 *   Live run: npx tsx src/catalogue/seed-gutenberg-catalogue.ts
 */
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { AUTHORISED_ADMIN_EMAILS } from '../auth/auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CatalogueService } from './catalogue.service.js';
import {
  GUTENBERG_CLASSICS_MANIFEST,
  stripProjectGutenbergBoilerplate,
} from './gutenberg-catalogue.manifest.js';

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  console.log(
    `[CatalogueSeeder] Starting (${dryRun ? 'DRY RUN' : 'LIVE IMPORT'}) for ${GUTENBERG_CLASSICS_MANIFEST.length} verified public-domain classics...`,
  );

  for (const item of GUTENBERG_CLASSICS_MANIFEST) {
    const yearsSinceDeath = new Date().getFullYear() - item.authorDeathYear;
    if (yearsSinceDeath <= 60) {
      throw new Error(
        `Copyright check failed for "${item.title}" (author died ${item.authorDeathYear}, <= 60 years).`,
      );
    }
  }

  if (dryRun) {
    for (const item of GUTENBERG_CLASSICS_MANIFEST) {
      console.log(
        `  [OK] #${item.gutenbergId} ${item.title} — ${item.author} (d. ${item.authorDeathYear}) | ${item.licenseInfo}`,
      );
    }
    return;
  }

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['warn', 'error'] });
  try {
    const prisma = app.get(PrismaService);
    const catalogueService = app.get(CatalogueService);

    const adminUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email: { in: [...AUTHORISED_ADMIN_EMAILS] } },
          { role: 'ADMIN' },
        ],
      },
      select: { id: true, email: true },
    });

    if (!adminUser) {
      throw new Error(
        'No authorized ADMIN user found in public.users. Log in once with one of the two admin accounts first.',
      );
    }

    for (const item of GUTENBERG_CLASSICS_MANIFEST) {
      const existing = await prisma.book.findFirst({
        where: {
          source: 'CATALOGUE',
          sourceUrl: item.sourceUrl,
          isDeleted: false,
        },
        select: { id: true, catalogueStatus: true },
      });

      if (existing) {
        console.log(`  [SKIP] Already imported: ${item.title} (${existing.id})`);
        continue;
      }

      const response = await fetch(item.txtDownloadUrl, {
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) {
        console.warn(`  [WARN] Failed to download #${item.gutenbergId} (${response.status})`);
        continue;
      }

      const rawText = await response.text();
      const cleanText = stripProjectGutenbergBoilerplate(rawText);
      const buffer = Buffer.from(cleanText, 'utf8');

      const uploaded = await catalogueService.uploadAdminBook(
        adminUser.id,
        {
          originalname: `gutenberg-${item.gutenbergId}.txt`,
          mimetype: 'text/plain',
          size: buffer.length,
          buffer,
        },
        {
          title: item.title,
          author: item.author,
          description: item.description,
          language: item.language,
          genre: item.genre,
          tags: item.tags,
          sourceName: item.sourceName,
          sourceUrl: item.sourceUrl,
          licenseInfo: item.licenseInfo,
          accessTier: 'FREE',
          isFeatured: item.isFeatured,
          publishImmediately: true,
        },
      );

      console.log(
        `  [IMPORTED] ${uploaded.book.title} (${uploaded.book.segmentCount} segments, ${uploaded.book.catalogueStatus})`,
      );
    }
  } finally {
    await app.close();
  }
}

void main().catch((err) => {
  console.error('[CatalogueSeeder] Failed:', err);
  process.exit(1);
});
