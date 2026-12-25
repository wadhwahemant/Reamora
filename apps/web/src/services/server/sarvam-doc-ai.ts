import { extractZipEntries } from "@/lib/zip";
import type {
  DocumentAiJobStatus,
  DocumentAiLanguage,
  DocumentAiParsedResult,
  DocumentAiStatusResponse,
  DocumentAiSubmitResponse,
} from "@/types";

const SARVAM_DOC_AI_BASE = "https://api.sarvam.ai/doc-ai/v1/job";
export const MAX_PDF_FILE_BYTES = 100 * 1024 * 1024; // 100 MiB
export const MAX_PARSE_PAGES = 20;

export class SarvamDocAiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly retryAfterSeconds?: number;

  constructor(message: string, statusCode = 500, code = "DOC_AI_ERROR", retryAfterSeconds?: number) {
    super(message);
    this.name = "SarvamDocAiError";
    this.statusCode = statusCode;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function getApiKey(): string {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey || apiKey === "your_key_here") {
    throw new SarvamDocAiError(
      "Server is missing SARVAM_API_KEY. Set SARVAM_API_KEY in apps/web/.env.local and restart the dev server.",
      503,
      "SARVAM_API_KEY_MISSING"
    );
  }
  return apiKey;
}

/**
 * Lightweight heuristic PDF page counter for the 20-page limit guard.
 * Returns null if page count cannot be reliably inferred without a full parser.
 */
export function estimatePdfPageCount(buffer: Buffer): number | null {
  const text = buffer.toString("latin1");
  const matches = text.match(/\/Type\s*\/Page\b(?!s)/g);
  if (matches && matches.length > 0) {
    return matches.length;
  }
  return null;
}

function normalizeStatus(raw: string | undefined): DocumentAiJobStatus {
  const val = (raw ?? "processing").toLowerCase();
  switch (val) {
    case "queued":
    case "pending":
    case "processing":
    case "running":
    case "completed":
    case "partially_completed":
    case "failed":
    case "rejected":
      return val;
    default:
      return "processing";
  }
}

function extractUpstreamErrorMessage(payload: Record<string, unknown>, fallback: string): string {
  const errObj = payload.error as Record<string, unknown> | undefined;
  if (typeof errObj?.message === "string" && errObj.message) return errObj.message;
  if (typeof payload.message === "string" && payload.message) return payload.message;
  if (typeof payload.detail === "string" && payload.detail) return payload.detail;
  return fallback;
}

export async function submitDocumentParseJob(
  file: File,
  language: DocumentAiLanguage
): Promise<DocumentAiSubmitResponse> {
  const apiKey = getApiKey();

  const formData = new FormData();
  formData.append("file", file, file.name);
  formData.append("language", language);
  formData.append("output_format", "md");

  const response = await fetch(`${SARVAM_DOC_AI_BASE}/parse`, {
    method: "POST",
    headers: {
      "api-subscription-key": apiKey,
    },
    body: formData,
  });

  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;

  if (!response.ok) {
    const retryAfter = Number(response.headers.get("retry-after"));
    throw new SarvamDocAiError(
      extractUpstreamErrorMessage(payload, `Sarvam Document AI submission failed (${response.status}).`),
      response.status === 429 ? 429 : response.status >= 400 && response.status < 500 ? 400 : 502,
      response.status === 429 ? "RATE_LIMITED" : "SARVAM_SUBMIT_FAILED",
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined
    );
  }

  const jobId = (payload.job_id as string | undefined) || (payload.id as string | undefined);
  if (!jobId) {
    throw new SarvamDocAiError(
      "Sarvam Document AI did not return a job_id.",
      502,
      "MISSING_JOB_ID"
    );
  }

  return {
    jobId,
    status: normalizeStatus(payload.status as string | undefined),
    fileName: file.name,
    language,
  };
}

export async function getDocumentJobStatus(jobId: string): Promise<DocumentAiStatusResponse> {
  const apiKey = getApiKey();

  const response = await fetch(`${SARVAM_DOC_AI_BASE}/${encodeURIComponent(jobId)}/status`, {
    method: "GET",
    headers: {
      "api-subscription-key": apiKey,
    },
    cache: "no-store",
  });

  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;

  if (!response.ok) {
    const retryAfter = Number(response.headers.get("retry-after"));
    throw new SarvamDocAiError(
      extractUpstreamErrorMessage(payload, `Failed to check job status (${response.status}).`),
      response.status === 429 ? 429 : response.status === 404 ? 404 : 502,
      response.status === 429 ? "RATE_LIMITED" : "SARVAM_STATUS_FAILED",
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined
    );
  }

  const status = normalizeStatus(payload.status as string | undefined);
  const progress =
    typeof payload.progress === "number"
      ? payload.progress
      : typeof payload.progress_percentage === "number"
        ? payload.progress_percentage
        : undefined;

  return {
    jobId,
    status,
    progressPercentage: progress,
    totalPages: typeof payload.total_pages === "number" ? payload.total_pages : undefined,
    processedPages:
      typeof payload.processed_pages === "number" ? payload.processed_pages : undefined,
    errorMessage:
      typeof payload.error_message === "string"
        ? payload.error_message
        : typeof payload.error === "string"
          ? payload.error
          : undefined,
  };
}

