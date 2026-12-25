import { NextResponse } from "next/server";
import { getDocumentJobStatus, SarvamDocAiError } from "@/services/server/sarvam-doc-ai";

export async function GET(
  _request: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await context.params;
  if (!jobId) {
    return NextResponse.json(
      { error: { code: "MISSING_JOB_ID", message: "Job ID is required." } },
      { status: 400 }
    );
  }

  try {
    const status = await getDocumentJobStatus(jobId);
    return NextResponse.json(status);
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
          code: "DOC_AI_STATUS_ERROR",
          message: err instanceof Error ? err.message : "Failed to check Document AI job status.",
        },
      },
      { status: 502 }
    );
  }
}
