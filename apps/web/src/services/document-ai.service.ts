import {
  DOCUMENT_AI_TERMINAL_STATUSES,
  type DocumentAiLanguage,
  type DocumentAiParsedResult,
  type DocumentAiStatusResponse,
  type DocumentAiSubmitResponse,
} from "@/types";

const DEFAULT_POLL_INTERVAL_MS = 5000;
const MAX_POLL_ATTEMPTS = 60; // ~5 minutes upper bound

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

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

export async function submitPdfForParsing(
  file: File,
  language: DocumentAiLanguage
): Promise<DocumentAiSubmitResponse> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("language", language);

  const response = await fetch("/api/sarvam/doc-ai/parse", {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const err = (await response.json().catch(() => ({}))) as ApiErrorPayload;
    throw new Error(err.error?.message || `Upload failed (${response.status}).`);
  }

  return (await response.json()) as DocumentAiSubmitResponse;
}

export async function pollUntilParsed(
  jobId: string,
  onStatusUpdate: (status: DocumentAiStatusResponse) => void,
  signal?: AbortSignal
): Promise<DocumentAiParsedResult> {
  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
    if (signal?.aborted) {
      throw new DOMException("Polling aborted", "AbortError");
    }

    const statusRes = await fetch(`/api/sarvam/doc-ai/jobs/${encodeURIComponent(jobId)}/status`, {
      cache: "no-store",
      signal,
    });

    if (statusRes.status === 429) {
      const retryAfterSec = Number(statusRes.headers.get("retry-after"));
      const waitMs =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? retryAfterSec * 1000
          : DEFAULT_POLL_INTERVAL_MS * 2;
      await sleep(waitMs, signal);
      continue;
    }

    if (!statusRes.ok) {
      const err = (await statusRes.json().catch(() => ({}))) as ApiErrorPayload;
      throw new Error(err.error?.message || `Status check failed (${statusRes.status}).`);
    }

    const statusData = (await statusRes.json()) as DocumentAiStatusResponse;
    onStatusUpdate(statusData);

    if (DOCUMENT_AI_TERMINAL_STATUSES.includes(statusData.status)) {
      if (statusData.status === "failed" || statusData.status === "rejected") {
        throw new Error(
          statusData.errorMessage ||
            `Sarvam Document AI ${statusData.status} this document. Please check the PDF and retry.`
        );
      }

      const resultsRes = await fetch(
        `/api/sarvam/doc-ai/jobs/${encodeURIComponent(jobId)}/results?status=${encodeURIComponent(statusData.status)}`,
        { cache: "no-store", signal }
      );

      if (!resultsRes.ok) {
        const err = (await resultsRes.json().catch(() => ({}))) as ApiErrorPayload;
        throw new Error(err.error?.message || `Failed to retrieve parsed results.`);
      }

      return (await resultsRes.json()) as DocumentAiParsedResult;
    }

    await sleep(DEFAULT_POLL_INTERVAL_MS, signal);
  }

  throw new Error("Document parsing timed out while waiting for Sarvam Document AI.");
}
