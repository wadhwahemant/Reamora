import { apiFetch, getApiBaseUrl } from "@/lib/api/client";
import { isDevPreviewSession } from "@/lib/dev-preview-session";
import { getSupabaseAccessToken } from "@/lib/supabase/client";
import { mockBooks, mockChapters, mockTextSegments } from "@/mocks";
import type {
  Book,
  Chapter,
  DocumentAiLanguage,
  DocumentAiStatusResponse,
  TextSegment,
} from "@/types";
import type {
  ECollectionItem,
  ECollectionListResponse,
  ILibraryService,
  ListBooksParams,
  ParseECollectionInput,
  ParseECollectionResult,
  UploadBookInput,
} from "../interfaces/library.service";

interface ApiBookResponse {
  id: string;
  userId: string;
  title: string;
  author: string | null;
  description: string | null;
  isbn: string | null;
  publisher: string | null;
  language: string;
  coverUrl: string | null;
  originalFileKey: string;
  fileName: string;
  fileSize: number;
  totalPages: number | null;
  totalChapters?: number;
  estimatedDurationSeconds?: number;
  processingStatus: Book["processingStatus"];
  processingError: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ApiListBooksResponse {
  books: ApiBookResponse[];
  pagination: {
    page: number;
    limit: number;
    total: number;
  };
}

interface ApiChapterResponse {
  id: string;
  bookId: string;
  title: string;
  chapterNumber: number;
  startPage: number;
  endPage: number;
  startSegmentId: string | null;
  endSegmentId: string | null;
}

interface ApiSegmentResponse {
  id: string;
  bookId: string;
  chapterId: string | null;
  chapterTitle?: string;
  chapterNumber?: number;
  pageNumber: number;
  segmentIndex: number;
  text: string;
  wordCount: number;
  characterCount: number;
}

export interface InspectBookMetadataResult {
  format: "PDF" | "EPUB" | "TXT";
  title: string | null;
  author: string | null;
  language: string | null;
  publisher: string | null;
  description: string | null;
  pageCount: number | null;
  coverDataUrl: string | null;
  coverSource: "embedded" | "generated" | "none";
  hasExtractableText: boolean;
}

export interface GenerateNarrationResponse {
  id: string;
  bookId: string;
  chapterId: string | null;
  textSegmentId: string;
  narratorId: string;
  provider: string;
  model: string;
  generationStatus: string;
  characterCount: number;
  storageKey: string | null;
  audioUrl: string | null;
  streamUrl: string | null;
  expiresAt: string | null;
  cached: boolean;
  emotion?: {
    emotion: string;
    intensity?: string;
    delivery?: string;
    isDialogue?: boolean;
    speaker?: string | null;
    source?: string;
  } | null;
}

export interface DocAiFinalizeResponse {
  jobId: string;
  bookId: string;
  title: string;
  markdown: string;
  pageCount: number | null;
  sectionCount: number;
  segmentsSaved: number;
  embeddingsGenerated: number;
}

function mapApiBook(row: ApiBookResponse): Book {
  const totalPages = row.totalPages ?? 0;
  const totalChapters =
    typeof row.totalChapters === "number" && row.totalChapters >= 0
      ? row.totalChapters
      : 0;
  const estimatedDurationSeconds =
    typeof row.estimatedDurationSeconds === "number" && row.estimatedDurationSeconds >= 0
      ? row.estimatedDurationSeconds
      : totalPages > 0
        ? totalPages * 90
        : 0;

  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    author: row.author ?? "Unknown Author",
    description: row.description,
    isbn: row.isbn,
    publisher: row.publisher,
    language: row.language,
    coverUrl: row.coverUrl,
    fileName: row.fileName,
    fileSize: row.fileSize,
    totalPages,
    totalChapters,
    estimatedDurationSeconds,
    processingStatus: row.processingStatus,
    processingError: row.processingError,
    categories: ["Uploaded"],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class LibraryRestService implements ILibraryService {
  async listBooks(params?: ListBooksParams): Promise<Book[]> {
    if (isDevPreviewSession()) {
      if (!params?.search) return [...mockBooks];
      const q = params.search.toLowerCase();
      return mockBooks.filter(
        (b) => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)
      );
    }

    const searchParams = new URLSearchParams();
    searchParams.set("limit", "50");
    if (params?.search) {
      searchParams.set("search", params.search);
    }

    const res = await apiFetch<ApiListBooksResponse>(`/books?${searchParams.toString()}`);
    return res.books.map(mapApiBook);
  }

  async updateBookMetadata(
    bookId: string,
    payload: { title?: string; author?: string | null; language?: string }
  ): Promise<Book> {
    const row = await apiFetch<ApiBookResponse>(`/books/${encodeURIComponent(bookId)}`, {
      method: "PATCH",
      body: payload,
    });
    return mapApiBook(row);
  }

  async getBookById(bookId: string): Promise<Book> {
    if (isDevPreviewSession()) {
      const found = mockBooks.find((b) => b.id === bookId);
      if (!found) throw new Error("Book not found in Dev Preview.");
      return { ...found };
    }
    const res = await apiFetch<ApiBookResponse>(`/books/${encodeURIComponent(bookId)}`);
    return mapApiBook(res);
  }

  async getBookChapters(bookId: string): Promise<Chapter[]> {
    if (isDevPreviewSession()) {
      return mockChapters.filter((ch) => ch.bookId === bookId);
    }
    const rows = await apiFetch<ApiChapterResponse[]>(
      `/books/${encodeURIComponent(bookId)}/chapters`
    );
    return rows.map((ch) => ({
      id: ch.id,
      bookId: ch.bookId,
      title: ch.title,
      chapterNumber: ch.chapterNumber,
      startPage: ch.startPage,
      endPage: ch.endPage,
      startSegmentId: ch.startSegmentId,
      endSegmentId: ch.endSegmentId,
      estimatedDurationSeconds: 300,
    }));
  }

  async getBookSegments(bookId: string, chapterId?: string): Promise<TextSegment[]> {
    if (isDevPreviewSession()) {
      return mockTextSegments.filter(
        (seg) => seg.bookId === bookId && (!chapterId || seg.chapterId === chapterId)
      );
    }
    const qs = chapterId ? `?chapterId=${encodeURIComponent(chapterId)}` : "";
    const rows = await apiFetch<ApiSegmentResponse[]>(
      `/books/${encodeURIComponent(bookId)}/segments${qs}`
    );
    return rows.map((seg) => ({
      id: seg.id,
      bookId: seg.bookId,
      chapterId: seg.chapterId,
      pageNumber: seg.pageNumber ?? 1,
      segmentIndex: seg.segmentIndex,
      text: seg.text,
      wordCount: seg.wordCount,
      characterCount: seg.characterCount,
      estimatedDurationSeconds: Math.max(4, Math.round(seg.wordCount / 2.5)),
    }));
  }

  async inspectBookMetadata(
    file: File,
    signal?: AbortSignal
  ): Promise<InspectBookMetadataResult> {
    const formData = new FormData();
    formData.append("file", file, file.name);
    return apiFetch<InspectBookMetadataResult>("/books/inspect", {
      method: "POST",
      body: formData,
      signal,
    });
  }

  async uploadBook(
    input: UploadBookInput & { file?: File; language?: DocumentAiLanguage }
  ): Promise<Book> {
    if (input.file) {
      const formData = new FormData();
      formData.append("file", input.file, input.file.name);
      if (input.title) formData.append("title", input.title);
      if (input.author) formData.append("author", input.author);
      if (input.language) formData.append("language", input.language);

      const created = await apiFetch<ApiBookResponse>("/books/upload", {
        method: "POST",
        body: formData,
      });
      return mapApiBook(created);
    }

    const signed = await apiFetch<{ bookId: string; storageKey: string }>("/books/upload-url", {
      method: "POST",
      body: {
        fileName: input.fileName,
        fileSize: input.fileSize,
      },
    });

    const created = await apiFetch<ApiBookResponse>("/books", {
      method: "POST",
      body: {
        id: signed.bookId,
        title: input.title || input.fileName.replace(/\.(pdf|epub|txt)$/i, ""),
        author: input.author || null,
        language: input.language || "en-IN",
        originalFileKey: signed.storageKey,
        fileName: input.fileName,
        fileSize: input.fileSize,
      },
    });

    return mapApiBook(created);
  }

  async deleteBook(bookId: string): Promise<void> {
    if (isDevPreviewSession()) return;
    await apiFetch<{ id: string; deleted: boolean }>(`/books/${encodeURIComponent(bookId)}`, {
      method: "DELETE",
    });
  }

  async listECollection(): Promise<ECollectionListResponse> {
    return apiFetch<ECollectionListResponse>("/e-collection");
  }

  async uploadToECollection(file: File): Promise<ECollectionItem> {
    const formData = new FormData();
    formData.append("file", file, file.name);
    return apiFetch<ECollectionItem>("/e-collection/upload", {
      method: "POST",
      body: formData,
    });
  }

  async parseECollectionPdf(
    fileName: string,
    options?: ParseECollectionInput
  ): Promise<ParseECollectionResult> {
    return apiFetch<ParseECollectionResult>(
      `/e-collection/${encodeURIComponent(fileName)}/parse`,
      {
        method: "POST",
        body: {
          language: options?.language ?? "en-IN",
          ...(options?.title ? { title: options.title } : {}),
          ...(options?.author ? { author: options.author } : {}),
          forceReparse: Boolean(options?.forceReparse),
          ...(options?.contentType ? { contentType: options.contentType } : {}),
          ...(typeof options?.digitalText === "boolean"
            ? { digitalText: options.digitalText }
            : {}),
        },
      }
    );
  }

  async fetchECollectionPdfUrl(fileName: string): Promise<string> {
    const token = await getSupabaseAccessToken();
    const res = await fetch(
      `${getApiBaseUrl()}/e-collection/${encodeURIComponent(fileName)}/pdf`,
      {
        method: "GET",
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }
    );
    if (!res.ok) {
      throw new Error("Could not load PDF preview from E-Collection folder.");
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }

  async submitParseJob(
    bookId: string,
    language: DocumentAiLanguage,
    ocrOptions?: {
      contentType?: "printed" | "handwritten" | "mixed";
      digitalText?: boolean;
    }
  ): Promise<{ jobId: string; status: string; bookId: string }> {
    return apiFetch<{ jobId: string; status: string; bookId: string }>(
      `/books/${encodeURIComponent(bookId)}/parse`,
      {
        method: "POST",
        body: {
          language,
          ...(ocrOptions?.contentType ? { contentType: ocrOptions.contentType } : {}),
          ...(typeof ocrOptions?.digitalText === "boolean"
            ? { digitalText: ocrOptions.digitalText }
            : {}),
        },
      }
    );
  }

  async getParseJobStatus(jobId: string, signal?: AbortSignal): Promise<DocumentAiStatusResponse> {
    return apiFetch<DocumentAiStatusResponse>(
      `/doc-ai/jobs/${encodeURIComponent(jobId)}/status`,
      { signal }
    );
  }

  async finalizeParseJob(
    jobId: string,
    bookId: string,
    generateEmbeddings = true
  ): Promise<DocAiFinalizeResponse> {
    return apiFetch<DocAiFinalizeResponse>(
      `/doc-ai/jobs/${encodeURIComponent(jobId)}/finalize`,
      {
        method: "POST",
        body: { bookId, generateEmbeddings },
      }
    );
  }

  async processTextBook(
    bookId: string
  ): Promise<DocAiFinalizeResponse & { author?: string | null }> {
    return apiFetch<DocAiFinalizeResponse & { author?: string | null }>(
      `/books/${encodeURIComponent(bookId)}/process-text`,
      { method: "POST" }
    );
  }

  async saveManualSegments(
    bookId: string,
    segments: Array<{
      segmentIndex: number;
      text: string;
      pageNumber?: number;
      chapterNumber?: number;
      chapterTitle?: string;
    }>,
    generateEmbeddings = true
  ): Promise<{ bookId: string; segmentsSaved: number; embeddingsGenerated: number }> {
    return apiFetch(`/books/${encodeURIComponent(bookId)}/segments`, {
      method: "POST",
      body: { segments, generateEmbeddings },
    });
  }

  async generateSegmentNarration(
    bookId: string,
    params: { textSegmentId: string; narratorId?: string; speed?: number; language?: string },
    signal?: AbortSignal
  ): Promise<GenerateNarrationResponse> {
    if (isDevPreviewSession()) {
      throw new Error(
        "Live Sarvam AI narration requires backend authentication (unavailable in Dev Preview)."
      );
    }
    return apiFetch<GenerateNarrationResponse>(
      `/books/${encodeURIComponent(bookId)}/narration`,
      {
        method: "POST",
        body: params,
        signal,
      }
    );
  }

  async preparePredictiveNarration(
    bookId: string,
    params: {
      currentSegmentId: string;
      narratorId?: string;
      speed?: number;
      language?: string;
      lookaheadWindow?: number;
      pregenerateAudio?: boolean;
      pregenerateCount?: number;
    },
    signal?: AbortSignal
  ): Promise<{
    scheduled: boolean;
    epoch: number;
    lookaheadSegmentIds: string[];
    pregenSegmentIds: string[];
    skippedDuplicateIds: string[];
  } | null> {
    if (isDevPreviewSession()) {
      return null;
    }
    return apiFetch(`/books/${encodeURIComponent(bookId)}/narration/predictive/prepare`, {
      method: "POST",
      body: params,
      signal,
    });
  }

  async cancelPredictiveNarration(
    bookId: string,
    reason = "navigation"
  ): Promise<{ cancelled: number } | null> {
    if (isDevPreviewSession()) {
      return null;
    }
    return apiFetch(`/books/${encodeURIComponent(bookId)}/narration/predictive/cancel`, {
      method: "POST",
      body: { reason },
    });
  }

  async explainSegment(
    bookId: string,
    segmentId: string,
    narratorId?: string
  ): Promise<{
    segmentId: string;
    explanation: string;
    audioUrl: string | null;
    narratorName: string | null;
  }> {
    return apiFetch(`/books/${encodeURIComponent(bookId)}/segments/${encodeURIComponent(segmentId)}/explain`, {
      method: "POST",
      body: narratorId ? { narratorId } : {},
    });
  }

  async evaluateNarratorReaction(
    bookId: string,
    params: {
      textSegmentId: string;
      narratorId?: string;
      chattiness?: "NONE" | "MEDIUM" | "MORE";
      speed?: number;
    }
  ): Promise<{
    eligible: boolean;
    chattiness: "NONE" | "MEDIUM" | "MORE";
    reason: string;
    cached: boolean;
    reaction: {
      id: string;
      bookId: string;
      textSegmentId: string;
      segmentIndex: number;
      narratorId: string;
      chattinessLevel: "NONE" | "MEDIUM" | "MORE";
      reactionType: string;
      importance: number;
      reactionText: string;
      emotion: string;
      recommendedTiming: string;
      audioUrl: string | null;
      expiresAt: string | null;
      createdAt: string;
    } | null;
  }> {
    if (isDevPreviewSession()) {
      return {
        eligible: false,
        chattiness: params.chattiness ?? "MEDIUM",
        reason: "DEV_PREVIEW_OFFLINE",
        cached: false,
        reaction: null,
      };
    }
    return apiFetch(`/books/${encodeURIComponent(bookId)}/reactions/evaluate`, {
      method: "POST",
      body: params,
    });
  }
}
