import { BadRequestException, ForbiddenException, type ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../auth/auth.service.js';
import { buildReadableBookWhere } from '../books/book-access.util.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { CatalogueService } from './catalogue.service.js';
import {
  GUTENBERG_CLASSICS_MANIFEST,
  stripProjectGutenbergBoilerplate,
} from './gutenberg-catalogue.manifest.js';

describe('Admin Authorization & Public Book Catalogue (Backend)', () => {
  it('authorizes both existing admin emails via AuthService.ensureUserFromClaims and keeps normal users as USER', async () => {
    const config = {
      get: vi.fn().mockReturnValue(''),
    };
    const prisma = {
      isDatabaseConfigured: vi.fn().mockReturnValue(false),
    };
    const authService = new AuthService(prisma as never, config as never, {} as never);

    const adminA = await authService.ensureUserFromClaims({
      sub: '00000000-0000-4000-8000-000000000001',
      email: 'wadhwahemant77@gmail.com',
      displayName: 'Hemant',
      avatarUrl: null,
    });
    const adminB = await authService.ensureUserFromClaims({
      sub: '00000000-0000-4000-8000-000000000002',
      email: 'tathagataryan2006@gmail.com',
      displayName: 'Tathagat',
      avatarUrl: null,
    });
    const reader = await authService.ensureUserFromClaims({
      sub: '00000000-0000-4000-8000-000000000003',
      email: 'reader@example.com',
      displayName: 'Reader',
      avatarUrl: null,
    });

    expect(adminA.role).toBe('ADMIN');
    expect(adminB.role).toBe('ADMIN');
    expect(reader.role).toBe('USER');
  });

  it('blocks normal users from ADMIN endpoints via RolesGuard', () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(['ADMIN']),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    const userCtx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: { id: 'u1', role: 'USER' } }),
      }),
    } as unknown as ExecutionContext;

    const adminCtx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: { id: 'a1', role: 'ADMIN' } }),
      }),
    } as unknown as ExecutionContext;

    expect(() => guard.canActivate(userCtx)).toThrow(ForbiddenException);
    expect(guard.canActivate(adminCtx)).toBe(true);
  });

  it('uploads EPUB/PDF/TXT as DRAFT, prevents publishing failed books, and publishes READY books', async () => {
    const bookRows = new Map<string, Record<string, unknown>>();
    const prisma = {
      ensureConfigured: vi.fn(),
      book: {
        update: vi.fn().mockImplementation(async ({ where, data }) => {
          const prev = bookRows.get(where.id) ?? {
            id: where.id,
            userId: 'admin-1',
            title: 'Test Book',
            author: 'Author',
            description: null,
            language: 'en-IN',
            coverUrl: null,
            fileName: 'book.epub',
            fileSize: BigInt(100),
            totalPages: 10,
            processingStatus: 'READY',
            processingError: null,
            source: 'CATALOGUE',
            catalogueStatus: 'DRAFT',
            genre: 'Classic Literature',
            tags: [],
            sourceName: null,
            sourceUrl: null,
            licenseInfo: null,
            isFeatured: false,
            publishedAt: null,
            accessTier: 'FREE',
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          const next = { ...prev, ...data };
          bookRows.set(where.id, next);
          return next;
        }),
        findFirst: vi.fn().mockImplementation(async ({ where }) => {
          const row = bookRows.get(where.id);
          if (!row) return null;
          return {
            ...row,
            _count: {
              textSegments: row.processingStatus === 'READY' ? 12 : 0,
              chapters: 3,
              libraryEntries: 0,
              readingProgress: 0,
            },
          };
        }),
        findUnique: vi.fn().mockImplementation(async ({ where }) => bookRows.get(where.id) ?? null),
      },
    };

    const booksService = {
      uploadBookFile: vi
        .fn()
        .mockImplementation(async (_uid: string, file: { originalname: string }) => {
          const id = `book-${file.originalname}`;
          bookRows.set(id, {
            id,
            userId: 'admin-1',
            title: file.originalname,
            author: null,
            description: null,
            language: 'en-IN',
            coverUrl: null,
            fileName: file.originalname,
            fileSize: BigInt(1024),
            totalPages: 10,
            processingStatus: file.originalname.endsWith('.pdf') ? 'UPLOADED' : 'READY',
            processingError: null,
            source: 'CATALOGUE',
            catalogueStatus: 'DRAFT',
            genre: 'Classic Literature',
            tags: [],
            sourceName: null,
            sourceUrl: null,
            licenseInfo: null,
            isFeatured: false,
            publishedAt: null,
            accessTier: 'FREE',
            createdAt: new Date(),
            updatedAt: new Date(),
          });
          return { id, fileName: file.originalname };
        }),
    };

    const docAiService = {
      processTextOrEpubBook: vi.fn().mockResolvedValue({ segmentsSaved: 12 }),
      submitBookForParsing: vi.fn().mockResolvedValue({ jobId: 'job-pdf-1' }),
    };

    const storage = {
      createSignedDownloadUrl: vi.fn().mockResolvedValue({ downloadUrl: 'https://signed.local/cover' }),
    };

    const service = new CatalogueService(
      prisma as never,
      booksService as never,
      docAiService as never,
      storage as never,
    );

    const epubRes = await service.uploadAdminBook(
      'admin-1',
      { originalname: 'pride.epub', mimetype: 'application/epub+zip', size: 100, buffer: Buffer.from('PK') },
      { language: 'en-IN', genre: 'Classic Literature', accessTier: 'FREE' },
    );
    expect(epubRes.book.format).toBe('EPUB');
    expect(epubRes.book.catalogueStatus).toBe('DRAFT');

    const txtRes = await service.uploadAdminBook(
      'admin-1',
      { originalname: 'oz.txt', mimetype: 'text/plain', size: 100, buffer: Buffer.from('Oz') },
      { language: 'en-IN', genre: 'Fantasy', accessTier: 'FREE' },
    );
    expect(txtRes.book.format).toBe('TXT');

    const pdfRes = await service.uploadAdminBook(
      'admin-1',
      { originalname: 'scan.pdf', mimetype: 'application/pdf', size: 100, buffer: Buffer.from('%PDF-') },
      { language: 'en-IN', genre: 'History', accessTier: 'FREE', submitPdfToDocAi: true },
    );
    expect(pdfRes.book.format).toBe('PDF');
    expect(pdfRes.docAiJobId).toBe('job-pdf-1');

    // Cannot publish unfinished/failed PDF
    await expect(service.publishBook('admin-1', pdfRes.book.id)).rejects.toThrow(
      BadRequestException,
    );

    // Can publish READY EPUB, then unpublish it
    const published = await service.publishBook('admin-1', epubRes.book.id);
    expect(published.catalogueStatus).toBe('PUBLISHED');

    const unpublished = await service.unpublishBook(epubRes.book.id);
    expect(unpublished.catalogueStatus).toBe('UNPUBLISHED');
  });

  it('builds strict readable-book filters keeping PERSONAL books private and CATALOGUE books public only when PUBLISHED', () => {
    const readerWhere = buildReadableBookWhere('reader-2', 'book-1');
    expect(readerWhere).toEqual({
      id: 'book-1',
      isDeleted: false,
      OR: [
        { userId: 'reader-2' },
        { source: 'CATALOGUE', catalogueStatus: 'PUBLISHED' },
      ],
    });
  });

  it('verifies all 10 Project Gutenberg classics are public domain in India and strips boilerplate', () => {
    expect(GUTENBERG_CLASSICS_MANIFEST).toHaveLength(10);
    for (const book of GUTENBERG_CLASSICS_MANIFEST) {
      expect(2026 - book.authorDeathYear).toBeGreaterThan(60);
      expect(book.sourceUrl).toMatch(/^https:\/\/www\.gutenberg\.org\/ebooks\/\d+$/);
    }

    const stripped = stripProjectGutenbergBoilerplate(
      'Header\n*** START OF THE PROJECT GUTENBERG EBOOK TEST ***\nChapter 1\nHello.\n*** END OF THE PROJECT GUTENBERG EBOOK TEST ***\nFooter',
    );
    expect(stripped).toBe('Chapter 1\nHello.');
  });
});
