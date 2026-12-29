import { BadGatewayException, GatewayTimeoutException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '../config/env.schema.js';
import { detectImageFormatFromBytes } from './gemini-image.service.js';

export interface CloudflareImageRequest {
  prompt: string;
  userId: string;
  bookId: string;
  feature: 'VISUAL_SCENE' | 'VISUAL_CHARACTER_REF';
  metadata?: Record<string, unknown>;
}

export interface CloudflareImageResult {
  imageBuffer: Buffer;
  mimeType: string;
  extension: 'png' | 'jpg' | 'webp';
  modelUsed: string;
  textResponse: string | null;
  latencyMs: number;
}

export class CloudflareImageError extends Error {
  constructor(
    message: string,
    public readonly kind: 'transient' | 'auth' | 'quota' | 'invalid' | 'safety' | 'response',
  ) { super(message); this.name = 'CloudflareImageError'; }
}

function findBase64(value: unknown): string | null {
  if (typeof value === 'string' && value.length > 100) return value;
  if (!value || typeof value !== 'object') return null;
  for (const [key, child] of Object.entries(value)) {
    if (['image', 'data', 'bytes', 'base64'].includes(key.toLowerCase()) && typeof child === 'string') return child;
    const nested = findBase64(child);
    if (nested) return nested;
  }
  return null;
}

@Injectable()
export class CloudflareImageService {
  private readonly logger = new Logger(CloudflareImageService.name);
  constructor(private readonly config: ConfigService<EnvConfig, true>) {}

  isConfigured(): boolean {
    return Boolean(this.config.get('CLOUDFLARE_ACCOUNT_ID', { infer: true })?.trim() && this.config.get('CLOUDFLARE_API_TOKEN', { infer: true })?.trim());
  }

  getConfiguredModel(): string { return this.config.get('CLOUDFLARE_IMAGE_MODEL', { infer: true }); }

  private async waitBeforeRetry(response: Response | null, attempt: number): Promise<void> {
    const retryAfter = response?.headers.get('retry-after');
    const retrySeconds = retryAfter && /^\d+(?:\.\d+)?$/.test(retryAfter.trim())
      ? Number(retryAfter.trim())
      : null;
    const delayMs = retrySeconds !== null
      ? Math.min(retrySeconds * 1000, 5000)
      : Math.min(250 * 2 ** attempt + Math.floor(Math.random() * 150), 5000);
    this.logger.warn(JSON.stringify({ operation: 'cloudflare_image_retry', attempt: attempt + 1, delayMs }));
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  async generateImage(request: CloudflareImageRequest): Promise<CloudflareImageResult> {
    if (!this.isConfigured()) throw new ServiceUnavailableException({ code: 'CLOUDFLARE_NOT_CONFIGURED', message: 'Cloudflare Workers AI is not configured.' });
    const account = (this.config.get('CLOUDFLARE_ACCOUNT_ID', { infer: true }) ?? '').trim();
    const token = (this.config.get('CLOUDFLARE_API_TOKEN', { infer: true }) ?? '').trim();
    const model = this.getConfiguredModel();
    const startedAt = Date.now();
    this.logger.log(JSON.stringify({ operation: 'cloudflare_image_request', feature: request.feature, model }));
    try {
      let response: Response | null = null;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/${encodeURIComponent(model)}`, {
            method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: request.prompt }), signal: AbortSignal.timeout(90_000),
          });
        } catch (error) {
          const retryable = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError' || (error as { code?: string }).code === 'ETIMEDOUT');
          if (!retryable || attempt === 2) throw error;
          await this.waitBeforeRetry(null, attempt);
          continue;
        }
        if (response.status < 500 || attempt === 2) break;
        await this.waitBeforeRetry(response, attempt);
      }
      if (!response) throw new CloudflareImageError('Cloudflare returned no response.', 'transient');
      const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
      this.logger.log(JSON.stringify({ operation: 'cloudflare_image_response', status: response.status, contentType }));
      const raw = Buffer.from(await response.arrayBuffer());
      if (!response.ok) {
        const text = raw.toString('utf8').slice(0, 500);
        const kind = response.status === 401 || response.status === 403 ? 'auth' : response.status === 402 || response.status === 429 ? 'quota' : response.status >= 500 ? 'transient' : 'invalid';
        throw new CloudflareImageError(`Cloudflare Workers AI request failed (${response.status}): ${text}`, kind);
      }
      let bytes = raw;
      let hint = contentType;
      if (!contentType.startsWith('image/')) {
        let parsed: unknown;
        try { parsed = JSON.parse(raw.toString('utf8')); } catch { throw new CloudflareImageError('Cloudflare returned an unreadable image response.', 'response'); }
        const encoded = findBase64(parsed);
        if (!encoded) throw new CloudflareImageError('Cloudflare response did not contain image bytes.', 'response');
        bytes = Buffer.from(encoded, 'base64');
        hint = 'image/png';
      }
      const format = detectImageFormatFromBytes(bytes, hint);
      if (!format) throw new CloudflareImageError('Cloudflare returned invalid image bytes.', 'response');
      this.logger.log(JSON.stringify({ operation: 'cloudflare_image_validated', format: format.extension, bytes: bytes.length, latencyMs: Date.now() - startedAt }));
      return { imageBuffer: bytes, mimeType: format.mimeType, extension: format.extension, modelUsed: model, textResponse: null, latencyMs: Date.now() - startedAt };
    } catch (error) {
      if (error instanceof CloudflareImageError) throw error;
      if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError' || (error as { code?: string }).code === 'ETIMEDOUT')) throw new CloudflareImageError(`Cloudflare Workers AI timed out after 90s.`, 'transient');
      this.logger.warn(JSON.stringify({ operation: 'cloudflare_image_request', code: error instanceof Error ? error.name : 'UNKNOWN', kind: 'transient' }));
      throw new CloudflareImageError('Unable to reach Cloudflare Workers AI.', 'transient');
    }
  }
}
