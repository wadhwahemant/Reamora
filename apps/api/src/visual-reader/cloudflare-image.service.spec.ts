import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '../config/env.schema.js';
import { CloudflareImageError, CloudflareImageService } from './cloudflare-image.service.js';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(300)]);
const config = { get: vi.fn((key: string) => ({ CLOUDFLARE_ACCOUNT_ID: 'account', CLOUDFLARE_API_TOKEN: 'token', CLOUDFLARE_IMAGE_MODEL: '@cf/black-forest-labs/flux-1-schnell' })[key]) } as unknown as ConfigService<EnvConfig, true>;

describe('CloudflareImageService', () => {
  it('parses binary image responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(PNG, { status: 200, headers: { 'content-type': 'image/png' } })));
    const result = await new CloudflareImageService(config).generateImage({ prompt: 'x', userId: 'u', bookId: 'b', feature: 'VISUAL_SCENE' });
    expect(result.extension).toBe('png');
    expect(result.modelUsed).toBe('@cf/black-forest-labs/flux-1-schnell');
  });

  it('parses JSON base64 image responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ result: { image: PNG.toString('base64') } }), { status: 200, headers: { 'content-type': 'application/json' } })));
    const result = await new CloudflareImageService(config).generateImage({ prompt: 'x', userId: 'u', bookId: 'b', feature: 'VISUAL_SCENE' });
    expect(result.mimeType).toBe('image/png');
  });

  it('rejects invalid image bytes without making a fallback decision', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(Buffer.from('bad'), { status: 200, headers: { 'content-type': 'image/png' } })));
    await expect(new CloudflareImageService(config).generateImage({ prompt: 'x', userId: 'u', bookId: 'b', feature: 'VISUAL_SCENE' })).rejects.toMatchObject({ kind: 'response' });
  });

  it('classifies server failures as transient and auth failures as non-transient', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('down', { status: 503 })));
    await expect(new CloudflareImageService(config).generateImage({ prompt: 'x', userId: 'u', bookId: 'b', feature: 'VISUAL_SCENE' })).rejects.toMatchObject({ kind: 'transient' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('denied', { status: 403 })));
    await expect(new CloudflareImageService(config).generateImage({ prompt: 'x', userId: 'u', bookId: 'b', feature: 'VISUAL_SCENE' })).rejects.toMatchObject({ kind: 'auth' });
  });

  it('retries a transient upstream response once the provider recovers and never retries auth failures', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('busy', { status: 503, headers: { 'retry-after': '0' } }))
      .mockResolvedValueOnce(new Response(PNG, { status: 200, headers: { 'content-type': 'image/png' } }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(new CloudflareImageService(config).generateImage({ prompt: 'x', userId: 'u', bookId: 'b', feature: 'VISUAL_SCENE' })).resolves.toMatchObject({ extension: 'png' });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockClear();
    fetchMock.mockResolvedValue(new Response('denied', { status: 403 }));
    await expect(new CloudflareImageService(config).generateImage({ prompt: 'x', userId: 'u', bookId: 'b', feature: 'VISUAL_SCENE' })).rejects.toMatchObject({ kind: 'auth' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
