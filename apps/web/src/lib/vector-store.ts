export type BookEmbeddingStatus = "idle" | "indexing" | "ready" | "partial" | "error";

export interface StoredSegmentVector {
  id: string; // `${bookId}:${segmentId}`
  bookId: string;
  segmentId: string;
  segmentIndex: number;
  sectionIndex: number;
  sectionTitle: string;
  pageNumber: number | null;
  textHash: string;
  text: string;
  embedding: number[];
  model: string;
  createdAt: string;
}

export interface BookEmbeddingStatusRecord {
  bookId: string;
  status: BookEmbeddingStatus;
  embeddedCount: number;
  totalCount: number;
  errorMessage?: string;
  updatedAt: string;
}

const DB_NAME = "reamora-vectors-v1";
const DB_VERSION = 1;
const VECTORS_STORE = "segment_embeddings";
const STATUS_STORE = "book_embedding_status";

export function hashSegmentText(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < len; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function openVectorDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available in this environment."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(VECTORS_STORE)) {
        const store = db.createObjectStore(VECTORS_STORE, { keyPath: "id" });
        store.createIndex("bookId", "bookId", { unique: false });
      }
      if (!db.objectStoreNames.contains(STATUS_STORE)) {
        db.createObjectStore(STATUS_STORE, { keyPath: "bookId" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB."));
  });
}

export async function getBookVectors(bookId: string): Promise<StoredSegmentVector[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await openVectorDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VECTORS_STORE, "readonly");
    const index = tx.objectStore(VECTORS_STORE).index("bookId");
    const req = index.getAll(IDBKeyRange.only(bookId));
    req.onsuccess = () => resolve((req.result as StoredSegmentVector[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error("Failed to read vectors."));
    tx.oncomplete = () => db.close();
  });
}

export async function upsertBookVectors(vectors: StoredSegmentVector[]): Promise<void> {
  if (typeof indexedDB === "undefined" || vectors.length === 0) return;
  const db = await openVectorDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VECTORS_STORE, "readwrite");
    const store = tx.objectStore(VECTORS_STORE);
    for (const vec of vectors) {
      store.put(vec);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Failed to store vectors."));
    };
  });
}

export async function getBookEmbeddingStatus(
  bookId: string
): Promise<BookEmbeddingStatusRecord | null> {
  if (typeof indexedDB === "undefined") return null;
  const db = await openVectorDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STATUS_STORE, "readonly");
    const req = tx.objectStore(STATUS_STORE).get(bookId);
    req.onsuccess = () => resolve((req.result as BookEmbeddingStatusRecord | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error("Failed to read embedding status."));
    tx.oncomplete = () => db.close();
  });
}

export async function setBookEmbeddingStatus(record: BookEmbeddingStatusRecord): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openVectorDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STATUS_STORE, "readwrite");
    tx.objectStore(STATUS_STORE).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Failed to update embedding status."));
    };
  });
}
