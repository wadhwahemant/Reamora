import { NextResponse } from "next/server";
import { z } from "zod";

const SARVAM_CHAT_ENDPOINT = "https://api.sarvam.ai/v2/chat/completions";
const SARVAM_MODEL = "sarvam-105b";

const excerptSchema = z.object({
  index: z.number().int().nonnegative(),
  sectionTitle: z.string(),
  pageNumber: z.number().nullable(),
  text: z.string().min(1).max(3000),
});

const historyItemSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(4000),
});

const companionRequestSchema = z.object({
  bookId: z.string().min(1),
  bookTitle: z.string().min(1),
  bookAuthor: z.string().optional().default(""),
  currentSectionTitle: z.string().optional().default(""),
  currentSegmentIndex: z.number().int().nonnegative(),
  furthestSegmentIndex: z.number().int().nonnegative().optional(),
  allowedMaxIndex: z.number().int().nonnegative().optional(),
  eligibleSegmentCount: z.number().int().nonnegative().optional(),
  totalSegments: z.number().int().positive(),
  embeddingStatus: z.enum(["idle", "indexing", "ready", "partial", "error"]).optional().default("idle"),
  indexedSegmentCount: z.number().int().nonnegative().optional().default(0),
  retrievalMode: z.enum(["semantic", "keyword"]).optional().default("keyword"),
  spoilerProtectionEnabled: z.boolean().default(true),
  hasRestrictedFutureContent: z.boolean().optional().default(false),
  personality: z.string().optional().default("Friendly & Curious"),
  excerpts: z.array(excerptSchema).max(16),
  history: z.array(historyItemSchema).max(12).optional().default([]),
  message: z.string().trim().min(1, "Please enter a question.").max(2000),
});

function describeIndexingState(params: z.infer<typeof companionRequestSchema>): string {
  const { embeddingStatus, indexedSegmentCount, totalSegments } = params;
  switch (embeddingStatus) {
    case "ready":
      return `COMPLETE — The entire book (${totalSegments} of ${totalSegments} segments) has been parsed and semantically indexed.`;
    case "indexing":
      return `IN PROGRESS — ${indexedSegmentCount} of ${totalSegments} segments are currently indexed while the rest are still being processed.`;
    case "partial":
      return `PARTIAL — ${indexedSegmentCount} of ${totalSegments} segments are indexed; the remaining segments failed or are pending.`;
    case "error":
      return `FAILED — Semantic indexing failed (${indexedSegmentCount} of ${totalSegments} segments indexed). Falling back to keyword retrieval over parsed text.`;
    default:
      return `PENDING — Parsed text is available (${totalSegments} segments), semantic indexing has not completed yet.`;
  }
}

function buildSystemPrompt(params: z.infer<typeof companionRequestSchema>): string {
  const authorPart = params.bookAuthor ? ` by ${params.bookAuthor}` : "";
  const furthestIdx = params.furthestSegmentIndex ?? params.currentSegmentIndex;
  const maxPermittedIdx =
    params.allowedMaxIndex ?? (params.spoilerProtectionEnabled ? furthestIdx : params.totalSegments - 1);
  const eligibleCount = params.eligibleSegmentCount ?? maxPermittedIdx + 1;

  const formattedExcerpts =
    params.excerpts.length > 0
      ? params.excerpts
          .map(
            (e) =>
              `[Segment ${e.index + 1} | ${e.sectionTitle}${
                e.pageNumber ? ` | Page ${e.pageNumber}` : ""
              }]\n${e.text}`
          )
          .join("\n\n")
      : "No book excerpts were retrieved for this query.";

  const indexingSummary = describeIndexingState(params);

  const spoilerRule = params.spoilerProtectionEnabled
    ? `Spoiler protection is ON. The reader's current position is Segment ${
        params.currentSegmentIndex + 1
      } (${params.currentSectionTitle || "Current Section"}), and their furthest reached position is Segment ${
        furthestIdx + 1
      } of ${params.totalSegments}. Eligible reading range is strictly Segments 1–${
        maxPermittedIdx + 1
      } (${eligibleCount} segments). ${
        params.hasRestrictedFutureContent
          ? "Future segments beyond that boundary were excluded before retrieval."
          : ""
      } Never reveal or speculate about future plot developments beyond Segment ${
        maxPermittedIdx + 1
      }. If asked about events not covered in the retrieved excerpts, politely explain that it hasn't been covered in their reading progress yet.`
    : `Spoiler protection is OFF. All ${params.totalSegments} segments (Segments 1–${params.totalSegments}) are eligible for retrieval, and you may discuss any part of the book supported by the retrieved excerpts.`;

  return `You are Reamora's AI Story Companion, a thoughtful literary reading partner with a ${params.personality} tone.
You are discussing "${params.bookTitle}"${authorPart}.

BOOK CONTEXT & SYSTEM STATE (keep these three concepts distinct):
1. Book Indexing Status: ${indexingSummary}
2. Reader Progress & Access Boundary: ${spoilerRule}
3. Retrieved Context for This Question: ${params.excerpts.length} relevant passage(s) were retrieved via ${params.retrievalMode} search from the eligible range and are provided below.

TRANSPARENCY RULES:
- If the user asks whether you have scanned or read the entire book:
  * If indexing status is COMPLETE, clearly state that the entire book (${params.totalSegments}/${params.totalSegments} segments) has been processed and indexed, and if spoiler protection is ON, explain that your answers are restricted to Segments 1–${maxPermittedIdx + 1} so future events are not spoiled.
  * If indexing is IN PROGRESS or PARTIAL, honestly explain how many segments are indexed so far (${params.indexedSegmentCount}/${params.totalSegments}).
  * If indexing FAILED, explain that semantic indexing encountered an error and you are using fallback text retrieval.
  * Never claim to have read or accessed passages that were not included in the retrieved excerpts below, and never confuse "only top relevant passages were retrieved for this prompt" with "the book has not been indexed".
- Ground all answers about plot, characters, themes, and vocabulary in the retrieved excerpts below.

--- RETRIEVED EXCERPTS (${params.excerpts.length} of ${eligibleCount} eligible segments) ---
${formattedExcerpts}`;
}

