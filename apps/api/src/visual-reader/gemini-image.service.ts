import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvConfig } from '../config/env.schema.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SUPPORTED_GEMINI_IMAGE_MODELS } from './visual-reader.schemas.js';

export interface GeminiReferenceImageInput {
  label: string;
  mimeType: string;
  data: Buffer;
}

export interface GenerateGeminiImageRequest {
  prompt: string;
  aspectRatio: '16:9' | '2:3' | '3:4' | '1:1';
  imageSize: '1K' | '2K';
  model?: string;
  allowExplicitFallback?: boolean;
  fallbackModel?: string;
  referenceImages?: GeminiReferenceImageInput[];
  userId: string;
  bookId: string;
  feature: 'VISUAL_CHARACTER_REF' | 'VISUAL_SCENE';
  metadata?: Record<string, unknown>;
}

export interface GeneratedGeminiImageResult {
  imageBuffer: Buffer;
  mimeType: string;
  extension: 'png' | 'jpg' | 'webp';
  modelUsed: string;
  textResponse: string | null;
  latencyMs: number;
}

interface GeminiGenerateContentPart {
  text?: string;
  inlineData?: { mimeType?: string; data?: string };
  inline_data?: { mime_type?: string; data?: string };
}

interface GeminiGenerateContentResponse {
  modelVersion?: string;
  candidates?: Array<{
    finishReason?: string;
    finishMessage?: string;
    content?: {
      parts?: GeminiGenerateContentPart[];
    };
  }>;
  promptFeedback?: {
    blockReason?: string;
    blockReasonMessage?: string;
  };
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

export function normalizeGeminiModelName(rawModel: string): string {
  return rawModel.trim().replace(/^models\//i, '');
}

export function detectImageFormatFromBytes(
  buffer: Buffer,
  hintMime?: string,
): { mimeType: string; extension: 'png' | 'jpg' | 'webp' } | null {
  if (buffer.length < 256) {
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { mimeType: 'image/png', extension: 'png' };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }

  const normalizedHint = (hintMime ?? '').toLowerCase();
  if (normalizedHint === 'image/png') return { mimeType: 'image/png', extension: 'png' };
  if (normalizedHint === 'image/jpeg' || normalizedHint === 'image/jpg') {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }
  if (normalizedHint === 'image/webp') return { mimeType: 'image/webp', extension: 'webp' };

  return null;
}

@Injectable()
export class GeminiImageService {
  private readonly logger = new Logger(GeminiImageService.name);

  constructor(
    private readonly configService: ConfigService<EnvConfig, true>,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  getBaseUrl(): string {
    return (
      this.configService.get('GEMINI_BASE_URL', { infer: true }) ||
      'https://generativelanguage.googleapis.com/v1beta'
    ).replace(/\/+$/, '');
  }

  getConfiguredModel(): string {
    const raw =
      this.configService.get('GEMINI_IMAGE_MODEL', { infer: true }) || 'gemini-nano-banana-3';
    return normalizeGeminiModelName(raw);
  }

  getFallbackModels(): string[] {
    const raw =
      this.configService.get('GEMINI_IMAGE_FALLBACK_MODELS', { infer: true }) ||
      'gemini-nano-banana-2.1,gemini-3.1-flash-image';
    return raw
      .split(',')
      .map((entry) => normalizeGeminiModelName(entry))
      .filter(Boolean);
  }

  getAllowedModels(): string[] {
    const merged = new Set<string>([
      ...SUPPORTED_GEMINI_IMAGE_MODELS,
      this.getConfiguredModel(),
      ...this.getFallbackModels(),
    ]);
    return Array.from(merged);
  }

  getModelConfigurationSummary() {
    const configuredModel = this.getConfiguredModel();
    return {
      configuredModel,
      preferredModel: 'gemini-nano-banana-3',
      alternativeModel: 'gemini-nano-banana-2.1',
      fallbackModel: 'gemini-3.1-flash-image',
      supportedModels: this.getAllowedModels(),
      geminiConfigured: this.isConfigured(),
    };
  }

  isConfigured(): boolean {
    const key = this.configService.get('GEMINI_API_KEY', { infer: true })?.trim();
    return Boolean(key && key.length > 0);
  }

  private getTimeoutMs(): number {
    return this.configService.get('GEMINI_REQUEST_TIMEOUT_MS', { infer: true }) ?? 90_000;
  }

  private requireApiKey(): string {
    const raw = this.configService.get('GEMINI_API_KEY', { infer: true })?.trim();
    const cleaned = raw?.replace(/^['"]|['"]$/g, '').trim();
    if (!cleaned) {
      throw new ServiceUnavailableException({
        code: 'GEMINI_API_KEY_MISSING',
        message: 'GEMINI_API_KEY is not configured on the API server.',
      });
    }
    return cleaned;
  }

  resolveRequestedModel(input: {
    model?: string;
    allowExplicitFallback?: boolean;
    fallbackModel?: string;
  }): string {
    const allowed = new Set(this.getAllowedModels());

    if (input.allowExplicitFallback && input.fallbackModel) {
      const normalizedFallback = normalizeGeminiModelName(input.fallbackModel);
      if (!allowed.has(normalizedFallback)) {
        throw new BadRequestException({
          code: 'UNSUPPORTED_GEMINI_IMAGE_MODEL',
          message: `Fallback model "${normalizedFallback}" is not in the supported Gemini image model allowlist.`,
        });
      }
      return normalizedFallback;
    }

    if (input.model) {
      const normalizedRequested = normalizeGeminiModelName(input.model);
      if (!allowed.has(normalizedRequested)) {
        throw new BadRequestException({
          code: 'UNSUPPORTED_GEMINI_IMAGE_MODEL',
          message: `Model "${normalizedRequested}" is not in the supported Gemini image model allowlist.`,
        });
      }
      return normalizedRequested;
    }

    return this.getConfiguredModel();
  }

  /**
   * Generates a single illustration via Google's Gemini REST `generateContent` endpoint.
   * Never silently switches models when a failure occurs: returns explicit suggested fallback
   * alternatives in structured errors so the caller or user can make an explicit selection.
   */
  async generateImage(
    request: GenerateGeminiImageRequest,
  ): Promise<GeneratedGeminiImageResult> {
    const selectedModel = this.resolveRequestedModel({
      model: request.model,
      allowExplicitFallback: request.allowExplicitFallback,
      fallbackModel: request.fallbackModel,
    });
    const apiKey = this.requireApiKey();
    const startedAt = Date.now();

    const parts: Array<Record<string, unknown>> = [];
    for (const refImg of request.referenceImages ?? []) {
      parts.push({
        inlineData: {
          mimeType: refImg.mimeType,
          data: refImg.data.toString('base64'),
        },
      });
    }
    parts.push({ text: request.prompt });

    const payload: Record<string, unknown> = {
      contents: [
        {
          role: 'user',
          parts,
        },
      ],
      generationConfig: {
        responseModalities: ['TEXT', 'IMAGE'],
        imageConfig: {
          aspectRatio: request.aspectRatio,
          imageSize: request.imageSize,
        },
      },
    };

    const url = `${this.getBaseUrl()}/models/${encodeURIComponent(selectedModel)}:generateContent`;
    const alternativeModels = this.getAllowedModels().filter((m) => m !== selectedModel);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(this.getTimeoutMs()),
      });

      const rawText = await response.text();
      let parsed: GeminiGenerateContentResponse | null = null;
      try {
        parsed = rawText ? (JSON.parse(rawText) as GeminiGenerateContentResponse) : null;
      } catch {
        parsed = null;
      }

      if (!response.ok) {
        const upstreamMessage =
          parsed?.error?.message ||
          response.statusText ||
          'Gemini image generation request failed.';

        if (response.status === 401 || response.status === 403) {
          throw new BadGatewayException({
            code: 'GEMINI_AUTH_OR_PERMISSION_ERROR',
            message: `Gemini model "${selectedModel}" rejected authentication or billing permissions (${response.status}): ${upstreamMessage}`,
            failedModel: selectedModel,
            suggestedFallbackModels: alternativeModels,
          });
        }

        if (response.status === 404) {
          throw new BadGatewayException({
            code: 'GEMINI_MODEL_UNAVAILABLE',
            message: `Gemini model "${selectedModel}" was unavailable (${upstreamMessage}). Select an explicit alternative model (${alternativeModels.join(', ')}) to retry.`,
            failedModel: selectedModel,
            suggestedFallbackModels: alternativeModels,
          });
        }

        if (response.status === HttpStatus.TOO_MANY_REQUESTS) {
          throw new HttpException(
            {
              code: 'GEMINI_RATE_LIMITED',
              message: `Gemini rate/quota limit reached on "${selectedModel}": ${upstreamMessage}. You may retry shortly or explicitly switch to an alternative model (${alternativeModels.join(', ')}).`,
              failedModel: selectedModel,
              suggestedFallbackModels: alternativeModels,
            },
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }

        if (response.status === HttpStatus.BAD_REQUEST) {
          throw new BadRequestException({
            code: 'GEMINI_INVALID_REQUEST',
            message: `Gemini rejected image parameters for "${selectedModel}": ${upstreamMessage}`,
            failedModel: selectedModel,
            suggestedFallbackModels: alternativeModels,
          });
        }

        throw new BadGatewayException({
          code: 'GEMINI_UPSTREAM_ERROR',
          message: `Gemini image generation failed on "${selectedModel}" (${response.status}): ${upstreamMessage}`,
          failedModel: selectedModel,
          suggestedFallbackModels: alternativeModels,
        });
      }

      if (parsed?.promptFeedback?.blockReason) {
        throw new BadRequestException({
          code: 'GEMINI_PROMPT_BLOCKED',
          message: `Image prompt was filtered by safety policy (${parsed.promptFeedback.blockReason}). Adjust scene phrasing or try another style.`,
          failedModel: selectedModel,
        });
      }

      const candidate = parsed?.candidates?.[0];
      if (!candidate) {
        throw new BadGatewayException({
          code: 'GEMINI_EMPTY_RESPONSE',
          message: `Gemini model "${selectedModel}" returned no image candidates.`,
          failedModel: selectedModel,
          suggestedFallbackModels: alternativeModels,
        });
      }

      const finishReason = candidate.finishReason;
      if (
        finishReason &&
        !['STOP', 'FINISH_REASON_UNSPECIFIED', 'MAX_TOKENS'].includes(finishReason)
      ) {
        throw new BadRequestException({
          code: 'GEMINI_GENERATION_BLOCKED',
          message: `Gemini stopped image generation (${finishReason}${candidate.finishMessage ? `: ${candidate.finishMessage}` : ''}).`,
          failedModel: selectedModel,
          suggestedFallbackModels: alternativeModels,
        });
      }

      const responseParts = candidate.content?.parts ?? [];
      let imageBytes: Buffer | null = null;
      let detectedMime: string | null = null;
      const textSnippets: string[] = [];

      for (const part of responseParts) {
        if (typeof part.text === 'string' && part.text.trim()) {
          textSnippets.push(part.text.trim());
        }
        const inline = part.inlineData ?? {
          mimeType: part.inline_data?.mime_type,
          data: part.inline_data?.data,
        };
        if (inline?.data && !imageBytes) {
          const buf = Buffer.from(inline.data, 'base64');
          const fmt = detectImageFormatFromBytes(buf, inline.mimeType);
          if (fmt) {
            imageBytes = buf;
            detectedMime = fmt.mimeType;
            const latencyMs = Date.now() - startedAt;
            const actualModel = parsed?.modelVersion
              ? normalizeGeminiModelName(parsed.modelVersion)
              : selectedModel;

            this.logger.log(
              `Generated ${request.feature} image via ${selectedModel} (resolved=${actualModel}, ${fmt.mimeType}, ${buf.length} bytes, ${latencyMs}ms, refs=${request.referenceImages?.length ?? 0}).`,
            );

            await this.recordLog({
              userId: request.userId,
              bookId: request.bookId,
              feature: request.feature,
              model: selectedModel,
              status: 'SUCCESS',
              inputUnits: (request.referenceImages?.length ?? 0) + 1,
              outputUnits: 1,
              latencyMs,
              metadata: {
                ...(request.metadata ?? {}),
                resolvedModelVersion: actualModel,
                aspectRatio: request.aspectRatio,
                imageSize: request.imageSize,
                byteSize: buf.length,
              },
            });

            return {
              imageBuffer: buf,
              mimeType: detectedMime,
              extension: fmt.extension,
              modelUsed: selectedModel,
              textResponse: textSnippets.join('\n') || null,
              latencyMs,
            };
          }
        }
      }

      throw new BadGatewayException({
        code: 'GEMINI_INVALID_IMAGE_RESPONSE',
        message: `Gemini model "${selectedModel}" did not return a valid PNG, JPEG, or WebP image payload.`,
        failedModel: selectedModel,
        suggestedFallbackModels: alternativeModels,
      });
    } catch (error) {
      const latencyMs = Date.now() - startedAt;
      const errMessage = error instanceof Error ? error.message : String(error);

      await this.recordLog({
        userId: request.userId,
        bookId: request.bookId,
        feature: request.feature,
        model: selectedModel,
        status: 'FAILED',
        latencyMs,
        errorMessage: errMessage,
        metadata: request.metadata,
      });

      if (error instanceof HttpException) {
        throw error;
      }

      if (
        error instanceof Error &&
        (error.name === 'TimeoutError' ||
          error.name === 'AbortError' ||
          (error as { code?: unknown }).code === 'ETIMEDOUT')
      ) {
        throw new GatewayTimeoutException({
          code: 'GEMINI_TIMEOUT',
          message: `Gemini image generation on "${selectedModel}" timed out after ${Math.round(this.getTimeoutMs() / 1000)}s.`,
          failedModel: selectedModel,
          suggestedFallbackModels: alternativeModels,
        });
      }

      throw new ServiceUnavailableException({
        code: 'GEMINI_UNREACHABLE',
        message: `Unable to reach Gemini image service (${selectedModel}): ${errMessage}`,
        failedModel: selectedModel,
        suggestedFallbackModels: alternativeModels,
      });
    }
  }

  private async recordLog(record: {
    userId: string;
    bookId: string;
    feature: string;
    model: string;
    status: 'SUCCESS' | 'FAILED';
    inputUnits?: number;
    outputUnits?: number;
    latencyMs?: number;
    errorMessage?: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    if (
      !this.prisma ||
      !this.prisma.isDatabaseConfigured() ||
      typeof this.prisma.aiGenerationLog?.create !== 'function'
    ) {
      return;
    }

    try {
      await this.prisma.aiGenerationLog.create({
        data: {
          userId: record.userId,
          bookId: record.bookId,
          feature: record.feature,
          provider: 'gemini',
          model: record.model,
          status: record.status,
          inputUnits: record.inputUnits ?? null,
          outputUnits: record.outputUnits ?? null,
          latencyMs: record.latencyMs ?? null,
          errorMessage: record.errorMessage ? record.errorMessage.slice(0, 1000) : null,
          metadata: (record.metadata as Prisma.InputJsonValue | undefined) ?? undefined,
        },
      });
    } catch (err) {
      this.logger.warn(
        `Failed to record Gemini AI log: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
