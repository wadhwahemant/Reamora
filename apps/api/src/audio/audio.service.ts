import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { Injectable, NotFoundException, StreamableFile } from '@nestjs/common';
import type { AudioSegment } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import type {
  AudioSegmentPlaybackResponse,
  AudioSegmentStatusResponse,
} from './audio.schemas.js';

@Injectable()
export class AudioService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async getAudioSegment(
    userId: string,
    audioSegmentId: string,
  ): Promise<AudioSegmentPlaybackResponse> {
    const segment = await this.findOwnedAudioSegment(userId, audioSegmentId);
    const statusPayload = this.toStatusResponse(segment);

    if (!segment.audioStorageKey || segment.generationStatus !== 'COMPLETED') {
      return {
        ...statusPayload,
        storageKey: segment.audioStorageKey,
        audioUrl: null,
        streamUrl: null,
        expiresAt: null,
      };
    }

    this.storage.assertUserOwnsStorageKey(userId, segment.audioStorageKey);
    const signed = await this.storage.createSignedDownloadUrl({
      key: segment.audioStorageKey,
    });

    return {
      ...statusPayload,
      storageKey: segment.audioStorageKey,
      audioUrl: signed.downloadUrl,
      streamUrl: `/api/v1/audio/${segment.id}/stream`,
      expiresAt: signed.expiresAt,
    };
  }

  async getAudioStatus(
    userId: string,
    audioSegmentId: string,
  ): Promise<AudioSegmentStatusResponse> {
    const segment = await this.findOwnedAudioSegment(userId, audioSegmentId);
    return this.toStatusResponse(segment);
  }

  async streamAudioSegment(userId: string, audioSegmentId: string): Promise<StreamableFile> {
    const segment = await this.findOwnedAudioSegment(userId, audioSegmentId);

    if (!segment.audioStorageKey || segment.generationStatus !== 'COMPLETED') {
      throw new NotFoundException({
        code: 'AUDIO_FILE_NOT_READY',
        message: 'Generated audio file is not available for this segment.',
      });
    }

    const { stream, contentType, contentLength } = await this.storage.streamOwnedObject(
      userId,
      segment.audioStorageKey,
    );

    const nodeStream = Readable.fromWeb(stream as unknown as NodeReadableStream);

    return new StreamableFile(nodeStream, {
      type: contentType || 'audio/mpeg',
      disposition: `inline; filename="segment-${segment.id}.mp3"`,
      ...(contentLength !== null ? { length: contentLength } : {}),
    });
  }

  private async findOwnedAudioSegment(
    userId: string,
    audioSegmentId: string,
  ): Promise<AudioSegment> {
    this.prisma.ensureConfigured();

    const segment = await this.prisma.audioSegment.findFirst({
      where: {
        id: audioSegmentId,
        book: {
          userId,
          isDeleted: false,
        },
      },
    });

    if (!segment) {
      throw new NotFoundException({
        code: 'AUDIO_SEGMENT_NOT_FOUND',
        message: 'Audio segment not found.',
      });
    }

    return segment;
  }

  private toStatusResponse(segment: AudioSegment): AudioSegmentStatusResponse {
    return {
      id: segment.id,
      bookId: segment.bookId,
      chapterId: segment.chapterId,
      textSegmentId: segment.textSegmentId,
      narratorId: segment.narratorId,
      provider: segment.provider,
      model: segment.model,
      generationStatus: segment.generationStatus,
      characterCount: segment.characterCount,
      durationSeconds: segment.durationSeconds ? Number(segment.durationSeconds) : null,
      hasAudio: Boolean(segment.audioStorageKey && segment.generationStatus === 'COMPLETED'),
      errorMessage: segment.errorMessage,
      createdAt: segment.createdAt.toISOString(),
    };
  }
}
