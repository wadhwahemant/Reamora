import { NextResponse } from "next/server";
import { getDocumentJobResults, SarvamDocAiError } from "@/services/server/sarvam-doc-ai";
import type { DocumentAiJobStatus } from "@/types";

export async function GET(
  request: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await context.params;
  if (!jobId) {
    return NextResponse.json(
      { error: { code: "MISSING_JOB_ID", message: "Job ID is required." } },
      { status: 400 }
    );
  }

  const url = new URL(request.url);
  const statusParam = (url.searchParams.get("status") ?? "completed") as DocumentAiJobStatus;

  try {
    const results = await getDocumentJobResults(jobId, statusParam);
    return NextResponse.json(results);
  } catch (err) {
    if (err instanceof SarvamDocAiError) {
      return NextResponse.json(
        { error: { code: err.code, message: err.message } },
        { status: err.statusCode }
      );
    }

    return NextResponse.json(
      {
        error: {
          code: "DOC_AI_RESULTS_ERROR",
          message:
            err instanceof Error ? err.message : "Failed to retrieve Document AI parse results.",
        },
      },
      { status: 502 }
    );
  }
}
