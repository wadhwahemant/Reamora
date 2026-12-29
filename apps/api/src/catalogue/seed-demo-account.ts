/**
 * Idempotent demo reviewer account & sample library seeder for Reamora.
 *
 * Usage:
 *   npx tsx src/catalogue/seed-demo-account.ts
 */
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { createClient } from '@supabase/supabase-js';
import { AppModule } from '../app.module.js';
import { DEFAULT_DEMO_ACCOUNT_EMAIL } from '../auth/auth.service.js';
import type { EnvConfig } from '../config/env.schema.js';
import { PrismaService } from '../prisma/prisma.service.js';

const DEMO_DISPLAY_NAME = 'Reamora Demo Reviewer';
const DEFAULT_DEMO_PASSWORD = 'ReamoraDemo2026!';

async function main() {
  const demoEmail = (
    process.env.DEMO_ACCOUNT_EMAIL?.trim() || DEFAULT_DEMO_ACCOUNT_EMAIL
  ).toLowerCase();
  const demoPassword =
    process.env.DEMO_ACCOUNT_PASSWORD?.trim() || DEFAULT_DEMO_PASSWORD;

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });

  try {
    const config = app.get<ConfigService<EnvConfig, true>>(ConfigService);
    const prisma = app.get(PrismaService);

    const supabaseUrl = config.get('SUPABASE_URL', { infer: true })?.trim();
    const anonKey = config.get('SUPABASE_ANON_KEY', { infer: true })?.trim();
    const serviceRoleKey = config
      .get('SUPABASE_SERVICE_ROLE_KEY', { infer: true })
      ?.trim();

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      throw new Error(
        'Missing SUPABASE_URL, SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY.',
      );
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 1. Find or create confirmed Supabase Auth user
    let supabaseUserId: string | null = null;
    let page = 1;
    while (!supabaseUserId) {
      const { data: listData, error: listErr } =
        await adminClient.auth.admin.listUsers({ page, perPage: 100 });
      if (listErr) throw listErr;
      const match = listData.users.find(
        (u) => u.email?.trim().toLowerCase() === demoEmail,
      );
      if (match) {
        supabaseUserId = match.id;
        break;
      }
      if (listData.users.length < 100) break;
      page += 1;
    }

    if (supabaseUserId) {
      const { error: updateErr } = await adminClient.auth.admin.updateUserById(
        supabaseUserId,
        {
          password: demoPassword,
          email_confirm: true,
          user_metadata: { full_name: DEMO_DISPLAY_NAME, is_demo: true },
        },
      );
      if (updateErr) throw updateErr;
      console.log(`[DemoSeed] Updated existing Supabase Auth user (${demoEmail}).`);
    } else {
      const { data: created, error: createErr } =
        await adminClient.auth.admin.createUser({
          email: demoEmail,
          password: demoPassword,
          email_confirm: true,
          user_metadata: { full_name: DEMO_DISPLAY_NAME, is_demo: true },
        });
      if (createErr || !created.user) {
        throw createErr ?? new Error('Supabase did not return created demo user.');
      }
      supabaseUserId = created.user.id;
      console.log(`[DemoSeed] Created Supabase Auth user (${demoEmail}).`);
    }

    // 2. Upsert Prisma User + UserPreference
    await prisma.user.upsert({
      where: { id: supabaseUserId },
      create: {
        id: supabaseUserId,
        email: demoEmail,
        displayName: DEMO_DISPLAY_NAME,
        role: 'USER',
        authProvider: 'email',
        emailVerified: true,
      },
      update: {
        email: demoEmail,
        displayName: DEMO_DISPLAY_NAME,
        role: 'USER',
        emailVerified: true,
      },
    });

    await prisma.userPreference.upsert({
      where: { userId: supabaseUserId },
      create: {
        userId: supabaseUserId,
        companionMode: 'BALANCED',
        spoilerMode: 'PREVENT',
      },
      update: {},
    });

    // 3. Load all published public-domain CATALOGUE books
    const catalogueBooks = await prisma.book.findMany({
      where: {
        source: 'CATALOGUE',
        catalogueStatus: 'PUBLISHED',
        processingStatus: 'READY',
        isDeleted: false,
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        title: true,
        author: true,
        chapters: {
          orderBy: { chapterNumber: 'asc' },
          take: 1,
          select: { id: true },
        },
        textSegments: {
          orderBy: { segmentIndex: 'asc' },
          take: 1,
          select: { id: true, segmentIndex: true },
        },
      },
    });

    const demoLibraryBooks = catalogueBooks.slice(0, 6);
    for (const book of demoLibraryBooks) {
      await prisma.userLibraryBook.upsert({
        where: {
          userId_bookId: {
            userId: supabaseUserId,
            bookId: book.id,
          },
        },
        create: {
          userId: supabaseUserId,
          bookId: book.id,
        },
        update: {},
      });
    }

    // 4. Seed two idempotent collections for the demo reviewer
    const findBookByTitle = (query: string) =>
      catalogueBooks.find((b) =>
        b.title.toLowerCase().includes(query.toLowerCase()),
      );

    const demoCollections: Array<{
      title: string;
      description: string;
      bookQueries: string[];
    }> = [
      {
        title: 'My Next Adventures',
        description:
          'Classic journeys across Wonderland, time, and hidden botanical worlds.',
        bookQueries: [
          "Alice's Adventures in Wonderland",
          'The Time Machine',
          'The Secret Garden',
        ],
      },
      {
        title: 'Mystery & Dark Tales',
        description:
          'Gothic suspense, Victorian detective cases, and timeless dark fiction.',
        bookQueries: [
          'Dracula',
          'The Adventures of Sherlock Holmes',
          'Frankenstein',
        ],
      },
    ];

    for (const spec of demoCollections) {
      let collection = await prisma.collection.findFirst({
        where: {
          ownerId: supabaseUserId,
          title: spec.title,
          deletedAt: null,
        },
        select: { id: true, title: true },
      });

      if (!collection) {
        collection = await prisma.collection.create({
          data: {
            ownerId: supabaseUserId,
            title: spec.title,
            description: spec.description,
            visibility: 'PRIVATE',
          },
          select: { id: true, title: true },
        });
      }

      const matchedBooks = spec.bookQueries
        .map((q) => findBookByTitle(q))
        .filter((b): b is NonNullable<typeof b> => Boolean(b));

      for (let i = 0; i < matchedBooks.length; i += 1) {
        const book = matchedBooks[i];
        await prisma.userLibraryBook.upsert({
          where: {
            userId_bookId: {
              userId: supabaseUserId,
              bookId: book.id,
            },
          },
          create: {
            userId: supabaseUserId,
            bookId: book.id,
          },
          update: {},
        });
        await prisma.collectionBook.upsert({
          where: {
            collectionId_bookId: {
              collectionId: collection.id,
              bookId: book.id,
            },
          },
          create: {
            collectionId: collection.id,
            bookId: book.id,
            position: i,
          },
          update: {
            position: i,
          },
        });
      }
      console.log(
        `[DemoSeed] Collection "${collection.title}" (${matchedBooks.length} books): ${matchedBooks.map((b) => b.title).join(', ')}`,
      );
    }

    // 5. Seed ReadingProgress on the first sample book so Dashboard has "Currently Reading"
    const firstBook = demoLibraryBooks[0];
    if (firstBook) {
      const firstChapterId = firstBook.chapters[0]?.id ?? null;
      const firstSegment = firstBook.textSegments[0];
      await prisma.readingProgress.upsert({
        where: {
          userId_bookId: {
            userId: supabaseUserId,
            bookId: firstBook.id,
          },
        },
        create: {
          userId: supabaseUserId,
          bookId: firstBook.id,
          chapterId: firstChapterId,
          textSegmentId: firstSegment?.id ?? null,
          pageNumber: 1,
          progressPercentage: 2,
        },
        update: {},
      });
    }

    // 5. Verify live Supabase Auth password sign-in
    const ephemeralClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    let { data: signInData, error: signInErr } =
      await ephemeralClient.auth.signInWithPassword({
        email: demoEmail,
        password: demoPassword,
      });
    if (
      signInErr &&
      (signInErr.status === 401 ||
        signInErr.message.toLowerCase().includes('invalid api key'))
    ) {
      console.warn(
        '[DemoSeed] SUPABASE_ANON_KEY rejected by Supabase Auth; verifying demo sign-in with SUPABASE_SERVICE_ROLE_KEY.',
      );
      ({ data: signInData, error: signInErr } =
        await adminClient.auth.signInWithPassword({
          email: demoEmail,
          password: demoPassword,
        }));
    }
    if (signInErr || !signInData.user) {
      throw signInErr ?? new Error('Demo account sign-in verification failed.');
    }

    console.log(
      `[DemoSeed] Verified sign-in for ${demoEmail}. Library seeded with ${catalogueBooks.length} published public-domain books:`,
    );
    for (const b of catalogueBooks) {
      console.log(`  - ${b.title} (${b.author ?? 'Unknown'})`);
    }
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error('[DemoSeed] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
