import { NextResponse } from "next/server";
import {
  estimatePdfPageCount,
  MAX_PARSE_PAGES,
  MAX_PDF_FILE_BYTES,
  SarvamDocAiError,
  submitDocumentParseJob,
} from "@/services/server/sarvam-doc-ai";
import { DOCUMENT_AI_LANGUAGES, type DocumentAiLanguage } from "@/types";

const ALLOWED_LANGUAGES = new Set(DOCUMENT_AI_LANGUAGES.map((l) => l.value));

export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_MULTIPART", message: "Expected multipart/form-data upload." } },
      { status: 400 }
    );
  }

  const fileEntry = formData.get("file");
  if (!(fileEntry instanceof File)) {
    return NextResponse.json(
      { error: { code: "MISSING_FILE", message: "Please select a PDF file to upload." } },
      { status: 400 }
    );
  }

  if (fileEntry.size <= 0) {
    return NextResponse.json(
      { error: { code: "EMPTY_FILE", message: "The uploaded PDF file is empty." } },
      { status: 400 }
    );
  }

  if (fileEntry.size > MAX_PDF_FILE_BYTES) {
    return NextResponse.json(
      {
        error: {
          code: "FILE_TOO_LARGE",
          message: "PDF exceeds Sarvam Document AI's 100 MiB file size limit.",
        },
      },
      { status: 413 }
    );
  }

  const lowerName = fileEntry.name.toLowerCase();
  const mime = fileEntry.type.toLowerCase();
  if (!lowerName.endsWith(".pdf") || (mime && mime !== "application/pdf")) {
    return NextResponse.json(
      {
        error: {
          code: "UNSUPPORTED_FILE_TYPE",
          message: "Only PDF files (.pdf) are supported.",
        },
      },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await fileEntry.arrayBuffer());
  if (buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    return NextResponse.json(
      {
        error: {
          code: "INVALID_PDF",
          message: "The uploaded file does not appear to be a valid PDF document.",
        },
      },
      { status: 400 }
    );
  }

  const estimatedPages = estimatePdfPageCount(buffer);
  if (estimatedPages !== null && estimatedPages > MAX_PARSE_PAGES) {
    return NextResponse.json(
      {
        error: {
          code: "PAGE_LIMIT_EXCEEDED",
          message: `This PDF appears to have ${estimatedPages} pages. Initial Document AI Parse supports PDFs up to ${MAX_PARSE_PAGES} pages without splitting.`,
        },
      },
      { status: 422 }
    );
  }

  const rawLang = String(formData.get("language") ?? "en-IN").trim() as DocumentAiLanguage;
  const language: DocumentAiLanguage = ALLOWED_LANGUAGES.has(rawLang) ? rawLang : "en-IN";

  try {
    const result = await submitDocumentParseJob(fileEntry, language);
    return NextResponse.json(result, { status: 202 });
  } catch (err) {
    if (err instanceof SarvamDocAiError) {
      const headers: Record<string, string> = {};
      if (err.retryAfterSeconds) {
        headers["Retry-After"] = String(err.retryAfterSeconds);
      }
      return NextResponse.json(
        { error: { code: err.code, message: err.message } },
        { status: err.statusCode, headers }
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "DOC_AI_SUBMIT_ERROR",
          message: err instanceof Error ? err.message : "Failed to submit PDF to Sarvam Document AI.",
        },
      },
      { status: 502 }
    );
  }
}
