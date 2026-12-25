import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import {
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  StreamableFile,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Narrator } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BulbulService } from '../sarvam/bulbul/bulbul.service.js';
import { StorageService } from '../storage/storage.service.js';
import type {
  NarratorPreviewResponse,
  NarratorResponse,
  PreviewNarratorInput,
} from './narrators.schemas.js';
import { DEFAULT_NARRATOR_ID, DEFAULT_NARRATORS } from './narrators.seed.js';

function toNarratorResponse(row: Narrator, isFavourite: boolean): NarratorResponse {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    provider: row.provider,
    providerVoiceId: row.providerVoiceId,
    language: row.language,
    genderLabel: row.genderLabel,
    previewAudioKey: row.previewAudioKey,
    isActive: row.isActive,
    isDefault: row.id === DEFAULT_NARRATOR_ID,
    isFavourite,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class NarratorsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(NarratorsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly bulbul: BulbulService,
    private readonly storage: StorageService,
    private readonly configService: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.prisma.isDatabaseConfigured() || typeof this.prisma.narrator?.upsert !== 'function') {
      return;
    }
    try {
      await this.seedDefaultNarrators();
    } catch (error) {
      this.logger.warn(
        `Narrator bootstrap seed skipped or failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async seedDefaultNarrators(): Promise<number> {
    this.prisma.ensureConfigured();

    let count = 0;
    for (const def of DEFAULT_NARRATORS) {
      await this.prisma.narrator.upsert({
        where: {
          provider_providerVoiceId: {
            provider: def.provider,
            providerVoiceId: def.providerVoiceId,
          },
        },
        create: {
          id: def.id,
          name: def.name,
          description: def.description,
          provider: def.provider,
          providerVoiceId: def.providerVoiceId,
          language: def.language,
          genderLabel: def.genderLabel,
          isActive: true,
        },
        update: {
          name: def.name,
          description: def.description,
          language: def.language,
          genderLabel: def.genderLabel,
          isActive: true,
        },
      });
      count += 1;
    }

    return count;
  }

  async listNarrators(userId: string): Promise<NarratorResponse[]> {
    this.prisma.ensureConfigured();

    const [narrators, userFavourites] = await Promise.all([
      this.prisma.narrator.findMany({
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.userNarrator.findMany({
        where: { userId, isFavourite: true },
        select: { narratorId: true },
      }),
    ]);

    const favouriteIds = new Set(userFavourites.map((item) => item.narratorId));
    return narrators.map((n) => toNarratorResponse(n, favouriteIds.has(n.id)));
  }

  async getNarrator(userId: string, narratorId: string): Promise<NarratorResponse> {
    this.prisma.ensureConfigured();

    const narrator = await this.prisma.narrator.findUnique({
      where: { id: narratorId },
    });

    if (!narrator || !narrator.isActive) {
      throw new NotFoundException({
        code: 'NARRATOR_NOT_FOUND',
        message: 'Narrator not found.',
      });
    }

    const fav = await this.prisma.userNarrator.findUnique({
      where: {
        userId_narratorId: { userId, narratorId },
      },
      select: { isFavourite: true },
    });

    return toNarratorResponse(narrator, Boolean(fav?.isFavourite));
  }

  async toggleFavourite(
    userId: string,
    narratorId: string,
    isFavourite: boolean,
  ): Promise<NarratorResponse> {
    this.prisma.ensureConfigured();

    const narrator = await this.prisma.narrator.findUnique({
      where: { id: narratorId },
    });

    if (!narrator || !narrator.isActive) {
      throw new NotFoundException({
        code: 'NARRATOR_NOT_FOUND',
        message: 'Narrator not found.',
      });
    }

    await this.prisma.userNarrator.upsert({
      where: {
        userId_narratorId: { userId, narratorId },
      },
      create: {
        userId,
        narratorId,
        isFavourite,
      },
      update: {
        isFavourite,
      },
    });

    return toNarratorResponse(narrator, isFavourite);
  }

  async generateOrGetPreview(
    userId: string,
    narratorId: string,
    input: PreviewNarratorInput,
  ): Promise<NarratorPreviewResponse> {
    this.prisma.ensureConfigured();

    const narrator = await this.prisma.narrator.findUnique({
      where: { id: narratorId },
    });

    if (!narrator || !narrator.isActive) {
      throw new NotFoundException({
        code: 'NARRATOR_NOT_FOUND',
        message: 'Narrator not found.',
      });
    }

    const model = this.configService.get<string>('SARVAM_TTS_MODEL') ?? 'bulbul:v4-flash';
    const isCustomPreview = Boolean(input.text);
    const seedDef = DEFAULT_NARRATORS.find(
      (n) => n.id === narrator.id || n.providerVoiceId === narrator.providerVoiceId,
    );
    const languageCode = input.languageCode ?? narrator.language;
    const sampleText =
      input.text ??
      seedDef?.previewText ??
      `Hello, I am ${narrator.name}, ready to narrate your reading journey on Reamora.`;

    if (!isCustomPreview && narrator.previewAudioKey) {
      const signed = await this.storage.createSignedDownloadUrl({
        key: narrator.previewAudioKey,
      });
      return {
        narratorId: narrator.id,
        provider: narrator.provider,
        providerVoiceId: narrator.providerVoiceId,
        model,
        languageCode,
        audioUrl: signed.downloadUrl,
        streamUrl: `/api/v1/narrators/${narrator.id}/preview/stream`,
        storageKey: narrator.previewAudioKey,
        cached: true,
      };
    }

    const tts = await this.bulbul.synthesizeSpeech({
      text: sampleText,
      speaker: narrator.providerVoiceId,
      targetLanguageCode: languageCode,
      model,
      userId,
    });

    const storageKey = isCustomPreview
      ? `private/users/${userId}/previews/${narrator.id}.mp3`
      : `system/narrators/${narrator.id}/preview.mp3`;

    await this.storage.uploadObject({
      key: storageKey,
      body: tts.audioBuffer,
      contentType: 'audio/mpeg',
      upsert: true,
    });

    if (!isCustomPreview) {
      await this.prisma.narrator.update({
        where: { id: narrator.id },
        data: { previewAudioKey: storageKey },
      });
    }

    const signed = await this.storage.createSignedDownloadUrl({
      key: storageKey,
    });

    return {
      narratorId: narrator.id,
      provider: narrator.provider,
      providerVoiceId: narrator.providerVoiceId,
      model: tts.model,
      languageCode: tts.languageCode,
      audioUrl: signed.downloadUrl,
      streamUrl: `/api/v1/narrators/${narrator.id}/preview/stream`,
      storageKey,
      cached: false,
    };
  }

  async streamPreview(narratorId: string): Promise<StreamableFile> {
    this.prisma.ensureConfigured();

    const narrator = await this.prisma.narrator.findUnique({
      where: { id: narratorId },
      select: { previewAudioKey: true, isActive: true, name: true },
    });

    if (!narrator || !narrator.isActive || !narrator.previewAudioKey) {
      throw new NotFoundException({
        code: 'PREVIEW_AUDIO_NOT_FOUND',
        message: 'Narrator preview audio has not been generated yet.',
      });
    }

    const signed = await this.storage.createSignedDownloadUrl({
      key: narrator.previewAudioKey,
    });

    const upstream = await fetch(signed.downloadUrl);
    if (!upstream.ok || !upstream.body) {
      throw new NotFoundException({
        code: 'PREVIEW_AUDIO_UNAVAILABLE',
        message: 'Narrator preview audio could not be retrieved from storage.',
      });
    }

    return new StreamableFile(Readable.fromWeb(upstream.body as unknown as NodeReadableStream), {
      type: 'audio/mpeg',
      disposition: `inline; filename="${narrator.name.toLowerCase().replace(/\s+/g, '-')}-preview.mp3"`,
    });
  }
}
