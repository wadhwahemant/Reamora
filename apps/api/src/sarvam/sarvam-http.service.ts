import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SARVAM_PROVIDER } from './sarvam.types.js';

export interface AiLogRecord {
  userId?: string;
  bookId?: string;
  feature: string;
  model: string;
  status: 'SUCCESS' | 'FAILED';
  inputUnits?: number;
  outputUnits?: number;
  latencyMs?: number;
  errorMessage?: string;
  metadata?: Record<string, unknown>;
}

const RETRYABLE_STATUS_CODES = new Set([429, 500, 502, 503, 504]);

@Injectable()
export class SarvamHttpService {
  private readonly logger = new Logger(SarvamHttpService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  getBaseUrl(): string {
    return (this.configService.get<string>('SARVAM_BASE_URL') ?? 'https://api.sarvam.ai').replace(
      /\/+$/,
      '',
    );
  }

  getVoiceAgentBaseUrl(): string {
    return (
      this.configService.get<string>('SARVAM_VOICE_AGENT_BASE_URL') ??
      'https://apps.sarvam.ai/api'
    ).replace(/\/+$/, '');
  }

  getTimeoutMs(): number {
    return this.configService.get<number>('SARVAM_REQUEST_TIMEOUT_MS') ?? 45000;
  }

  isConfigured(): boolean {
    const apiKey = this.configService.get<string>('SARVAM_API_KEY')?.trim();
    return Boolean(apiKey && apiKey.length > 0);
  }

  isVoiceAgentConfigured(): boolean {
    const voiceKey = this.configService.get<string>('SARVAM_VOICE_AGENT_API_KEY')?.trim();
    return Boolean(voiceKey && voiceKey.length > 0) || this.isConfigured();
  }

  requireApiKey(): string {
    const apiKey = this.configService.get<string>('SARVAM_API_KEY')?.trim();
    if (!apiKey) {
      throw new ServiceUnavailableException({
        code: 'SARVAM_API_KEY_MISSING',
        message: 'SARVAM_API_KEY is not configured on the API server.',
      });
    }
    return apiKey;
  }

  requireVoiceAgentApiKey(): string {
    const voiceKey = this.configService.get<string>('SARVAM_VOICE_AGENT_API_KEY')?.trim();
    if (voiceKey) {
      return voiceKey;
    }
    return this.requireApiKey();
  }

  async postJson<TResponse>(
    path: string,
    payload: Record<string, unknown>,
    options?: { baseUrl?: string; headerName?: 'api-subscription-key' | 'X-API-Key'; apiKey?: string },
  ): Promise<TResponse> {
    const response = await this.executeWithRetry(path, {
      method: 'POST',
      baseUrl: options?.baseUrl,
      headerName: options?.headerName,
      apiKey: options?.apiKey,
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    return (await response.json()) as TResponse;
  }

  async postJsonStream(
    path: string,
    payload: Record<string, unknown>,
  ): Promise<Response> {
    return this.executeWithRetry(path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify(payload),
    });
  }

  async postFormData<TResponse>(
    path: string,
    formData: FormData,
    options?: { baseUrl?: string; headerName?: 'api-subscription-key' | 'X-API-Key'; apiKey?: string },
  ): Promise<TResponse> {
    const response = await this.executeWithRetry(path, {
      method: 'POST',
      baseUrl: options?.baseUrl,
      headerName: options?.headerName,
      apiKey: options?.apiKey,
      body: formData,
    });

    return (await response.json()) as TResponse;
  }

  async requestVoiceAgent<TResponse>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    path: string,
    payload?: Record<string, unknown>,
  ): Promise<TResponse> {
    const response = await this.executeWithRetry(path, {
      method,
      baseUrl: this.getVoiceAgentBaseUrl(),
      headerName: 'X-API-Key',
      apiKey: this.requireVoiceAgentApiKey(),
      ...(payload
        ? {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }
        : {}),
    });

    const text = await response.text();
    if (!text) {
      return {} as TResponse;
    }
    return JSON.parse(text) as TResponse;
  }

  async recordAiLog(record: AiLogRecord): Promise<void> {
    if (!record.userId || !this.prisma.isDatabaseConfigured()) {
      return;
    }

    if (typeof this.prisma.aiGenerationLog?.create !== 'function') {
      return;
    }

    try {
      await this.prisma.aiGenerationLog.create({
        data: {
          userId: record.userId,
          bookId: record.bookId ?? null,
          feature: record.feature,
          provider: SARVAM_PROVIDER,
          model: record.model,
          status: record.status,
          inputUnits: record.inputUnits ?? null,
          outputUnits: record.outputUnits ?? null,
          latencyMs: record.latencyMs ?? null,
          errorMessage: record.errorMessage ? record.errorMessage.slice(0, 1000) : null,
          metadata: (record.metadata as Prisma.InputJsonValue | undefined) ?? undefined,
        },
      });
    } catch (error) {
      this.logger.warn(
        `Unable to persist AI generation log (${record.feature}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private async executeWithRetry(
    path: string,
    init: {
      method: string;
      baseUrl?: string;
      headerName?: 'api-subscription-key' | 'X-API-Key';
      apiKey?: string;
      headers?: Record<string, string>;
      body?: BodyInit;
    },
  ): Promise<Response> {
    const baseUrl = (init.baseUrl ?? this.getBaseUrl()).replace(/\/+$/, '');
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const url = `${baseUrl}${normalizedPath}`;
    const headerName = init.headerName ?? 'api-subscription-key';
    const apiKey = init.apiKey ?? this.requireApiKey();
    const maxAttempts = 3;

    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const response = await fetch(url, {
          method: init.method,
          headers: {
            [headerName]: apiKey,
            ...init.headers,
          },
          body: init.body,
          signal: AbortSignal.timeout(this.getTimeoutMs()),
        });

        if (response.ok) {
          return response;
        }

        const errDetail = await this.readSafeErrorMessage(response);
        const requestId =
          response.headers.get('x-request-id') ??
          response.headers.get('request-id') ??
          null;

        this.logger.warn(
          `Sarvam ${init.method} ${normalizedPath} failed (${response.status}, attempt ${attempt}/${maxAttempts}${requestId ? `, requestId=${requestId}` : ''}): ${errDetail}`,
        );

        if (response.status === 401 || response.status === 403) {
          throw new BadGatewayException({
            code: 'SARVAM_AUTH_ERROR',
            message:
              'Sarvam AI authentication failed. Check server-side SARVAM_API_KEY configuration.',
            status: response.status,
            requestId,
          });
        }

        if (RETRYABLE_STATUS_CODES.has(response.status) && attempt < maxAttempts) {
          const retryAfterSec = Number(response.headers.get('retry-after'));
          const delayMs =
            response.status === 429 && Number.isFinite(retryAfterSec) && retryAfterSec > 0
              ? Math.min(2000, retryAfterSec * 1000)
              : attempt * 350;
          await this.sleep(delayMs);
          continue;
        }

        if (response.status === HttpStatus.TOO_MANY_REQUESTS) {
          throw new HttpException(
            {
              code: 'SARVAM_RATE_LIMITED',
              message: 'Sarvam AI rate limit reached. Please wait briefly and try again.',
              status: response.status,
              requestId,
            },
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }

        if (
          response.status === HttpStatus.BAD_REQUEST ||
          response.status === HttpStatus.PAYLOAD_TOO_LARGE ||
          response.status === HttpStatus.UNSUPPORTED_MEDIA_TYPE ||
          response.status === HttpStatus.UNPROCESSABLE_ENTITY
        ) {
          throw new BadRequestException({
            code: 'SARVAM_INVALID_REQUEST',
            message: errDetail,
            status: response.status,
            requestId,
          });
        }

        throw new BadGatewayException({
          code: 'SARVAM_UPSTREAM_ERROR',
          message: `Sarvam AI request failed (${response.status}): ${errDetail}`,
          status: response.status,
          requestId,
        });
      } catch (error) {
        if (error instanceof HttpException) {
          throw error;
        }
        lastError = error;
        if (attempt < maxAttempts) {
          await this.sleep(attempt * 300);
          continue;
        }
      }
    }

    if (
      lastError instanceof Error &&
      (lastError.name === 'TimeoutError' ||
        lastError.name === 'AbortError' ||
        (lastError as { code?: unknown }).code === 'ETIMEDOUT')
    ) {
      throw new GatewayTimeoutException({
        code: 'SARVAM_TIMEOUT',
        message: 'Sarvam AI request timed out. Please retry with a shorter clip.',
      });
    }

    throw new ServiceUnavailableException({
      code: 'SARVAM_UNREACHABLE',
      message: `Unable to reach Sarvam AI service: ${
        lastError instanceof Error ? lastError.message : 'Network error'
      }`,
    });
  }

  private async readSafeErrorMessage(response: Response): Promise<string> {
    try {
      const raw = await response.text();
      if (!raw) {
        return response.statusText || 'Upstream request rejected';
      }
      const parsed = JSON.parse(raw) as {
        message?: unknown;
        error?: unknown;
        detail?: unknown;
      };
      if (typeof parsed.message === 'string') {
        return parsed.message;
      }
      if (parsed.error && typeof parsed.error === 'object' && 'message' in parsed.error) {
        const nestedMsg = (parsed.error as { message?: unknown }).message;
        if (typeof nestedMsg === 'string') {
          return nestedMsg;
        }
      }
      if (typeof parsed.detail === 'string') {
        return parsed.detail;
      }
      return raw.slice(0, 300);
    } catch {
      return response.statusText || 'Upstream request rejected';
    }
  }

  private async sleep(ms: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }
}
