export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');

export type StorageUploadBody =
  | Buffer
  | Uint8Array
  | ArrayBuffer
  | NodeJS.ReadableStream
  | ReadableStream<Uint8Array>;

export interface UploadObjectParams {
  key: string;
  body: StorageUploadBody;
  contentType: string;
  upsert?: boolean;
  cacheControl?: string;
}

export interface UploadedObjectResult {
  storageKey: string;
  fullPath: string;
  provider: string;
}

export interface SignedUploadResult {
  uploadUrl: string;
  storageKey: string;
  expiresAt: string;
  token?: string;
}

export interface SignedDownloadResult {
  downloadUrl: string;
  storageKey: string;
  expiresAt: string;
}

export interface DownloadedObjectResult {
  data: Buffer;
  contentType: string | null;
  contentLength: number;
}

export interface StreamedObjectResult {
  stream: ReadableStream<Uint8Array>;
  contentType: string | null;
  contentLength: number | null;
}

/**
 * Provider-agnostic object storage contract so Supabase Storage can be swapped
 * cleanly for Cloudflare R2 or another S3-compatible provider in the future.
 */
export interface StorageProvider {
  readonly providerName: string;
  isConfigured(): boolean;
  uploadObject(params: UploadObjectParams): Promise<UploadedObjectResult>;
  createSignedUploadUrl(params: {
    key: string;
    contentType: string;
    expiresInSeconds?: number;
    upsert?: boolean;
  }): Promise<SignedUploadResult>;
  createSignedDownloadUrl(params: {
    key: string;
    expiresInSeconds?: number;
    downloadFileName?: string | boolean;
  }): Promise<SignedDownloadResult>;
  downloadObject(key: string): Promise<DownloadedObjectResult>;
  streamObject(key: string): Promise<StreamedObjectResult>;
  objectExists(key: string): Promise<boolean>;
  deleteObject(key: string): Promise<void>;
  deleteObjects(keys: string[]): Promise<void>;
}