export async function POST(request: Request) {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey || apiKey === "your_key_here") {
    return NextResponse.json(
      {
        error: {
          code: "SARVAM_API_KEY_MISSING",
          message:
            "Server is missing SARVAM_API_KEY. Set SARVAM_API_KEY in apps/web/.env.local and restart the dev server.",
        },
      },
      { status: 503 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
      { status: 400 }
    );
  }

  const parsed = companionRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid Story Companion request.",
        },
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const messages = [
    { role: "system" as const, content: buildSystemPrompt(data) },
    ...data.history.map((h) => ({ role: h.role, content: h.content })),
    { role: "user" as const, content: data.message },
  ];

  try {
    const upstream = await fetch(SARVAM_CHAT_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": apiKey,
      },
      body: JSON.stringify({
        model: SARVAM_MODEL,
        messages,
        stream: true,
        temperature: 0.4,
        max_tokens: 2048,
        reasoning_effort: "low",
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (!upstream.ok) {
      const errPayload = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
      const errObj = errPayload.error as Record<string, unknown> | undefined;
      const upstreamMsg =
        (typeof errObj?.message === "string" && errObj.message) ||
        (typeof errPayload.message === "string" && errPayload.message) ||
        `Sarvam 105B request failed (${upstream.status}).`;

      const status =
        upstream.status === 429
          ? 429
          : upstream.status >= 400 && upstream.status < 500
            ? 400
            : 502;

      return NextResponse.json(
        {
          error: {
            code: upstream.status === 429 ? "RATE_LIMITED" : "SARVAM_LLM_ERROR",
            message: upstreamMsg,
          },
        },
        { status }
      );
    }

    if (!upstream.body) {
      return NextResponse.json(
        { error: { code: "EMPTY_STREAM", message: "Sarvam 105B returned an empty stream." } },
        { status: 502 }
      );
    }

    const decoder = new TextDecoder();
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        const reader = upstream.body!.getReader();
        let buffer = "";

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed || !trimmed.startsWith("data:")) continue;
              const dataStr = trimmed.slice(5).trim();
              if (dataStr === "[DONE]") {
                controller.enqueue(encoder.encode("data: [DONE]\n\n"));
                continue;
              }

              try {
                const chunk = JSON.parse(dataStr) as {
                  choices?: Array<{
                    delta?: { content?: string | null };
                  }>;
                };
                const token = chunk.choices?.[0]?.delta?.content;
                if (typeof token === "string" && token.length > 0) {
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ token })}\n\n`));
                }
              } catch {
                // Ignore partial/malformed SSE lines
              }
            }
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Stream interrupted.";
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: msg })}\n\n`));
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    const isTimeout = err instanceof DOMException && err.name === "TimeoutError";
    return NextResponse.json(
      {
        error: {
          code: isTimeout ? "SARVAM_TIMEOUT" : "SARVAM_NETWORK_ERROR",
          message: isTimeout
            ? "Sarvam 105B took too long to respond. Please retry."
            : err instanceof Error
              ? err.message
              : "Failed to connect to Sarvam 105B.",
        },
      },
      { status: isTimeout ? 504 : 502 }
    );
  }
}
