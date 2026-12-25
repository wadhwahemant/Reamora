import { ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '../config/env.schema.js';
import { StorageService } from './storage.service.js';

function makeConfig(overrides: Partial<EnvConfig> = {}): ConfigService<EnvConfig, true> {
  const values: EnvConfig = {
    NODE_ENV: 'test',
    PORT: 5000,
    WEB_URL: 'http://localhost:3000',
    SUPABASE_JWT_AUDIENCE: 'authenticated',
    R2_SIGNED_URL_TTL_SECONDS: 900,
    ...overrides,
  };
  return {
    get: (key: keyof EnvConfig) => values[key],
  } as unknown as ConfigService<EnvConfig, true>;
}

describe('StorageService', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const bookId = '22222222-2222-4222-8222-222222222222';

  it('builds sanitized user-scoped private R2 keys', () => {
    const service = new StorageService(makeConfig());
    const key = service.buildBookPdfKey(userId, bookId, '../My Book (v1).pdf');
    expect(key).toBe(`private/users/${userId}/books/${bookId}/My-Book-v1-.pdf`);
  });

  it('rejects cross-user keys and path traversal', () => {
    const service = new StorageService(makeConfig());
    expect(() =>
      service.assertUserOwnsStorageKey(userId, 'private/users/other-user/books/b/file.pdf'),
    ).toThrow(ForbiddenException);
    expect(() =>
      service.assertUserOwnsStorageKey(userId, `private/users/${userId}/../other/file.pdf`),
    ).toThrow(ForbiddenException);
    expect(() =>
      service.assertUserOwnsStorageKey(userId, `private/users/${userId}/books/${bookId}/book.pdf`),
    ).not.toThrow();
  });

  it('signs upload and download URLs when R2 credentials are configured', async () => {
    const service = new StorageService(
      makeConfig({
        R2_ACCOUNT_ID: 'acc-test',
        R2_ACCESS_KEY_ID: 'key-test',
        R2_SECRET_ACCESS_KEY: 'secret-test',
        R2_BUCKET_NAME: 'reamora-private',
      }),
    );

    const key = service.buildBookPdfKey(userId, bookId, 'sample.pdf');
    const upload = await service.createSignedUploadUrl({
      key,
      contentType: 'application/pdf',
    });
    expect(upload.storageKey).toBe(key);
    expect(upload.uploadUrl).toContain('https://reamora-private.acc-test.r2.cloudflarestorage.com');
    expect(upload.uploadUrl).toContain('X-Amz-Signature=');

    const download = await service.createSignedDownloadUrl({ key });
    expect(download.storageKey).toBe(key);
    expect(download.downloadUrl).toContain('https://reamora-private.acc-test.r2.cloudflarestorage.com');
    expect(download.downloadUrl).toContain('X-Amz-Signature=');

    service.onModuleDestroy();
  });

  it('throws 503 when R2 credentials are missing', async () => {
    const service = new StorageService(makeConfig());
    await expect(
      service.createSignedUploadUrl({
        key: `private/users/${userId}/books/${bookId}/sample.pdf`,
        contentType: 'application/pdf',
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
