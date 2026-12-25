import { BadGatewayException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SarvamHttpService } from '../sarvam-http.service.js';
import {
  EMBEDDING_DIMENSIONS,
  type SarvamEmbeddingInput,
  type SarvamEmbeddingResult,
} from '../sarvam.types.js';

interface SarvamEmbeddingsResponse {
  model?: string;
  data?: Array<{
    embedding?: number[];
    index?: number;
  }>;
  embeddings?: number[][];
}

export function formatQueryForEmbeddingGemma(query: string): string {
  return `task: search result | query: ${query.trim()}`;
}

export function formatDocumentForEmbeddingGemma(text: string, title?: string): string {
  const safeTitle = title?.trim() || 'none';
  return `title: ${safeTitle} | text: ${text.trim()}`;
}

export function toPgVectorLiteral(vector: number[]): string {
  if (vector.length !== EMBEDDING_DIMENSIONS) {
    throw new BadGatewayException({
      code: 'INVALID_EMBEDDING_DIMENSION',
      message: `Expected ${EMBEDDING_DIMENSIONS}-dimensional vector, received ${vector.length}.`,
    });
  }
  const formatted = vector.map((val) => {
    if (!Number.isFinite(val)) {
      throw new BadGatewayException({
        code: 'INVALID_EMBEDDING_VALUE',
        message: 'Embedding vector contains non-finite values.',
      });
    }
    return String(val);
  });
  return `[${formatted.join(',')}]`;
}

@Injectable()
export class SarvamEmbeddingsService {
  constructor(
    private readonly sarvamHttp: SarvamHttpService,
    private readonly configService: ConfigService,
  ) {}

  getDefaultModel(): string {
    return this.configService.get<string>('SARVAM_EMBEDDING_MODEL') ?? 'embeddinggemma-2';
  }

  async generateEmbedding(input: SarvamEmbeddingInput): Promise<SarvamEmbeddingResult> {
    const model = input.model ?? this.getDefaultModel();
    const formattedInput = input.isQuery
      ? formatQueryForEmbeddingGemma(input.text)
      : formatDocumentForEmbeddingGemma(input.text, input.title);
    const startedAt = Date.now();

    try {
      const response = await this.sarvamHttp.postJson<SarvamEmbeddingsResponse>('/v2/embeddings', {
        model,
        input: [formattedInput],
      });

      const vector = response.data?.[0]?.embedding ?? response.embeddings?.[0];
      if (!Array.isArray(vector) || vector.length !== EMBEDDING_DIMENSIONS) {
        throw new BadGatewayException({
          code: 'SARVAM_INVALID_EMBEDDING',
          message: `Sarvam Embeddings returned invalid vector length (${vector?.length ?? 0}).`,
        });
      }

      const latencyMs = Date.now() - startedAt;
      await this.sarvamHttp.recordAiLog({
        userId: input.userId,
        bookId: input.bookId,
        feature: 'EMBEDDINGS',
        model: response.model ?? model,
        status: 'SUCCESS',
        inputUnits: formattedInput.length,
        outputUnits: vector.length,
        latencyMs,
      });

      return {
        embedding: vector,
        model: response.model ?? model,
        latencyMs,
      };
    } catch (error) {
      await this.sarvamHttp.recordAiLog({
        userId: input.userId,
        bookId: input.bookId,
        feature: 'EMBEDDINGS',
        model,
        status: 'FAILED',
        inputUnits: formattedInput.length,
        latencyMs: Date.now() - startedAt,
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  async embedQuery(
    query: string,
    context?: { userId?: string; bookId?: string },
  ): Promise<SarvamEmbeddingResult> {
    return this.generateEmbedding({
      text: query,
      isQuery: true,
      userId: context?.userId,
      bookId: context?.bookId,
    });
  }

  async generateEmbeddingsBatch(params: {
    texts: string[];
    title?: string;
    model?: string;
    userId?: string;
    bookId?: string;
  }): Promise<{ embeddings: number[][]; model: string }> {
    if (params.texts.length === 0) {
      return { embeddings: [], model: params.model ?? this.getDefaultModel() };
    }

    const model = params.model ?? this.getDefaultModel();
    const formatted = params.texts.map((text) =>
      formatDocumentForEmbeddingGemma(text, params.title),
    );
    const startedAt = Date.now();

    try {
      const response = await this.sarvamHttp.postJson<SarvamEmbeddingsResponse>('/v2/embeddings', {
        model,
        input: formatted,
      });

      let vectors: number[][] = [];
      if (Array.isArray(response.data) && response.data.length === formatted.length) {
        vectors = [...response.data]
          .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
          .map((item) => item.embedding ?? []);
      } else if (
        Array.isArray(response.embeddings) &&
        response.embeddings.length === formatted.length
      ) {
        vectors = response.embeddings;
      }

      if (
        vectors.length !== formatted.length ||
        vectors.some((v) => !Array.isArray(v) || v.length !== EMBEDDING_DIMENSIONS)
      ) {
        throw new BadGatewayException({
          code: 'SARVAM_INVALID_EMBEDDING_BATCH',
          message: `Sarvam Embeddings returned invalid batch response (${vectors.length}/${formatted.length}).`,
        });
      }

      await this.sarvamHttp.recordAiLog({
        userId: params.userId,
        bookId: params.bookId,
        feature: 'EMBEDDINGS',
        model: response.model ?? model,
        status: 'SUCCESS',
        inputUnits: formatted.reduce((acc, s) => acc + s.length, 0),
        outputUnits: vectors.length * EMBEDDING_DIMENSIONS,
        latencyMs: Date.now() - startedAt,
        metadata: { batchSize: vectors.length },
      });

      return {
        embeddings: vectors,
        model: response.model ?? model,
      };
    } catch (error) {
      await this.sarvamHttp.recordAiLog({
        userId: params.userId,
        bookId: params.bookId,
        feature: 'EMBEDDINGS',
        model,
        status: 'FAILED',
        inputUnits: formatted.length,
        latencyMs: Date.now() - startedAt,
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}
