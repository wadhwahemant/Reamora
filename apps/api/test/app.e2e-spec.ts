import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SignJWT } from 'jose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { DocumentAiService } from './../src/doc-ai/doc-ai.module.js';
import { DEFAULT_NARRATOR_ID } from './../src/narrators/narrators.seed.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { BulbulService } from './../src/sarvam/bulbul/bulbul.service.js';
import { DictateService } from './../src/sarvam/dictate/dictate.service.js';
import { SarvamEmbeddingsService } from './../src/sarvam/embeddings/sarvam-embeddings.service.js';
import { SarvamLlmService } from './../src/sarvam/llm/sarvam-llm.service.js';
import { SarvamPrismService } from './../src/sarvam/prism/sarvam-prism.service.js';
import { SaarasService } from './../src/sarvam/saaras/saaras.service.js';
import { SarvamHttpService } from './../src/sarvam/sarvam-http.service.js';
import { SarvamTranslateService } from './../src/sarvam/translate/sarvam-translate.service.js';
import { StorageService } from './../src/storage/storage.service.js';

describe('Reamora API (e2e)', () => {
  const jwtSecret = 'test-e2e-supabase-jwt-secret-32-chars!!';
  const userId = '11111111-1111-4111-8111-111111111111';
  const bookId = '22222222-2222-4222-8222-222222222222';
  const audioId = '33333333-3333-4333-8333-333333333333';
  const segmentId = '66666666-6666-4666-8666-666666666666';
  const conversationId = '77777777-7777-4777-8777-777777777777';
  const userMessageId = '88888888-8888-4888-8888-888888888888';
  const assistantMessageId = '99999999-9999-4999-8999-999999999999';
  const translationId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const now = new Date('2026-12-25T18:00:00.000Z');

  let app: INestApplication<App>;
  let authToken: string;
  let tempECollectionDir: string;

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

  const mockNarratorRow = {
    id: DEFAULT_NARRATOR_ID,
    name: 'Aarohi Sharma',
    description: 'Warm, expressive storyteller',
    provider: 'SARVAM',
    providerVoiceId: 'simran_en_customer',
    language: 'en-IN',
    genderLabel: 'Female',
    previewAudioKey: null as string | null,
    isActive: true,
    createdAt: now,
  };

  const mockSegmentRow = {
    id: segmentId,
    bookId,
    chapterId: null,
    pageId: null,
    segmentIndex: 0,
    text: 'Once when I was six years old I saw a magnificent picture.',
    wordCount: 11,
    characterCount: 58,
    startOffset: null,
    endOffset: null,
    createdAt: now,
    chapter: { title: 'Chapter 1' },
    page: { pageNumber: 1 },
  };

  const mockAudioSegmentRow = {
    id: audioId,
    bookId,
    chapterId: null,
    textSegmentId: segmentId,
    narratorId: DEFAULT_NARRATOR_ID,
    provider: 'SARVAM',
    model: 'bulbul:v4-flash',
    audioStorageKey: `private/users/${userId}/audio/${bookId}/${audioId}.mp3`,
    durationSeconds: null,
    characterCount: 58,
    generationStatus: 'COMPLETED' as const,
    errorMessage: null,
    createdAt: now,
  };

  const mockConversationRow = {
    id: conversationId,
    userId,
    bookId,
    title: 'Story Companion',
    companionMode: 'BALANCED' as const,
    spoilerPermission: false,
    createdAt: now,
    updatedAt: now,
  };

  const mockTranslationRow = {
    id: translationId,
    textSegmentId: segmentId,
    sourceLanguage: 'en-IN',
    targetLanguage: 'hi-IN',
    translatedText: 'जब मैं छह साल का था तब मैंने एक शानदार तस्वीर देखी।',
    provider: 'SARVAM',
    model: 'mayura:v1',
    createdAt: now,
    textSegment: {
      bookId,
      text: mockSegmentRow.text,
    },
  };

    const sessionStore = new Map<string, Record<string, unknown>>();
    const oauthTxStore = new Map<string, Record<string, unknown>>();

    const mockPrisma = {
    isDatabaseConfigured: vi.fn().mockReturnValue(true),
    ensureConfigured: vi.fn(),
    authIdentity: {
      upsert: vi.fn().mockResolvedValue({}),
      findUnique: vi.fn().mockResolvedValue(null),
    },
    authSession: {
      create: vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
        const id = crypto.randomUUID();
        const row = {
          id,
          ...data,
          previousTokenHash: null,
          previousTokenGraceUntil: null,
          revokedAt: null,
          createdAt: new Date(),
        };
        sessionStore.set(id, row);
        return { id, expiresAt: data.expiresAt };
      }),
      findFirst: vi.fn().mockImplementation(async ({ where }: { where: { OR?: Array<{ tokenHash?: string; previousTokenHash?: string }> } }) => {
        const hashes = (where.OR ?? []).flatMap((o) => [o.tokenHash, o.previousTokenHash].filter(Boolean));
        for (const row of sessionStore.values()) {
          if (hashes.includes(row.tokenHash as string) || hashes.includes(row.previousTokenHash as string)) {
            return {
              ...row,
              user: {
                id: userId,
                email: 'aryan@reamora.app',
                displayName: 'Aryan',
                avatarUrl: null,
                role: 'USER',
                emailVerified: true,
                authProvider: 'google',
                lastLoginAt: now,
              },
            };
          }
        }
        return null;
      }),
      update: vi.fn().mockImplementation(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const existing = sessionStore.get(where.id);
        if (existing) {
          Object.assign(existing, data);
        }
        return existing ?? data;
      }),
      updateMany: vi.fn().mockImplementation(async ({ where, data }: { where: { userId?: string; OR?: Array<{ tokenHash?: string; previousTokenHash?: string }> }; data: Record<string, unknown> }) => {
        let count = 0;
        for (const row of sessionStore.values()) {
          if (where.userId && row.userId === where.userId && !row.revokedAt) {
            Object.assign(row, data);
            count += 1;
          } else if (where.OR) {
            const hashes = where.OR.flatMap((o) => [o.tokenHash, o.previousTokenHash].filter(Boolean));
            if (hashes.includes(row.tokenHash as string) || hashes.includes(row.previousTokenHash as string)) {
              Object.assign(row, data);
              count += 1;
            }
          }
        }
        return { count };
      }),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    oAuthTransaction: {
      create: vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
        oauthTxStore.set(data.id as string, { ...data, consumedAt: null });
        return data;
      }),
      updateMany: vi.fn().mockImplementation(async ({ where, data }: { where: { id?: string; stateHash?: string }; data: Record<string, unknown> }) => {
        let count = 0;
        for (const tx of oauthTxStore.values()) {
          if ((!where.id || tx.id === where.id) && (!where.stateHash || tx.stateHash === where.stateHash) && !tx.consumedAt) {
            Object.assign(tx, data);
            count += 1;
          }
        }
        return { count };
      }),
      findFirst: vi.fn().mockResolvedValue(null),
    },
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
      findFirst: vi.fn().mockResolvedValue({
        id: userId,
        email: 'aryan@reamora.app',
        displayName: 'Aryan',
        avatarUrl: null,
        googleId: null,
      }),
    },
    userPreference: {
      upsert: vi.fn().mockResolvedValue(mockPrefsRow),
      findUnique: vi.fn().mockResolvedValue(mockPrefsRow),
    },
    narrator: {
      upsert: vi.fn().mockResolvedValue(mockNarratorRow),
      findMany: vi.fn().mockResolvedValue([mockNarratorRow]),
      findUnique: vi.fn().mockResolvedValue(mockNarratorRow),
      update: vi.fn().mockImplementation(async ({ data }: { data: { previewAudioKey?: string } }) => ({
        ...mockNarratorRow,
        ...data,
      })),
    },
    userNarrator: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn().mockResolvedValue({ isFavourite: true }),
    },
    book: {
      findMany: vi.fn().mockResolvedValue([mockBookRow]),
      count: vi.fn().mockResolvedValue(1),
      create: vi.fn().mockResolvedValue(mockBookRow),
      findFirst: vi.fn().mockResolvedValue(mockBookRow),
      update: vi.fn().mockResolvedValue({ ...mockBookRow, isDeleted: true }),
    },
    textSegment: {
      findFirst: vi.fn().mockResolvedValue(mockSegmentRow),
      findMany: vi.fn().mockResolvedValue([mockSegmentRow]),
      count: vi.fn().mockResolvedValue(5),
      upsert: vi.fn().mockResolvedValue(mockSegmentRow),
    },
    audioSegment: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi.fn().mockResolvedValue(mockAudioSegmentRow),
      upsert: vi.fn().mockResolvedValue({ ...mockAudioSegmentRow, audioStorageKey: null, generationStatus: 'GENERATING' }),
      update: vi.fn().mockResolvedValue(mockAudioSegmentRow),
    },
    bookEmbedding: {
      count: vi.fn().mockResolvedValue(5),
    },
    conversation: {
      create: vi.fn().mockResolvedValue(mockConversationRow),
      findMany: vi.fn().mockResolvedValue([mockConversationRow]),
      findFirst: vi.fn().mockResolvedValue(mockConversationRow),
      update: vi.fn().mockResolvedValue(mockConversationRow),
      delete: vi.fn().mockResolvedValue(mockConversationRow),
    },
    message: {
      create: vi
        .fn()
        .mockImplementation(async ({ data }: { data: { role: 'USER' | 'ASSISTANT'; content: string; inputType?: 'TEXT' | 'VOICE' } }) => ({
          id: data.role === 'USER' ? userMessageId : assistantMessageId,
          conversationId,
          role: data.role,
          content: data.content,
          inputType: data.inputType ?? 'TEXT',
          audioStorageKey: null,
          modelProvider: data.role === 'ASSISTANT' ? 'SARVAM' : null,
          modelName: data.role === 'ASSISTANT' ? 'sarvam-105b' : null,
          tokenUsage: data.role === 'ASSISTANT' ? 42 : null,
          createdAt: now,
        })),
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue({
        id: assistantMessageId,
        audioStorageKey: `private/users/${userId}/audio/${bookId}/companion-${assistantMessageId}.mp3`,
      }),
      update: vi.fn().mockResolvedValue({
        id: assistantMessageId,
        conversationId,
        role: 'ASSISTANT',
        content: 'The narrator recalls drawing a boa constrictor.',
        inputType: 'TEXT',
        audioStorageKey: `private/users/${userId}/audio/${bookId}/companion-${assistantMessageId}.mp3`,
        modelProvider: 'SARVAM',
        modelName: 'sarvam-105b',
        tokenUsage: 42,
        createdAt: now,
      }),
    },
    companionContext: {
      createMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    translation: {
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn().mockResolvedValue(mockTranslationRow),
      findFirst: vi.fn().mockResolvedValue(mockTranslationRow),
      findMany: vi.fn().mockResolvedValue([mockTranslationRow]),
    },
    $queryRaw: vi.fn().mockResolvedValue([
      {
        text_segment_id: segmentId,
        segment_index: 0,
        page_number: 1,
        chapter_title: 'Chapter 1',
        text: mockSegmentRow.text,
        similarity: 0.92,
      },
    ]),
    $executeRaw: vi.fn().mockResolvedValue(1),
    processingJob: {
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    readingProgress: {
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn().mockResolvedValue(mockProgressRow),
    },
    voiceConversationAccess: {
      findFirst: vi.fn().mockResolvedValue({
        id: 'a1110000-0000-4000-8000-000000000001',
        email: 'aryan@reamora.app',
        userId,
        accessRole: 'DEVELOPER',
        planCode: 'DEV_TEAM',
        status: 'ACTIVE',
        expiresAt: null,
      }),
      update: vi.fn().mockResolvedValue({}),
      upsert: vi.fn().mockResolvedValue({}),
    },
    voiceConversationSession: {
      create: vi.fn().mockResolvedValue({
        id: '77777777-7777-4777-8777-777777777777',
        userId,
        bookId,
        openingSummary: 'Started live session around Chapter 1.',
        languageCode: 'en-IN',
        spoilerPermission: false,
        turnCount: 0,
        createdAt: now,
      }),
      findFirst: vi.fn().mockResolvedValue({
        id: '77777777-7777-4777-8777-777777777777',
        userId,
        bookId,
        openingSummary: 'Started live session around Chapter 1.',
        spoilerPermission: false,
        book: { id: bookId, title: mockBookRow.title, author: mockBookRow.author, language: 'en-IN' },
      }),
      update: vi.fn().mockResolvedValue({
        id: '77777777-7777-4777-8777-777777777777',
        turnCount: 1,
      }),
    },
    $transaction: vi.fn(async (input: unknown) => {
      if (Array.isArray(input)) {
        return Promise.all(input);
      }
      return input;
    }),
  };

  const mockStorage = {
    getProviderName: vi.fn().mockReturnValue('supabase-storage'),
    isConfigured: vi.fn().mockReturnValue(true),
    buildBookPdfKey: vi.fn(
      (uId: string, bId: string, fileName: string) => `private/users/${uId}/books/${bId}/${fileName}`,
    ),
    assertUserOwnsStorageKey: vi.fn((uId: string, key: string) => {
      if (!key.startsWith(`private/users/${uId}/`)) {
        throw new Error('Forbidden storage key');
      }
    }),
    uploadBookPdf: vi.fn(async ({ userId: uId, bookId: bId, fileName }: { userId: string; bookId: string; fileName: string }) => ({
      storageKey: `private/users/${uId}/books/${bId}/${fileName}`,
      fullPath: `reamora-storage/private/users/${uId}/books/${bId}/${fileName}`,
      provider: 'supabase-storage',
    })),
    uploadAudioFile: vi.fn(
      async ({ userId: uId, bookId: bId, audioId: aId }: { userId: string; bookId: string; audioId: string }) => ({
        storageKey: `private/users/${uId}/audio/${bId}/${aId}.mp3`,
        fullPath: `reamora-storage/private/users/${uId}/audio/${bId}/${aId}.mp3`,
        provider: 'supabase-storage',
      }),
    ),
    uploadObject: vi.fn(async ({ key }: { key: string }) => ({
      storageKey: key,
      fullPath: `reamora-storage/${key}`,
      provider: 'supabase-storage',
    })),
    createSignedUploadUrl: vi.fn(async ({ key }: { key: string }) => ({
      uploadUrl: `https://example.supabase.co/storage/v1/object/upload/sign/reamora-storage/${key}`,
      storageKey: key,
      token: 'signed-upload-token',
      expiresAt: '2026-12-26T00:00:00.000Z',
    })),
    createSignedDownloadUrl: vi.fn(async ({ key }: { key: string }) => ({
      downloadUrl: `https://example.supabase.co/storage/v1/object/sign/reamora-storage/${key}`,
      storageKey: key,
      expiresAt: '2026-12-26T00:00:00.000Z',
    })),
    streamOwnedObject: vi.fn(async (_uId: string, key: string) => ({
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(key.endsWith('.mp3') ? 'ID3-MOCK' : '%PDF-1.7'));
          controller.close();
        },
      }),
      contentType: key.endsWith('.mp3') ? 'audio/mpeg' : 'application/pdf',
      contentLength: 8,
    })),
    deleteObject: vi.fn().mockResolvedValue(undefined),
    deleteOwnedObjects: vi.fn().mockResolvedValue(undefined),
  };

  beforeAll(async () => {
    tempECollectionDir = await fs.mkdtemp(path.join(os.tmpdir(), 'reamora-e2e-ecollection-'));
    process.env.E_COLLECTION_DIR = tempECollectionDir;
    process.env.SUPABASE_JWT_SECRET = jwtSecret;
    process.env.SUPABASE_URL = '';
    process.env.GOOGLE_CLIENT_ID = 'e2e-google-client-id.apps.googleusercontent.com';
    process.env.GOOGLE_CLIENT_SECRET = 'e2e-google-client-secret';
    process.env.GOOGLE_CALLBACK_URL = 'http://localhost:5000/api/v1/auth/google/callback';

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
      .overrideProvider(SarvamHttpService)
      .useValue({
        isConfigured: vi.fn().mockReturnValue(true),
        isVoiceAgentConfigured: vi.fn().mockReturnValue(false),
        getVoiceAgentBaseUrl: vi.fn().mockReturnValue('https://apps.sarvam.ai/api'),
        recordAiLog: vi.fn().mockResolvedValue(undefined),
      })
      .overrideProvider(BulbulService)
      .useValue({
        synthesizeSpeech: vi.fn().mockResolvedValue({
          audioBuffer: Buffer.from('ID3-E2E-MP3'),
          contentType: 'audio/mpeg',
          model: 'bulbul:v4-flash',
          speaker: 'simran_en_customer',
          languageCode: 'en-IN',
          characterCount: 58,
          latencyMs: 50,
        }),
      })
      .overrideProvider(SarvamEmbeddingsService)
      .useValue({
        getDefaultModel: vi.fn().mockReturnValue('embeddinggemma-2'),
        embedQuery: vi.fn().mockResolvedValue({
          embedding: Array.from({ length: 768 }, () => 0.02),
          model: 'embeddinggemma-2',
          latencyMs: 25,
        }),
        generateEmbedding: vi.fn().mockResolvedValue({
          embedding: Array.from({ length: 768 }, () => 0.02),
          model: 'embeddinggemma-2',
          latencyMs: 25,
        }),
      })
      .overrideProvider(SarvamLlmService)
      .useValue({
        getDefaultModel: vi.fn().mockReturnValue('sarvam-105b'),
        generateCompletion: vi.fn().mockResolvedValue({
          content: 'The narrator recalls drawing a boa constrictor.',
          model: 'sarvam-105b',
          promptTokens: 20,
          completionTokens: 22,
          totalTokens: 42,
          latencyMs: 80,
        }),
        streamCompletion: vi.fn().mockResolvedValue({
          model: 'sarvam-105b',
          stream: (async function* () {
            yield 'The narrator ';
            yield 'recalls a picture.';
          })(),
        }),
      })
      .overrideProvider(SaarasService)
      .useValue({
        transcribeAudio: vi.fn().mockResolvedValue({
          transcript: 'Who drew the elephant inside the boa constrictor?',
          languageCode: 'en-IN',
          languageProbability: 0.99,
          mode: 'transcribe',
          model: 'saaras:v4',
          requestId: 'req-stt-1',
          latencyMs: 40,
        }),
      })
      .overrideProvider(DictateService)
      .useValue({
        dictateAudio: vi.fn().mockResolvedValue({
          transcript: 'note remember the sheep drawing',
          text: 'Note: Remember the sheep drawing.',
          languageCode: 'en-IN',
          model: 'saaras:v3',
          requestId: 'req-dict-1',
          latencyMs: 35,
        }),
      })
      .overrideProvider(SarvamTranslateService)
      .useValue({
        getDefaultModel: vi.fn().mockReturnValue('mayura:v1'),
        translateText: vi.fn().mockResolvedValue({
          translatedText: 'जब मैं छह साल का था तब मैंने एक शानदार तस्वीर देखी।',
          sourceLanguageCode: 'en-IN',
          targetLanguageCode: 'hi-IN',
          model: 'mayura:v1',
          latencyMs: 45,
        }),
      })
      .overrideProvider(SarvamPrismService)
      .useValue({
        classifyOrScore: vi.fn().mockResolvedValue({
          rawOutput: '{"genre":"Fiction","themes":["childhood"],"tone":"whimsical","confidence":0.95}',
          parsedJson: { genre: 'Fiction', themes: ['childhood'], tone: 'whimsical', confidence: 0.95 },
          model: 'sarvam-prism',
          latencyMs: 45,
        }),
      })
      .overrideProvider(DocumentAiService)
      .useValue({
        submitBookForParsing: vi.fn().mockResolvedValue({
          jobId: 'e2e-docai-job-1',
          status: 'processing',
          bookId,
          language: 'en-IN',
        }),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    if (tempECollectionDir) {
      await fs.rm(tempECollectionDir, { recursive: true, force: true });
    }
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

  it('supports Google OAuth initiation, CSRF callback protection, server session cookies, CSRF mutations, logout revocation, and book isolation', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/auth/providers')
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data).toEqual({
          email: true,
          google: true,
        });
      });

    const initRes = await request(app.getHttpServer())
      .get('/api/v1/auth/google?next=/library')
      .expect(302);

    const location = initRes.headers['location'];
    expect(typeof location).toBe('string');
    expect(location).toContain('https://accounts.google.com/o/oauth2/v2/auth');
    expect(location).toContain('client_id=e2e-google-client-id.apps.googleusercontent.com');

    const setCookies = initRes.headers['set-cookie'] as unknown as string[];
    const stateCookie = setCookies.find((c) => c.startsWith('reamora_oauth_state='));
    expect(stateCookie).toBeTruthy();
    expect(stateCookie).toContain('HttpOnly');

    await request(app.getHttpServer())
      .get('/api/v1/auth/google/callback?code=fake&state=wrong-state')
      .set('Cookie', [stateCookie!])
      .expect(302)
      .expect((res) => {
        expect(res.headers['location']).toContain('/login?error=');
      });

    // Cancelled Google login redirects gracefully
    await request(app.getHttpServer())
      .get('/api/v1/auth/google/callback?error=access_denied')
      .expect(302)
      .expect((res) => {
        expect(res.headers['location']).toContain('/login?error=google_cancelled');
      });

    // Create real server-managed session and verify cookie auth, CSRF enforcement, and logout revocation
    const { SessionService } = await import('./../src/auth/session.service.js');
    const sessionService = app.get(SessionService);
    const serverSession = await sessionService.createSession({
      user: {
        id: userId,
        email: 'aryan@reamora.app',
        displayName: 'Aryan',
        avatarUrl: null,
        role: 'USER',
        emailVerified: true,
        authProvider: 'google',
      },
      authProvider: 'google',
    });

    const sidCookie = `reamora_sid=${serverSession.sessionToken}`;

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', [sidCookie])
      .expect(200);
    expect(meRes.body.data.id).toBe(userId);
    const csrfToken = meRes.headers['x-csrf-token'];
    expect(csrfToken).toBe(serverSession.csrfToken);

    // Cookie-authenticated POST without CSRF token is rejected (403)
    await request(app.getHttpServer())
      .post(`/api/v1/books/${bookId}/progress`)
      .set('Cookie', [sidCookie])
      .send({ pageNumber: 2, audioOffsetSeconds: 10, progressPercentage: 25 })
      .expect(403)
      .expect((res) => {
        expect(res.body.error.code).toBe('CSRF_TOKEN_INVALID');
      });

    // Cookie-authenticated POST with valid CSRF token + allowed Origin succeeds
    await request(app.getHttpServer())
      .post(`/api/v1/books/${bookId}/progress`)
      .set('Origin', 'http://localhost:3000')
      .set('Cookie', [sidCookie])
      .set('X-CSRF-Token', csrfToken)
      .send({ pageNumber: 2, audioOffsetSeconds: 10, progressPercentage: 25 })
      .expect(200);

    // Other user cannot access user A's book by swapping book ID
    const otherUserToken = await new SignJWT({
      email: 'attacker@reamora.app',
      user_metadata: { full_name: 'Other User' },
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('99999999-9999-4999-8999-999999999999')
      .setAudience('authenticated')
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(jwtSecret));

    mockPrisma.book.findFirst.mockResolvedValueOnce(null);
    await request(app.getHttpServer())
      .get(`/api/v1/books/${bookId}`)
      .set('Authorization', `Bearer ${otherUserToken}`)
      .expect(404);

    // Logout with valid CSRF revokes the server session immediately
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Cookie', [sidCookie])
      .set('X-CSRF-Token', csrfToken)
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data).toEqual({ signedOut: true });
        const cleared = res.headers['set-cookie'] as unknown as string[];
        expect(cleared.some((c) => c.startsWith('reamora_sid=;'))).toBe(true);
      });

    // Replaying the revoked session cookie fails with 401
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', [sidCookie])
      .expect(401)
      .expect((res) => {
        expect(res.body.error.code).toBe('SESSION_REVOKED');
      });

    // Anonymous logout remains idempotent
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .expect(200);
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

  it('handles Supabase Storage upload, signed URLs, streaming, and DELETE /api/v1/books', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/books/upload-url')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ fileName: 'prince.pdf', fileSize: 4096 })
      .expect(201)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.uploadUrl).toContain('reamora-storage');
        expect(res.body.data.storageKey).toContain(`private/users/${userId}/books/`);
      });

    await request(app.getHttpServer())
      .post('/api/v1/books/upload')
      .set('Authorization', `Bearer ${authToken}`)
      .attach('file', Buffer.from('%PDF-1.7\nMock PDF content'), {
        filename: 'prince.pdf',
        contentType: 'application/pdf',
      })
      .field('title', 'The Little Prince')
      .expect(201)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.id).toBe(bookId);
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
        expect(res.body.data.downloadUrl).toContain('reamora-storage');
      });

    await request(app.getHttpServer())
      .get(`/api/v1/books/${bookId}/stream`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect('Content-Type', /application\/pdf/);

    await request(app.getHttpServer())
      .get(`/api/v1/books/${bookId}/audio/${audioId}/stream`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect('Content-Type', /audio\/mpeg/);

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

  it('Narrators, Bulbul narration generation + cache, and AudioModule signed/streaming endpoints', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/narrators')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data[0].id).toBe(DEFAULT_NARRATOR_ID);
      });

    await request(app.getHttpServer())
      .post(`/api/v1/narrators/${DEFAULT_NARRATOR_ID}/preview`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({})
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.cached).toBe(false);
      });

    await request(app.getHttpServer())
      .post(`/api/v1/books/${bookId}/narration`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ textSegmentId: segmentId })
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.cached).toBe(false);
        expect(res.body.data.generationStatus).toBe('COMPLETED');
        expect(res.body.data.audioUrl).toContain('reamora-storage');
      });

    await request(app.getHttpServer())
      .get(`/api/v1/audio/${audioId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.audioUrl).toContain('reamora-storage');
      });

    await request(app.getHttpServer())
      .get(`/api/v1/audio/${audioId}/status`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.data.generationStatus).toBe('COMPLETED');
        expect(res.body.data.hasAudio).toBe(true);
      });

    await request(app.getHttpServer())
      .get(`/api/v1/audio/${audioId}/stream`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect('Content-Type', /audio\/mpeg/);
  });

  it('Story Companion RAG, SSE stream, and spoiler-safe SearchModule endpoints', async () => {
    await request(app.getHttpServer())
      .post(`/api/v1/books/${bookId}/conversations`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ title: 'Book Discussion', companionMode: 'BALANCED' })
      .expect(201)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.id).toBe(conversationId);
      });

    await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        content: 'What was the drawing about?',
        responseMode: 'TEXT',
      })
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.assistantMessage.content).toContain('boa constrictor');
        expect(res.body.data.spoilerShield.active).toBe(true);
      });

    await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/messages/stream`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        content: 'Remind me what happened?',
        responseMode: 'TEXT',
      })
      .expect(200)
      .expect('Content-Type', /text\/event-stream/)
      .expect((res) => {
        expect(res.text).toContain('event: meta');
        expect(res.text).toContain('event: token');
        expect(res.text).toContain('event: done');
      });

    await request(app.getHttpServer())
      .get(`/api/v1/books/${bookId}/search?q=picture`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.spoilerShield.active).toBe(true);
        expect(res.body.data.results).toHaveLength(1);
      });
  });

  it('Extended Sarvam AI endpoints: Saaras STT, Dictate, Mayura Translate, Prism, and Voice Agents', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/speech/transcribe')
      .attach('file', Buffer.from('RIFF-MOCK-WAV'), {
        filename: 'query.wav',
        contentType: 'audio/wav',
      })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/speech/transcribe')
      .set('Authorization', `Bearer ${authToken}`)
      .attach('file', Buffer.alloc(0), {
        filename: 'empty.wav',
        contentType: 'audio/wav',
      })
      .expect(400)
      .expect((res) => {
        expect(res.body.success).toBe(false);
        expect(res.body.error.code).toBe('EMPTY_AUDIO_FILE');
      });

    await request(app.getHttpServer())
      .post('/api/v1/speech/transcribe')
      .set('Authorization', `Bearer ${authToken}`)
      .attach('file', Buffer.from('not audio content'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      })
      .expect(415)
      .expect((res) => {
        expect(res.body.success).toBe(false);
        expect(res.body.error.code).toBe('UNSUPPORTED_AUDIO_FORMAT');
      });

    let transcribedText = '';
    await request(app.getHttpServer())
      .post('/api/v1/speech/transcribe')
      .set('Authorization', `Bearer ${authToken}`)
      .attach('file', Buffer.from('RIFF-MOCK-WAV'), {
        filename: 'query.wav',
        contentType: 'audio/wav',
      })
      .field('mode', 'transcribe')
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.transcript).toBe(
          'Who drew the elephant inside the boa constrictor?',
        );
        expect(res.body.data.language_code).toBe('en-IN');
        expect(res.body.data.model).toBe('saaras:v4');
        transcribedText = res.body.data.transcript as string;
      });

    // Feed transcribed speech directly into the existing Story Companion endpoint
    await request(app.getHttpServer())
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        content: transcribedText,
        inputType: 'VOICE',
        responseMode: 'TEXT',
      })
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.userMessage.inputType).toBe('VOICE');
        expect(res.body.data.assistantMessage.content).toContain('boa constrictor');
      });

    await request(app.getHttpServer())
      .post('/api/v1/voice/transcribe')
      .set('Authorization', `Bearer ${authToken}`)
      .attach('file', Buffer.from('RIFF-MOCK-WAV'), {
        filename: 'query.wav',
        contentType: 'audio/wav',
      })
      .field('mode', 'transcribe')
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.model).toBe('saaras:v4');
      });

    await request(app.getHttpServer())
      .post('/api/v1/voice/dictate')
      .set('Authorization', `Bearer ${authToken}`)
      .attach('file', Buffer.from('RIFF-MOCK-WAV'), {
        filename: 'note.wav',
        contentType: 'audio/wav',
      })
      .field('languageCode', 'en-IN')
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.text).toContain('sheep');
      });

    await request(app.getHttpServer())
      .post(`/api/v1/books/${bookId}/translate`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        textSegmentId: segmentId,
        targetLanguage: 'hi-IN',
      })
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.originalText).toBe(mockSegmentRow.text);
        expect(res.body.data.model).toBe('mayura:v1');
      });

    await request(app.getHttpServer())
      .get(`/api/v1/translations/${translationId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.targetLanguage).toBe('hi-IN');
      });

    await request(app.getHttpServer())
      .post('/api/v1/ai/prism/classify')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        task: 'book_category',
        inputText: mockSegmentRow.text,
      })
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.parsedJson.genre).toBe('Fiction');
      });

    await request(app.getHttpServer())
      .get('/api/v1/ai/voice-agents/status')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.capabilities).toContain('sarvam-kb');
      });

    await request(app.getHttpServer())
      .post('/api/v1/ai/voice-agents/context')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ bookId })
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.spoilerShield.active).toBe(true);
      });

    await request(app.getHttpServer())
      .get('/api/v1/speech/conversation/access')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.hasAccess).toBe(true);
        expect(res.body.data.plans.map((p: { priceInr: number }) => p.priceInr)).toEqual([
          200, 500, 2000,
        ]);
      });

    await request(app.getHttpServer())
      .post('/api/v1/speech/conversation/start')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ bookId, spoilerPermission: false })
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.sessionId).toBe('77777777-7777-4777-8777-777777777777');
      });

    await request(app.getHttpServer())
      .post('/api/v1/speech/conversation/turn')
      .set('Authorization', `Bearer ${authToken}`)
      .attach('file', Buffer.from('RIFF-MOCK-WAV'), {
        filename: 'live.wav',
        contentType: 'audio/wav',
      })
      .field('sessionId', '77777777-7777-4777-8777-777777777777')
      .field('bookId', bookId)
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.transcript).toBe(
          'Who drew the elephant inside the boa constrictor?',
        );
        expect(res.body.data.replyText).toContain('boa constrictor');
        expect(res.body.data.audioBase64.length).toBeGreaterThan(0);
      });

    mockPrisma.voiceConversationAccess.findFirst.mockResolvedValueOnce(null);
    await request(app.getHttpServer())
      .post('/api/v1/speech/conversation/start')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ bookId, spoilerPermission: false })
      .expect(403)
      .expect((res) => {
        expect(res.body.success).toBe(false);
        expect(res.body.error.code).toBe('VOICE_CONVERSATION_PAYMENT_REQUIRED');
      });
  });

  it('supports E-Collection PDF folder upload, listing, streaming, and parsing', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/e-collection/upload')
      .set('Authorization', `Bearer ${authToken}`)
      .attach('file', Buffer.from('%PDF-1.7\ncollection test content'), {
        filename: 'downloaded_sample.pdf',
        contentType: 'application/pdf',
      })
      .expect(201)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.fileName).toBe('downloaded_sample.pdf');
        expect(res.body.data.isValidPdf).toBe(true);
      });

    await request(app.getHttpServer())
      .get('/api/v1/e-collection')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.totalCount).toBe(1);
        expect(res.body.data.items[0].fileName).toBe('downloaded_sample.pdf');
      });

    await request(app.getHttpServer())
      .get('/api/v1/e-collection/downloaded_sample.pdf/pdf')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)
      .expect('Content-Type', /application\/pdf/);

    await request(app.getHttpServer())
      .post('/api/v1/e-collection/downloaded_sample.pdf/parse')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ language: 'en-IN', forceReparse: true })
      .expect(200)
      .expect((res) => {
        expect(res.body.success).toBe(true);
        expect(res.body.data.jobId).toBe('e2e-docai-job-1');
        expect(res.body.data.fileName).toBe('downloaded_sample.pdf');
      });
  });
});
