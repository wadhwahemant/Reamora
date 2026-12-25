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
  totalSegments: z.number().int().positive(),
  spoilerProtectionEnabled: z.boolean().default(true),
  hasRestrictedFutureContent: z.boolean().optional().default(false),
  personality: z.string().optional().default("Friendly & Curious"),
  excerpts: z.array(excerptSchema).max(16),
  history: z.array(historyItemSchema).max(12).optional().default([]),
  message: z.string().trim().min(1, "Please enter a question.").max(2000),
});

function buildSystemPrompt(params: z.infer<typeof companionRequestSchema>): string {
  const authorPart = params.bookAuthor ? ` by ${params.bookAuthor}` : "";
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
      : "No book excerpts were provided.";

  const spoilerInstruction = params.spoilerProtectionEnabled
    ? `SPOILER PROTECTION IS ON. The reader has only progressed up to Segment ${
        params.currentSegmentIndex + 1
      } of ${params.totalSegments} (${params.currentSectionTitle || "Current Section"}). ${
        params.hasRestrictedFutureContent
          ? "Future sections have been withheld from your context."
          : ""
      } Answer ONLY using the provided book excerpts below. If the reader asks about events, endings, or twists not present in the provided excerpts, politely explain that it hasn't been covered in their reading progress yet and do NOT speculate or reveal later plot details.`
    : `Spoiler protection is OFF. You may discuss the full provided book excerpts freely.`;

  return `You are Reamora's AI Story Companion, a thoughtful, literary reading partner with a ${params.personality} tone.
You are discussing "${params.bookTitle}"${authorPart}.

${spoilerInstruction}

Keep your answers concise, grounded in the actual text below, and helpful for understanding characters, plot, themes, and vocabulary. Do not invent plot points that are not supported by the excerpts.

--- BOOK EXCERPTS ---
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
