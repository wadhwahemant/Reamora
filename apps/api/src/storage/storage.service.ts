import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import {
  type DownloadedObjectResult,
  type SignedDownloadResult,
  type SignedUploadResult,
  STORAGE_PROVIDER,
  type StorageProvider,
  type StorageUploadBody,
  type StreamedObjectResult,
  type UploadedObjectResult,
  type UploadObjectParams,
} from './storage.types.js';

export type {
  DownloadedObjectResult,
  SignedDownloadResult,
  SignedUploadResult,
  StorageProvider,
  StorageUploadBody,
  StreamedObjectResult,
  UploadedObjectResult,
  UploadObjectParams,
};

/**
 * Facade enforcing user-scoped private object keys and delegating I/O
 * to the configured `StorageProvider` (currently Supabase Storage).
 */
@Injectable()
export class StorageService {
  constructor(@Inject(STORAGE_PROVIDER) private readonly provider: StorageProvider) {}

  getProviderName(): string {
    return this.provider.providerName;
  }

  isConfigured(): boolean {
    return this.provider.isConfigured();
  }

  private sanitizeFileName(fileName: string, fallback: string): string {
    const baseName = fileName.trim().split(/[/\\]+/).pop() ?? '';
    const safeName = baseName
      .replace(/\.{2,}/g, '.')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^[.-]+|[.-]+$/g, '');

    return safeName || fallback;
  }

  /**
   * Builds a strictly user-scoped private object key for an uploaded PDF.
   */
  buildBookPdfKey(userId: string, bookId: string, fileName: string): string {
    const safeName = this.sanitizeFileName(fileName, 'book.pdf');
    return `private/users/${userId}/books/${bookId}/${safeName}`;
  }

  /**
   * Builds a strictly user-scoped private object key for a generated narration or companion audio clip.
   */
  buildAudioKey(
    userId: string,
    bookId: string,
    audioId: string,
    extension = 'mp3',
  ): string {
    const safeExt = extension.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'mp3';
    return `private/users/${userId}/audio/${bookId}/${audioId}.${safeExt}`;
  }

  /**
   * Builds a strictly user-scoped private object key for a book cover thumbnail.
   */
  buildCoverKey(userId: string, bookId: string, extension = 'svg'): string {
    const safeExt = extension.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'svg';
    return `private/users/${userId}/covers/${bookId}/cover.${safeExt}`;
  }

  /**
   * Builds a strictly user-scoped private object key for a Visual Reader character portrait reference.
   */
  buildVisualCharacterKey(
    userId: string,
    bookId: string,
    characterRefId: string,
    revision: string,
    extension = 'png',
  ): string {
    const safeExt = extension.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'png';
    const safeRev = this.sanitizeFileName(revision, 'v1');
    return `private/users/${userId}/visual-reader/${bookId}/characters/${characterRefId}-${safeRev}.${safeExt}`;
  }

  /**
   * Builds a strictly user-scoped private object key for a Visual Reader scene illustration.
   */
  buildVisualSceneKey(
    userId: string,
    bookId: string,
    sessionId: string,
    sceneNumber: number,
    revision: string,
    extension = 'png',
  ): string {
    const safeExt = extension.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'png';
    const safeRev = this.sanitizeFileName(revision, 'v1');
    return `private/users/${userId}/visual-reader/${bookId}/sessions/${sessionId}/scene-${sceneNumber}-${safeRev}.${safeExt}`;
  }

  /**
   * Ensures a storage key belongs strictly to the authenticated user.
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

  async uploadBookPdf(params: {
    userId: string;
    bookId: string;
    fileName: string;
    body: StorageUploadBody;
    contentType?: string;
    upsert?: boolean;
  }): Promise<UploadedObjectResult> {
    const key = this.buildBookPdfKey(params.userId, params.bookId, params.fileName);
    return this.provider.uploadObject({
      key,
      body: params.body,
      contentType: params.contentType ?? 'application/pdf',
      upsert: params.upsert ?? false,
    });
  }

  async uploadAudioFile(params: {
    userId: string;
    bookId: string;
    audioId: string;
    body: StorageUploadBody;
    contentType?: string;
    extension?: string;
    upsert?: boolean;
  }): Promise<UploadedObjectResult> {
    const key = this.buildAudioKey(
      params.userId,
      params.bookId,
      params.audioId,
      params.extension ?? 'mp3',
    );
    return this.provider.uploadObject({
      key,
      body: params.body,
      contentType: params.contentType ?? 'audio/mpeg',
      upsert: params.upsert ?? true,
    });
  }

  async uploadCoverImage(params: {
    userId: string;
    bookId: string;
    body: StorageUploadBody;
    contentType: string;
    extension: string;
    upsert?: boolean;
  }): Promise<UploadedObjectResult> {
    const key = this.buildCoverKey(params.userId, params.bookId, params.extension);
    return this.provider.uploadObject({
      key,
      body: params.body,
      contentType: params.contentType,
      upsert: params.upsert ?? true,
    });
  }

  async uploadVisualCharacterImage(params: {
    userId: string;
    bookId: string;
    characterRefId: string;
    revision: string;
    body: StorageUploadBody;
    contentType: string;
    extension: string;
  }): Promise<UploadedObjectResult> {
    const key = this.buildVisualCharacterKey(
      params.userId,
      params.bookId,
      params.characterRefId,
      params.revision,
      params.extension,
    );
    return this.provider.uploadObject({
      key,
      body: params.body,
      contentType: params.contentType,
      upsert: true,
    });
  }

  async uploadVisualSceneImage(params: {
    userId: string;
    bookId: string;
    sessionId: string;
    sceneNumber: number;
    revision: string;
    body: StorageUploadBody;
    contentType: string;
    extension: string;
  }): Promise<UploadedObjectResult> {
    const key = this.buildVisualSceneKey(
      params.userId,
      params.bookId,
      params.sessionId,
      params.sceneNumber,
      params.revision,
      params.extension,
    );
    return this.provider.uploadObject({
      key,
      body: params.body,
      contentType: params.contentType,
      upsert: true,
    });
  }

  async uploadObject(params: UploadObjectParams): Promise<UploadedObjectResult> {
    return this.provider.uploadObject(params);
  }

  async createSignedUploadUrl(params: {
    key: string;
    contentType: string;
    expiresInSeconds?: number;
    upsert?: boolean;
  }): Promise<SignedUploadResult> {
    return this.provider.createSignedUploadUrl(params);
  }

  async createSignedDownloadUrl(params: {
    key: string;
    expiresInSeconds?: number;
    downloadFileName?: string | boolean;
  }): Promise<SignedDownloadResult> {
    return this.provider.createSignedDownloadUrl(params);
  }

  async downloadOwnedObject(userId: string, key: string): Promise<DownloadedObjectResult> {
    this.assertUserOwnsStorageKey(userId, key);
    return this.provider.downloadObject(key);
  }

  async streamOwnedObject(userId: string, key: string): Promise<StreamedObjectResult> {
    this.assertUserOwnsStorageKey(userId, key);
    return this.provider.streamObject(key);
  }

  async objectExists(key: string): Promise<boolean> {
    return this.provider.objectExists(key);
  }

  async deleteObject(key: string): Promise<void> {
    return this.provider.deleteObject(key);
  }

  async deleteOwnedObjects(userId: string, keys: string[]): Promise<void> {
    for (const key of keys) {
      this.assertUserOwnsStorageKey(userId, key);
    }
    return this.provider.deleteObjects(keys);
  }
}
