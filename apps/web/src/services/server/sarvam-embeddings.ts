const SARVAM_EMBEDDINGS_ENDPOINT = "https://api.sarvam.ai/v2/embeddings";
export const SARVAM_EMBEDDING_MODEL = "embeddinggemma-2";
export const SARVAM_EMBEDDING_DIMENSIONS = 768;
const BATCH_SIZE = 16;
const MAX_RETRIES_PER_BATCH = 2;

export class SarvamEmbeddingsError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    statusCode = 500,
    code = "EMBEDDINGS_ERROR",
    retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "SarvamEmbeddingsError";
    this.statusCode = statusCode;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

interface SarvamEmbeddingItem {
  object?: string;
  index: number;
  embedding: number[];
}

interface SarvamEmbeddingsApiResponse {
  object?: string;
  data?: SarvamEmbeddingItem[];
  model?: string;
  error?: {
    message?: string;
    code?: string;
  };
  message?: string;
  detail?: string;
}

function getApiKey(): string {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey || apiKey === "your_key_here") {
    throw new SarvamEmbeddingsError(
      "Server is missing SARVAM_API_KEY. Set SARVAM_API_KEY in apps/web/.env.local and restart the dev server.",
      503,
      "SARVAM_API_KEY_MISSING"
    );
  }
  return apiKey;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchBatchEmbeddings(
  batch: string[],
  apiKey: string
): Promise<number[][]> {
  for (let attempt = 0; attempt <= MAX_RETRIES_PER_BATCH; attempt++) {
    const response = await fetch(SARVAM_EMBEDDINGS_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": apiKey,
      },
      body: JSON.stringify({
        model: SARVAM_EMBEDDING_MODEL,
        input: batch,
      }),
      signal: AbortSignal.timeout(30000),
    });

    const payload = (await response.json().catch(() => ({}))) as SarvamEmbeddingsApiResponse;

    if (response.status === 429 && attempt < MAX_RETRIES_PER_BATCH) {
      const retryAfter = Number(response.headers.get("retry-after"));
      const waitMs =
        Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter * 1000
          : 1500 * (attempt + 1);
      await sleep(waitMs);
      continue;
    }

    if (!response.ok) {
      const retryAfter = Number(response.headers.get("retry-after"));
      const msg =
        payload.error?.message ||
        payload.message ||
        payload.detail ||
        `Sarvam Embeddings request failed (${response.status}).`;

      if (response.status >= 500 && attempt < MAX_RETRIES_PER_BATCH) {
        await sleep(1000 * (attempt + 1));
        continue;
      }

      throw new SarvamEmbeddingsError(
        msg,
        response.status === 429
          ? 429
          : response.status >= 400 && response.status < 500
            ? 400
            : 502,
        response.status === 429 ? "RATE_LIMITED" : "SARVAM_EMBEDDINGS_ERROR",
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined
      );
    }

    if (!Array.isArray(payload.data) || payload.data.length !== batch.length) {
      throw new SarvamEmbeddingsError(
        "Sarvam Embeddings API returned an unexpected vector count.",
        502,
        "INVALID_EMBEDDING_RESPONSE"
      );
    }

    const sorted = [...payload.data].sort((a, b) => a.index - b.index);
    const vectors = sorted.map((item) => {
      if (!Array.isArray(item.embedding) || item.embedding.length === 0) {
        throw new SarvamEmbeddingsError(
          "Sarvam Embeddings API returned an empty vector.",
          502,
          "EMPTY_EMBEDDING_VECTOR"
        );
      }
      return item.embedding;
    });

    return vectors;
  }

  throw new SarvamEmbeddingsError("Sarvam Embeddings batch failed after retries.", 502);
}

export async function generateSarvamEmbeddings(texts: string[]): Promise<number[][]> {
  const apiKey = getApiKey();
  const allVectors: number[][] = [];

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    const batchVectors = await fetchBatchEmbeddings(batch, apiKey);
    allVectors.push(...batchVectors);
  }

  return allVectors;
}
