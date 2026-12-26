import {
  BadGatewayException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { EnvConfig } from '../config/env.schema.js';
import type {
  DownloadedObjectResult,
  SignedDownloadResult,
  SignedUploadResult,
  StorageProvider,
  StreamedObjectResult,
  UploadedObjectResult,
  UploadObjectParams,
} from './storage.types.js';

const SUPABASE_SIGNED_UPLOAD_TTL_SECONDS = 7200; // Supabase Storage signed upload URLs are valid for 2 hours

const ALLOWED_BUCKET_MIME_TYPES = [
  'application/pdf',
  'application/epub+zip',
  'application/zip',
  'application/octet-stream',
  'text/plain',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/webm',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
];

function isNotFoundStorageError(err: { message?: string; statusCode?: string; status?: number }): boolean {
  const status = err.status ?? Number(err.statusCode);
  return status === 404 || err.message?.toLowerCase().includes('not found') === true;
}

/**
 * Supabase Storage implementation backed exclusively by the backend Service Role key
 * against the private `reamora-storage` bucket.
 */
@Injectable()
export class SupabaseStorageProvider implements StorageProvider {
  readonly providerName = 'supabase-storage';
  private readonly logger = new Logger(SupabaseStorageProvider.name);
  private client: SupabaseClient | null = null;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {}

  isConfigured(): boolean {
    const url = this.configService.get('SUPABASE_URL', { infer: true })?.trim();
    const serviceRoleKey = this.configService
      .get('SUPABASE_SERVICE_ROLE_KEY', { infer: true })
      ?.trim();
    const bucket = this.configService.get('SUPABASE_STORAGE_BUCKET', { infer: true })?.trim();

    return Boolean(url && serviceRoleKey && bucket);
  }

  private getClientAndBucket(): { client: SupabaseClient; bucket: string; defaultTtl: number } {
    const url = this.configService.get('SUPABASE_URL', { infer: true })?.trim();
    const serviceRoleKey = this.configService
      .get('SUPABASE_SERVICE_ROLE_KEY', { infer: true })
      ?.trim();
    const bucket =
      this.configService.get('SUPABASE_STORAGE_BUCKET', { infer: true })?.trim() ||
      'reamora-storage';
    const defaultTtl = this.configService.get('STORAGE_SIGNED_URL_TTL_SECONDS', { infer: true });

    if (!url || !serviceRoleKey) {
      throw new ServiceUnavailableException({
        code: 'STORAGE_NOT_CONFIGURED',
        message: 'Supabase Storage requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
      });
    }

    if (!this.client) {
      this.client = createClient(url, serviceRoleKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });
    }

    return { client: this.client, bucket, defaultTtl };
  }

  async uploadObject(params: UploadObjectParams): Promise<UploadedObjectResult> {
    const { client, bucket } = this.getClientAndBucket();
    let { data, error } = await client.storage.from(bucket).upload(params.key, params.body, {
      contentType: params.contentType,
      upsert: params.upsert ?? false,
      cacheControl: params.cacheControl ?? '3600',
    });

    if (
      error &&
      error.message?.toLowerCase().includes('mime type') &&
      error.message?.toLowerCase().includes('not supported')
    ) {
      this.logger.warn(
        `Bucket "${bucket}" rejected MIME "${params.contentType}"; updating bucket allowedMimeTypes and retrying.`,
      );
      const updateRes = await client.storage
        .updateBucket(bucket, {
          public: false,
          allowedMimeTypes: ALLOWED_BUCKET_MIME_TYPES,
        })
        .catch(() => ({ error: null }));

      if (!updateRes?.error) {
        const retry = await client.storage.from(bucket).upload(params.key, params.body, {
          contentType: params.contentType,
          upsert: params.upsert ?? false,
          cacheControl: params.cacheControl ?? '3600',
        });
        data = retry.data;
        error = retry.error;
      }
    }

    if (error || !data) {
      this.logger.error(`Supabase Storage upload failed for "${params.key}": ${error?.message}`);
      throw new BadGatewayException({
        code: 'STORAGE_UPLOAD_FAILED',
        message: error?.message || 'Failed to upload object to Supabase Storage.',
      });
    }

    return {
      storageKey: data.path,
      fullPath: data.fullPath,
      provider: this.providerName,
    };
  }

  async createSignedUploadUrl(params: {
    key: string;
    contentType: string;
    expiresInSeconds?: number;
    upsert?: boolean;
  }): Promise<SignedUploadResult> {
    const { client, bucket } = this.getClientAndBucket();
    const { data, error } = await client.storage
      .from(bucket)
      .createSignedUploadUrl(params.key, { upsert: params.upsert ?? false });

    if (error || !data) {
      this.logger.error(
        `Supabase Storage signed upload URL failed for "${params.key}": ${error?.message}`,
      );
      throw new BadGatewayException({
        code: 'STORAGE_SIGNED_UPLOAD_FAILED',
        message: error?.message || 'Failed to create signed upload URL.',
      });
    }

    const expiresAt = new Date(Date.now() + SUPABASE_SIGNED_UPLOAD_TTL_SECONDS * 1000).toISOString();
    return {
      uploadUrl: data.signedUrl,
      storageKey: data.path || params.key,
      token: data.token,
      expiresAt,
    };
  }

  async createSignedDownloadUrl(params: {
    key: string;
    expiresInSeconds?: number;
    downloadFileName?: string | boolean;
  }): Promise<SignedDownloadResult> {
    const { client, bucket, defaultTtl } = this.getClientAndBucket();
    const ttl = params.expiresInSeconds ?? defaultTtl;

    const options =
      params.downloadFileName !== undefined ? { download: params.downloadFileName } : undefined;
    const { data, error } = await client.storage
      .from(bucket)
      .createSignedUrl(params.key, ttl, options);

    if (error || !data) {
      if (error && isNotFoundStorageError(error)) {
        throw new NotFoundException({
          code: 'STORAGE_OBJECT_NOT_FOUND',
          message: 'The requested storage object was not found.',
        });
      }
      this.logger.error(
        `Supabase Storage signed download URL failed for "${params.key}": ${error?.message}`,
      );
      throw new BadGatewayException({
        code: 'STORAGE_SIGNED_DOWNLOAD_FAILED',
        message: error?.message || 'Failed to create signed download URL.',
      });
    }

    return {
      downloadUrl: data.signedUrl,
      storageKey: params.key,
      expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
    };
  }

  async downloadObject(key: string): Promise<DownloadedObjectResult> {
    const { client, bucket } = this.getClientAndBucket();
    const { data, error } = await client.storage.from(bucket).download(key);

    if (error || !data) {
      if (error && isNotFoundStorageError(error)) {
        throw new NotFoundException({
          code: 'STORAGE_OBJECT_NOT_FOUND',
          message: 'The requested storage object was not found.',
        });
      }
      this.logger.error(`Supabase Storage download failed for "${key}": ${error?.message}`);
      throw new BadGatewayException({
        code: 'STORAGE_DOWNLOAD_FAILED',
        message: error?.message || 'Failed to download object from Supabase Storage.',
      });
    }

    const arrayBuffer = await data.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    return {
      data: buffer,
      contentType: data.type || null,
      contentLength: buffer.byteLength,
    };
  }

  async streamObject(key: string): Promise<StreamedObjectResult> {
    const { client, bucket } = this.getClientAndBucket();
    const bucketApi = client.storage.from(bucket);

    const [infoRes, streamRes] = await Promise.all([
      bucketApi.info(key),
      bucketApi.download(key).asStream(),
    ]);

    if (streamRes.error || !streamRes.data) {
      if (streamRes.error && isNotFoundStorageError(streamRes.error)) {
        throw new NotFoundException({
          code: 'STORAGE_OBJECT_NOT_FOUND',
          message: 'The requested storage object was not found.',
        });
      }
      this.logger.error(`Supabase Storage stream failed for "${key}": ${streamRes.error?.message}`);
      throw new BadGatewayException({
        code: 'STORAGE_STREAM_FAILED',
        message: streamRes.error?.message || 'Failed to stream object from Supabase Storage.',
      });
    }

    return {
      stream: streamRes.data,
      contentType: infoRes.data?.contentType ?? null,
      contentLength: typeof infoRes.data?.size === 'number' ? infoRes.data.size : null,
    };
  }

  async objectExists(key: string): Promise<boolean> {
    const { client, bucket } = this.getClientAndBucket();
    const { data, error } = await client.storage.from(bucket).exists(key);
    if (error && !isNotFoundStorageError(error)) {
      throw new BadGatewayException({
        code: 'STORAGE_CHECK_FAILED',
        message: error.message || 'Failed to verify storage object existence.',
      });
    }
    return data;
  }

  async deleteObject(key: string): Promise<void> {
    await this.deleteObjects([key]);
  }

  async deleteObjects(keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    if (!this.isConfigured()) {
      this.logger.warn(
        `Supabase Storage not configured; skipping deletion for ${keys.length} object(s).`,
      );
      return;
    }

    const { client, bucket } = this.getClientAndBucket();
    const { error } = await client.storage.from(bucket).remove(keys);
    if (error) {
      this.logger.error(`Supabase Storage delete failed: ${error.message}`);
      throw new BadGatewayException({
        code: 'STORAGE_DELETE_FAILED',
        message: error.message || 'Failed to delete object(s) from Supabase Storage.',
      });
    }
  }
}
