import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  ForbiddenException,
  Injectable,
  Logger,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '../config/env.schema.js';

export interface SignedUploadResult {
  uploadUrl: string;
  storageKey: string;
  expiresAt: string;
}

export interface SignedDownloadResult {
  downloadUrl: string;
  storageKey: string;
  expiresAt: string;
}

/**
 * Manages private Cloudflare R2 object keys and presigned upload/download URLs.
 */
@Injectable()
export class StorageService implements OnModuleDestroy {
  private readonly logger = new Logger(StorageService.name);
  private client: S3Client | null = null;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {}

  isConfigured(): boolean {
    const accountId = this.configService.get('R2_ACCOUNT_ID', { infer: true })?.trim();
    const endpoint = this.configService.get('R2_ENDPOINT', { infer: true })?.trim();
    const accessKeyId = this.configService.get('R2_ACCESS_KEY_ID', { infer: true })?.trim();
    const secretAccessKey = this.configService
      .get('R2_SECRET_ACCESS_KEY', { infer: true })
      ?.trim();
    const bucket = this.configService.get('R2_BUCKET_NAME', { infer: true })?.trim();

    return Boolean((accountId || endpoint) && accessKeyId && secretAccessKey && bucket);
  }

  private getClientAndBucket(): { client: S3Client; bucket: string; defaultTtl: number } {
    const accountId = this.configService.get('R2_ACCOUNT_ID', { infer: true })?.trim();
    const customEndpoint = this.configService.get('R2_ENDPOINT', { infer: true })?.trim();
    const accessKeyId = this.configService.get('R2_ACCESS_KEY_ID', { infer: true })?.trim();
    const secretAccessKey = this.configService
      .get('R2_SECRET_ACCESS_KEY', { infer: true })
      ?.trim();
    const bucket = this.configService.get('R2_BUCKET_NAME', { infer: true })?.trim();
    const defaultTtl = this.configService.get('R2_SIGNED_URL_TTL_SECONDS', { infer: true });

    if ((!accountId && !customEndpoint) || !accessKeyId || !secretAccessKey || !bucket) {
      throw new ServiceUnavailableException({
        code: 'STORAGE_NOT_CONFIGURED',
        message: 'Cloudflare R2 storage credentials are not configured.',
      });
    }

    if (!this.client) {
      const endpoint = customEndpoint || `https://${accountId}.r2.cloudflarestorage.com`;
      this.client = new S3Client({
        region: 'auto',
        endpoint,
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      });
    }

    return { client: this.client, bucket, defaultTtl };
  }

  /**
   * Builds a strictly user-scoped private R2 object key for an uploaded PDF.
   */
  buildBookPdfKey(userId: string, bookId: string, fileName: string): string {
    const baseName = fileName.trim().split(/[/\\]+/).pop() ?? '';
    const safeName = baseName
      .replace(/\.{2,}/g, '.')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^[.-]+|[.-]+$/g, '');

    return `private/users/${userId}/books/${bookId}/${safeName || 'book.pdf'}`;
  }

  /**
   * Ensures a caller-supplied storage key belongs strictly to the authenticated user.
   */
  assertUserOwnsStorageKey(userId: string, storageKey: string): void {
    const expectedPrefix = `private/users/${userId}/`;
    if (
      !storageKey ||
      storageKey.includes('..') ||
      storageKey.startsWith('/') ||
      !storageKey.startsWith(expectedPrefix)
    ) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_STORAGE_KEY',
        message: 'Storage key does not belong to the authenticated user.',
      });
    }
  }

  async createSignedUploadUrl(params: {
    key: string;
    contentType: string;
    expiresInSeconds?: number;
  }): Promise<SignedUploadResult> {
    const { client, bucket, defaultTtl } = this.getClientAndBucket();
    const ttl = params.expiresInSeconds ?? defaultTtl;

    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: params.key,
      ContentType: params.contentType,
    });

    const uploadUrl = await getSignedUrl(client, command, { expiresIn: ttl });
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();

    return {
      uploadUrl,
      storageKey: params.key,
      expiresAt,
    };
  }

  async createSignedDownloadUrl(params: {
    key: string;
    expiresInSeconds?: number;
  }): Promise<SignedDownloadResult> {
    const { client, bucket, defaultTtl } = this.getClientAndBucket();
    const ttl = params.expiresInSeconds ?? defaultTtl;

    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: params.key,
    });

    const downloadUrl = await getSignedUrl(client, command, { expiresIn: ttl });
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();

    return {
      downloadUrl,
      storageKey: params.key,
      expiresAt,
    };
  }

  async objectExists(key: string): Promise<boolean> {
    const { client, bucket } = this.getClientAndBucket();
    try {
      await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      return true;
    } catch {
      return false;
    }
  }

  async deleteObject(key: string): Promise<void> {
    if (!this.isConfigured()) {
      this.logger.warn(`R2 storage not configured; skipping object deletion for ${key}.`);
      return;
    }

    const { client, bucket } = this.getClientAndBucket();
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  }

  onModuleDestroy(): void {
    this.client?.destroy();
    this.client = null;
  }
}
