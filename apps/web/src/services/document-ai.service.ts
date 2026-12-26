import { parseMarkdownToBookSegments } from "@/lib/book-parser";
import type {
  DocumentAiLanguage,
  DocumentAiParsedResult,
  DocumentAiStatusResponse,
  DocumentAiSubmitResponse,
} from "@/types";
import { DOCUMENT_AI_TERMINAL_STATUSES } from "@/types";
import { LibraryRestService } from "./rest/library.rest";

const DEFAULT_POLL_INTERVAL_MS = 4000;
const MAX_POLL_ATTEMPTS = 60;
const libraryRest = new LibraryRestService();

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Polling aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Polling aborted", "AbortError"));
      },
      { once: true }
    );
  });
}

export type DocumentOcrMode = "auto" | "digital" | "scanned_printed" | "handwritten" | "mixed";

export function resolveOcrParseOptions(mode?: DocumentOcrMode): {
  contentType?: "printed" | "handwritten" | "mixed";
  digitalText?: boolean;
} {
  switch (mode) {
    case "digital":
      return { contentType: "printed", digitalText: true };
    case "scanned_printed":
      return { contentType: "printed", digitalText: false };
    case "handwritten":
      return { contentType: "handwritten", digitalText: false };
    case "mixed":
      return { contentType: "mixed", digitalText: false };
    default:
      return {};
  }
}

export async function uploadAndSubmitPdfForParsing(params: {
  file: File;
  title?: string;
  author?: string;
  language: DocumentAiLanguage;
  ocrMode?: DocumentOcrMode;
}): Promise<
  DocumentAiSubmitResponse & {
    bookId: string;
    author: string | null;
    coverUrl: string | null;
    resolvedTitle: string;
  }
> {
  const uploadedBook = await libraryRest.uploadBook({
    fileName: params.file.name,
    fileSize: params.file.size,
    title: params.title,
    author: params.author,
    file: params.file,
    language: params.language,
  });

  const job = await libraryRest.submitParseJob(
    uploadedBook.id,
    params.language,
    resolveOcrParseOptions(params.ocrMode)
  );

  return {
    jobId: job.jobId,
    bookId: uploadedBook.id,
    author: uploadedBook.author,
    coverUrl: uploadedBook.coverUrl,
    resolvedTitle: uploadedBook.title,
    status: (job.status as DocumentAiSubmitResponse["status"]) || "processing",
    fileName: uploadedBook.fileName,
    language: params.language,
  };
}

export async function uploadAndProcessTextBook(params: {
  file: File;
  title?: string;
  author?: string;
  language: DocumentAiLanguage;
}): Promise<
  DocumentAiParsedResult & {
    bookId: string;
    author: string | null;
    coverUrl: string | null;
    segmentsSaved: number;
  }
> {
  const uploadedBook = await libraryRest.uploadBook({
    fileName: params.file.name,
    fileSize: params.file.size,
    title: params.title,
    author: params.author,
    file: params.file,
    language: params.language,
  });

  const processed = await libraryRest.processTextBook(uploadedBook.id);

  return {
    jobId: processed.jobId,
    bookId: processed.bookId,
    status: "completed",
    title: processed.title || uploadedBook.title,
    author: processed.author ?? uploadedBook.author ?? null,
    coverUrl: uploadedBook.coverUrl,
    markdown: processed.markdown,
    pageCount: processed.pageCount,
    sectionCount: processed.sectionCount,
    segmentsSaved: processed.segmentsSaved,
  };
}

export async function pollUntilParsed(
  jobId: string,
  bookId: string,
  onStatusUpdate: (status: DocumentAiStatusResponse) => void,
  signal?: AbortSignal
): Promise<DocumentAiParsedResult & { bookId: string; segmentsSaved: number }> {
  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
    if (signal?.aborted) {
      throw new DOMException("Polling aborted", "AbortError");
    }

    const statusData = await libraryRest.getParseJobStatus(jobId, signal);
    onStatusUpdate(statusData);

    if (DOCUMENT_AI_TERMINAL_STATUSES.includes(statusData.status)) {
      if (statusData.status === "failed" || statusData.status === "rejected") {
        throw new Error(
          statusData.errorMessage ||
            `Sarvam Document AI ${statusData.status} this document. Please check the PDF and retry.`
        );
      }

      onStatusUpdate({
        ...statusData,
        status: "running",
        progressPercentage: 92,
      });

      const finalized = await libraryRest.finalizeParseJob(jobId, bookId, true);
      return {
        jobId: finalized.jobId,
        bookId: finalized.bookId,
        status: statusData.status,
        title: finalized.title,
        markdown: finalized.markdown,
        pageCount: finalized.pageCount,
        sectionCount: finalized.sectionCount,
        segmentsSaved: finalized.segmentsSaved,
      };
    }

    await sleep(DEFAULT_POLL_INTERVAL_MS, signal);
  }

  throw new Error("Sarvam Document AI parsing timed out. Please retry shortly.");
}

export { parseMarkdownToBookSegments };
