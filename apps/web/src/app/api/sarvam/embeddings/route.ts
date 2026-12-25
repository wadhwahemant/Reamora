import { NextResponse } from "next/server";
import { z } from "zod";
import {
  generateSarvamEmbeddings,
  SARVAM_EMBEDDING_DIMENSIONS,
  SARVAM_EMBEDDING_MODEL,
  SarvamEmbeddingsError,
} from "@/services/server/sarvam-embeddings";

const embeddingsRequestSchema = z.object({
  texts: z
    .array(z.string().trim().min(1, "Text segments must not be empty.").max(24000))
    .min(1, "At least one text segment is required.")
    .max(64, "Maximum 64 segments per embeddings request."),
});

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
      { status: 400 }
    );
  }

  const parsed = embeddingsRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid embeddings request.",
        },
      },
      { status: 400 }
    );
  }

  try {
    const embeddings = await generateSarvamEmbeddings(parsed.data.texts);
    return NextResponse.json({
      model: SARVAM_EMBEDDING_MODEL,
      dimensions: embeddings[0]?.length ?? SARVAM_EMBEDDING_DIMENSIONS,
      embeddings,
    });
  } catch (err) {
    if (err instanceof SarvamEmbeddingsError) {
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
          code: "EMBEDDINGS_FAILED",
          message: err instanceof Error ? err.message : "Failed to generate embeddings.",
        },
      },
      { status: 502 }
    );
  }
}
