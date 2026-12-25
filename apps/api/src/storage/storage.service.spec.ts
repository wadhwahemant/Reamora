import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '../config/env.schema.js';
import { StorageService } from './storage.service.js';
import { SupabaseStorageProvider } from './supabase-storage.provider.js';

function makeConfig(overrides: Partial<EnvConfig> = {}): ConfigService<EnvConfig, true> {
  const values: EnvConfig = {
    NODE_ENV: 'test',
    PORT: 5000,
    WEB_URL: 'http://localhost:3000',
    SUPABASE_JWT_AUDIENCE: 'authenticated',
    SUPABASE_STORAGE_BUCKET: 'reamora-storage',
    STORAGE_SIGNED_URL_TTL_SECONDS: 900,
    ...overrides,
  };
  return {
    get: (key: keyof EnvConfig) => values[key],
  } as unknown as ConfigService<EnvConfig, true>;
}

describe('StorageService & SupabaseStorageProvider', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const bookId = '22222222-2222-4222-8222-222222222222';
  const audioId = '33333333-3333-4333-8333-333333333333';

  it('builds sanitized user-scoped private PDF and audio keys', () => {
    const provider = new SupabaseStorageProvider(makeConfig());
    const service = new StorageService(provider);

    expect(service.getProviderName()).toBe('supabase-storage');
    expect(service.buildBookPdfKey(userId, bookId, '../My Book (v1).pdf')).toBe(
      `private/users/${userId}/books/${bookId}/My-Book-v1-.pdf`,
    );
    expect(service.buildAudioKey(userId, bookId, audioId, '.MP3')).toBe(
      `private/users/${userId}/audio/${bookId}/${audioId}.mp3`,
    );
  });

  it('rejects cross-user keys and path traversal for read, stream, and delete', async () => {
    const provider = new SupabaseStorageProvider(makeConfig());
    const service = new StorageService(provider);

    expect(() =>
      service.assertUserOwnsStorageKey(userId, 'private/users/other-user/books/b/file.pdf'),
    ).toThrow(ForbiddenException);
    expect(() =>
      service.assertUserOwnsStorageKey(userId, `private/users/${userId}/../other/file.pdf`),
    ).toThrow(ForbiddenException);

    await expect(
      service.streamOwnedObject(userId, 'private/users/other-user/books/b/file.pdf'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.downloadOwnedObject(userId, 'private/users/other-user/audio/b/clip.mp3'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.deleteOwnedObjects(userId, [
        `private/users/${userId}/books/${bookId}/ok.pdf`,
        'private/users/other-user/books/b/stolen.pdf',
      ]),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('throws 503 when SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing', async () => {
    const provider = new SupabaseStorageProvider(makeConfig());
    const service = new StorageService(provider);

    expect(service.isConfigured()).toBe(false);
    await expect(
      service.createSignedUploadUrl({
        key: `private/users/${userId}/books/${bookId}/sample.pdf`,
        contentType: 'application/pdf',
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('creates signed URLs, uploads, streams, and deletes via Supabase Storage client', async () => {
    const provider = new SupabaseStorageProvider(
      makeConfig({
        SUPABASE_URL: 'https://example.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
      }),
    );

    const mockBucket = {
      upload: vi.fn().mockResolvedValue({
        data: {
          id: 'obj-1',
          path: `private/users/${userId}/books/${bookId}/sample.pdf`,
          fullPath: `reamora-storage/private/users/${userId}/books/${bookId}/sample.pdf`,
        },
        error: null,
      }),
      createSignedUploadUrl: vi.fn().mockResolvedValue({
        data: {
          signedUrl: `https://example.supabase.co/storage/v1/object/upload/sign/reamora-storage/private/users/${userId}/books/${bookId}/sample.pdf?token=abc`,
          path: `private/users/${userId}/books/${bookId}/sample.pdf`,
          token: 'abc',
        },
        error: null,
      }),
      createSignedUrl: vi.fn().mockResolvedValue({
        data: {
          signedUrl: `https://example.supabase.co/storage/v1/object/sign/reamora-storage/private/users/${userId}/books/${bookId}/sample.pdf?token=def`,
        },
        error: null,
      }),
      info: vi.fn().mockResolvedValue({
        data: { contentType: 'application/pdf', size: 9 },
        error: null,
      }),
      download: vi.fn().mockReturnValue({
        asStream: vi.fn().mockResolvedValue({
          data: new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode('%PDF-1.7\n'));
              controller.close();
            },
          }),
          error: null,
        }),
      }),
      remove: vi.fn().mockResolvedValue({ data: [], error: null }),
    };

    const storageFrom = vi.fn().mockReturnValue(mockBucket);
    (provider as unknown as { client: unknown }).client = {
      storage: { from: storageFrom },
    };

    const service = new StorageService(provider);
    expect(service.isConfigured()).toBe(true);

    const key = service.buildBookPdfKey(userId, bookId, 'sample.pdf');
    const uploaded = await service.uploadBookPdf({
      userId,
      bookId,
      fileName: 'sample.pdf',
      body: Buffer.from('%PDF-1.7\n'),
    });
    expect(storageFrom).toHaveBeenCalledWith('reamora-storage');
    expect(uploaded.provider).toBe('supabase-storage');

    const signedUpload = await service.createSignedUploadUrl({
      key,
      contentType: 'application/pdf',
    });
    expect(signedUpload.uploadUrl).toContain('reamora-storage');
    expect(signedUpload.token).toBe('abc');

    const signedDownload = await service.createSignedDownloadUrl({ key });
    expect(signedDownload.downloadUrl).toContain('reamora-storage');

    const streamed = await service.streamOwnedObject(userId, key);
    expect(streamed.contentType).toBe('application/pdf');
    expect(streamed.contentLength).toBe(9);

    await service.deleteOwnedObjects(userId, [key]);
    expect(mockBucket.remove).toHaveBeenCalledWith([key]);
  });
});
