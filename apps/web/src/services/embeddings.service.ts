import type { BookNarrationSegment } from "@/lib/book-parser";
import {
  type BookEmbeddingStatusRecord,
  getBookEmbeddingStatus,
  getBookVectors,
  hashSegmentText,
  setBookEmbeddingStatus,
  type StoredSegmentVector,
  upsertBookVectors,
} from "@/lib/vector-store";

const CLIENT_BATCH_SIZE = 16;

interface EmbeddingsApiResponse {
  model: string;
  dimensions: number;
  embeddings: number[][];
}

interface EmbeddingsApiError {
  error?: {
    message?: string;
  };
}

async function requestEmbeddings(texts: string[]): Promise<EmbeddingsApiResponse> {
  const response = await fetch("/api/sarvam/embeddings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texts }),
  });

  if (!response.ok) {
    const err = (await response.json().catch(() => ({}))) as EmbeddingsApiError;
    throw new Error(err.error?.message || `Embeddings request failed (${response.status}).`);
  }

  return (await response.json()) as EmbeddingsApiResponse;
}

export async function embedQuery(question: string): Promise<number[]> {
  const formatted = `task: search result | query: ${question.trim()}`;
  const res = await requestEmbeddings([formatted]);
  const vec = res.embeddings[0];
  if (!vec || vec.length === 0) {
    throw new Error("Empty query embedding returned.");
  }
  return vec;
}

export async function ensureBookEmbeddings(params: {
  bookId: string;
  segments: BookNarrationSegment[];
  onStatus?: (record: BookEmbeddingStatusRecord) => void;
}): Promise<BookEmbeddingStatusRecord> {
  const { bookId, segments, onStatus } = params;

  if (!bookId || segments.length === 0) {
    const emptyRecord: BookEmbeddingStatusRecord = {
      bookId,
      status: "idle",
      embeddedCount: 0,
      totalCount: 0,
      updatedAt: new Date().toISOString(),
    };
    return emptyRecord;
  }

  const existingVectors = await getBookVectors(bookId);
  const existingMap = new Map(existingVectors.map((v) => [v.segmentId, v.textHash]));

  const missing = segments.filter((seg) => {
    const currentHash = hashSegmentText(seg.text);
    return existingMap.get(seg.id) !== currentHash;
  });

  if (missing.length === 0) {
    const readyRecord: BookEmbeddingStatusRecord = {
      bookId,
      status: "ready",
      embeddedCount: segments.length,
      totalCount: segments.length,
      updatedAt: new Date().toISOString(),
    };
    await setBookEmbeddingStatus(readyRecord);
    onStatus?.(readyRecord);
    return readyRecord;
  }

  let completedCount = segments.length - missing.length;
  const indexingRecord: BookEmbeddingStatusRecord = {
    bookId,
    status: "indexing",
    embeddedCount: completedCount,
    totalCount: segments.length,
    updatedAt: new Date().toISOString(),
  };
  await setBookEmbeddingStatus(indexingRecord);
  onStatus?.(indexingRecord);

  try {
    for (let i = 0; i < missing.length; i += CLIENT_BATCH_SIZE) {
      const batch = missing.slice(i, i + CLIENT_BATCH_SIZE);
      const formattedTexts = batch.map(
        (seg) => `title: ${seg.sectionTitle} | text: ${seg.text}`
      );
      const res = await requestEmbeddings(formattedTexts);

      const now = new Date().toISOString();
      const records: StoredSegmentVector[] = batch.map((seg, idx) => ({
        id: `${bookId}:${seg.id}`,
        bookId,
        segmentId: seg.id,
        segmentIndex: seg.index,
        sectionIndex: seg.sectionIndex,
        sectionTitle: seg.sectionTitle,
        pageNumber: seg.pageNumber,
        textHash: hashSegmentText(seg.text),
        text: seg.text,
        embedding: res.embeddings[idx] ?? [],
        model: res.model,
        createdAt: now,
      }));

      await upsertBookVectors(records);
      completedCount += batch.length;

      const progressRecord: BookEmbeddingStatusRecord = {
        bookId,
        status: completedCount >= segments.length ? "ready" : "indexing",
        embeddedCount: completedCount,
        totalCount: segments.length,
        updatedAt: now,
      };
      await setBookEmbeddingStatus(progressRecord);
      onStatus?.(progressRecord);
    }

    const finalRecord: BookEmbeddingStatusRecord = {
      bookId,
      status: "ready",
      embeddedCount: segments.length,
      totalCount: segments.length,
      updatedAt: new Date().toISOString(),
    };
    await setBookEmbeddingStatus(finalRecord);
    onStatus?.(finalRecord);
    return finalRecord;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to generate book embeddings.";
    const failedRecord: BookEmbeddingStatusRecord = {
      bookId,
      status: completedCount > 0 ? "partial" : "error",
      embeddedCount: completedCount,
      totalCount: segments.length,
      errorMessage: msg,
      updatedAt: new Date().toISOString(),
    };
    await setBookEmbeddingStatus(failedRecord);
    onStatus?.(failedRecord);
    return failedRecord;
  }
}

export { getBookEmbeddingStatus };
