import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SignJWT } from 'jose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { StorageService } from './../src/storage/storage.service.js';

describe('Reamora API (e2e)', () => {
  const jwtSecret = 'test-e2e-supabase-jwt-secret-32-chars!!';
  const userId = '11111111-1111-4111-8111-111111111111';
  const bookId = '22222222-2222-4222-8222-222222222222';
  const now = new Date('2026-12-25T18:00:00.000Z');

  let app: INestApplication<App>;
  let authToken: string;

  const mockBookRow = {
    id: bookId,
    userId,
    title: 'The Little Prince',
    author: 'Antoine de Saint-Exupery',
    description: null,
    isbn: null,
    publisher: null,
    language: 'en-IN',
    coverUrl: null,
    originalFileKey: `private/users/${userId}/books/${bookId}/prince.pdf`,
    fileName: 'prince.pdf',
    fileSize: BigInt(4096),
    totalPages: 12,
    processingStatus: 'UPLOADED',
    processingError: null,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
  };

  const mockPrefsRow = {
    id: '44444444-4444-4444-8444-444444444444',
    userId,
    narrationSpeed: '1.25',
    narratorId: null,
    companionPersonality: 'Friendly & Curious',
    companionMode: 'BALANCED',
    companionVoiceEnabled: true,
    spoilerMode: 'PREVENT',
    language: 'en-IN',
    theme: 'LIGHT',
    createdAt: now,
    updatedAt: now,
  };

  const mockProgressRow = {
    id: '55555555-5555-4555-8555-555555555555',
    userId,
    bookId,
    chapterId: null,
    textSegmentId: null,
    pageNumber: 3,
    audioOffsetSeconds: '18.5',
    progressPercentage: '42.0',
    lastListenedAt: now,
    completedAt: null,
    updatedAt: now,
  };

  const mockPrisma = {
    isDatabaseConfigured: vi.fn().mockReturnValue(true),
    ensureConfigured: vi.fn(),
    user: {
      upsert: vi.fn().mockResolvedValue({
        id: userId,
        email: 'aryan@reamora.app',
        displayName: 'Aryan',
        avatarUrl: null,
      }),
      findUnique: vi.fn().mockResolvedValue({
        id: userId,
        email: 'aryan@reamora.app',
        displayName: 'Aryan',
        avatarUrl: null,
      }),
    },
    userPreference: {
      upsert: vi.fn().mockResolvedValue(mockPrefsRow),
    },
    narrator: {
      findUnique: vi.fn(),
    },
    book: {
      findMany: vi.fn().mockResolvedValue([mockBookRow]),
      count: vi.fn().mockResolvedValue(1),
      create: vi.fn().mockResolvedValue(mockBookRow),
      findFirst: vi.fn().mockResolvedValue(mockBookRow),
      update: vi.fn().mockResolvedValue({ ...mockBookRow, isDeleted: true }),
    },
    audioSegment: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    processingJob: {
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    readingProgress: {
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn().mockResolvedValue(mockProgressRow),
    },
    $transaction: vi.fn(async (input: unknown) => {
      if (Array.isArray(input)) {
        return Promise.all(input);
      }
      return input;
    }),
  };

  const mockStorage = {
    isConfigured: vi.fn().mockReturnValue(true),
    buildBookPdfKey: vi.fn(
      (uId: string, bId: string, fileName: string) => `private/users/${uId}/books/${bId}/${fileName}`,
    ),
    assertUserOwnsStorageKey: vi.fn((uId: string, key: string) => {
      if (!key.startsWith(`private/users/${uId}/`)) {
        throw new Error('Forbidden storage key');
      }
    }),
    createSignedUploadUrl: vi.fn(async ({ key }: { key: string }) => ({
      uploadUrl: `https://r2.example.com/upload/${key}`,
      storageKey: key,
      expiresAt: '2026-12-26T00:00:00.000Z',
    })),
    createSignedDownloadUrl: vi.fn(async ({ key }: { key: string }) => ({
      downloadUrl: `https://r2.example.com/download/${key}`,
      storageKey: key,
      expiresAt: '2026-12-26T00:00:00.000Z',
    })),
    deleteObject: vi.fn().mockResolvedValue(undefined),
  };

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = jwtSecret;
    process.env.SUPABASE_URL = '';

    authToken = await new SignJWT({
      email: 'aryan@reamora.app',
      user_metadata: { full_name: 'Aryan' },
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setAudience('authenticated')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(jwtSecret));
  });

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .overrideProvider(StorageService)
      .useValue(mockStorage)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET / and GET /health stay public with CORS for http://localhost:3000', async () => {
    await request(app.getHttpServer()).get('/').expect(200).expect('Hello World!');

    await request(app.getHttpServer())
      .get('/health')
      .set('Origin', 'http://localhost:3000')
      .expect(200)
      .expect('Access-Control-Allow-Origin', 'http://localhost:3000')
      .expect((res) => {
        expect(res.body).toEqual({
          status: 'ok',
          service: 'reamora-api',
          databaseConfigured: true,
        });
      });
  });

  it('rejects unauthenticated requests to /api/v1/auth/me with 401 envelope', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .expect(401)
      .expect('WWW-Authenticate', 'Bearer')
      .expect((res) => {
        expect(res.body.success).toBe(false);
        expect(res.body.error.code).toBe('UNAUTHENTICATED');
      });
  });

  it('GET /api/v1/auth/me returns verified user profile', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data).toEqual({
          id: userId,
          email: 'aryan@reamora.app',
          displayName: 'Aryan',
          avatarUrl: null,
        });
      });
  });

  it('GET & PATCH /api/v1/users/preferences validate and persist preferences', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/users/preferences')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.narrationSpeed).toBe(1.25);
        expect(res.body.data.companionMode).toBe('BALANCED');
      });

    await request(app.getHttpServer())
      .patch('/api/v1/users/preferences')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ narrationSpeed: 1.5, spoilerMode: 'ALLOW' })
      .expect(200);

    await request(app.getHttpServer())
      .patch('/api/v1/users/preferences')
      .set('Authorization', `Bearer ${authToken}`)
      .send({})
      .expect(400)
      .expect((res) => {
        expect(res.body.success).toBe(false);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      });
  });

  it('handles signed upload/download URLs and GET/POST/DELETE /api/v1/books', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/books/upload-url')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ fileName: 'prince.pdf', fileSize: 4096 })
      .expect(201)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.uploadUrl).toContain('https://r2.example.com/upload/');
        expect(res.body.data.storageKey).toContain(`private/users/${userId}/books/`);
      });

    await request(app.getHttpServer())
      .post('/api/v1/books')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        id: bookId,
        title: 'The Little Prince',
        author: 'Antoine de Saint-Exupery',
        originalFileKey: `private/users/${userId}/books/${bookId}/prince.pdf`,
        fileName: 'prince.pdf',
        fileSize: 4096,
      })
      .expect(201)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.id).toBe(bookId);
        expect(res.body.data.fileSize).toBe(4096);
      });

    await request(app.getHttpServer())
      .get('/api/v1/books')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.books).toHaveLength(1);
        expect(res.body.data.pagination.total).toBe(1);
      });

    await request(app.getHttpServer())
      .get(`/api/v1/books/${bookId}/download-url`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.downloadUrl).toContain('https://r2.example.com/download/');
      });

    await request(app.getHttpServer())
      .delete(`/api/v1/books/${bookId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.data).toEqual({ id: bookId, deleted: true });
      });
  });

  it('GET & POST /api/v1/books/:bookId/progress validate and return listening progress', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/books/${bookId}/progress`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.progressPercentage).toBe(0);
      });

    await request(app.getHttpServer())
      .post(`/api/v1/books/${bookId}/progress`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        pageNumber: 3,
        audioOffsetSeconds: 18.5,
        progressPercentage: 42,
      })
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.pageNumber).toBe(3);
        expect(res.body.data.progressPercentage).toBe(42);
      });

    await request(app.getHttpServer())
      .post(`/api/v1/books/${bookId}/progress`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        pageNumber: 3,
        audioOffsetSeconds: 18.5,
        progressPercentage: 150,
      })
      .expect(400)
      .expect((res) => {
        expect(res.body.success).toBe(false);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      });
  });
});