function countMarkdownSections(markdown: string): number {
  const headings = markdown.match(/^#{1,6}\s+.+$/gm);
  return headings ? headings.length : 0;
}

function extractTitleFromMarkdown(markdown: string, fallback = "Parsed Document"): string {
  const match = markdown.match(/^#\s+(.+)$/m);
  return match?.[1]?.trim() || fallback;
}

export async function getDocumentJobResults(
  jobId: string,
  status: DocumentAiJobStatus = "completed"
): Promise<DocumentAiParsedResult> {
  const apiKey = getApiKey();

  // 1. Try download-url first so we get the primary .md file and manifest.json metadata
  const dlResponse = await fetch(
    `${SARVAM_DOC_AI_BASE}/${encodeURIComponent(jobId)}/download-url`,
    {
      method: "GET",
      headers: {
        "api-subscription-key": apiKey,
      },
      cache: "no-store",
    }
  );

  if (dlResponse.ok) {
    const dlData = (await dlResponse.json().catch(() => ({}))) as {
      url?: string;
      headers?: Record<string, string>;
    };

    if (dlData.url) {
      const archiveRes = await fetch(dlData.url, {
        method: "GET",
        headers: dlData.headers ?? {},
        cache: "no-store",
      });

      if (archiveRes.ok) {
        const arrayBuf = await archiveRes.arrayBuffer();
        const buf = Buffer.from(arrayBuf);
        const contentType = archiveRes.headers.get("content-type") ?? "";

        // Check for ZIP magic bytes PK\x03\x04
        if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b) {
          const entries = extractZipEntries(buf);
          const mdEntry = entries.find((e) => e.fileName.toLowerCase().endsWith(".md"));
          const manifestEntry = entries.find((e) =>
            e.fileName.toLowerCase().endsWith("manifest.json")
          );
          const pageMetaEntries = entries.filter((e) =>
            /metadata\/page_\d+\.json$/i.test(e.fileName)
          );

          let pageCount: number | null = pageMetaEntries.length > 0 ? pageMetaEntries.length : null;
          let manifestTitle: string | undefined;

          if (manifestEntry) {
            try {
              const manifest = JSON.parse(manifestEntry.content.toString("utf8")) as Record<
                string,
                unknown
              >;
              if (typeof manifest.total_pages === "number") {
                pageCount = manifest.total_pages;
              } else if (typeof manifest.page_count === "number") {
                pageCount = manifest.page_count;
              }
              if (typeof manifest.source_file === "string") {
                manifestTitle = manifest.source_file.replace(/\.pdf$/i, "");
              }
            } catch {
              // Ignore malformed manifest
            }
          }

          if (mdEntry) {
            const markdown = mdEntry.content.toString("utf8").trim();
            return {
              jobId,
              status,
              title: extractTitleFromMarkdown(markdown, manifestTitle || "Parsed Document"),
              markdown,
              pageCount,
              sectionCount: countMarkdownSections(markdown),
            };
          }
        } else if (contentType.includes("text") || contentType.includes("markdown")) {
          const markdown = buf.toString("utf8").trim();
          return {
            jobId,
            status,
            title: extractTitleFromMarkdown(markdown),
            markdown,
            pageCount: null,
            sectionCount: countMarkdownSections(markdown),
          };
        }
      }
    }
  }

  // 2. Fallback to /results?format=md or JSON
  const resultsRes = await fetch(
    `${SARVAM_DOC_AI_BASE}/${encodeURIComponent(jobId)}/results?format=md`,
    {
      method: "GET",
      headers: {
        "api-subscription-key": apiKey,
      },
      cache: "no-store",
    }
  );

  if (!resultsRes.ok) {
    const errPayload = (await resultsRes.json().catch(() => ({}))) as Record<string, unknown>;
    throw new SarvamDocAiError(
      extractUpstreamErrorMessage(errPayload, `Failed to retrieve results (${resultsRes.status}).`),
      resultsRes.status === 409 ? 409 : 502,
      "SARVAM_RESULTS_FAILED"
    );
  }

  const resContentType = resultsRes.headers.get("content-type") ?? "";
  if (resContentType.includes("application/json")) {
    const json = (await resultsRes.json()) as Record<string, unknown>;
    const markdown =
      typeof json.markdown === "string"
        ? json.markdown
        : typeof json.content === "string"
          ? json.content
          : JSON.stringify(json, null, 2);

    return {
      jobId,
      status,
      title: extractTitleFromMarkdown(markdown),
      markdown,
      pageCount: typeof json.total_pages === "number" ? json.total_pages : null,
      sectionCount: countMarkdownSections(markdown),
    };
  }

  const markdown = (await resultsRes.text()).trim();
  return {
    jobId,
    status,
    title: extractTitleFromMarkdown(markdown),
    markdown,
    pageCount: null,
    sectionCount: countMarkdownSections(markdown),
  };
}
