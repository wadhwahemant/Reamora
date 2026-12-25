import { NextResponse } from "next/server";
import { z } from "zod";

const SARVAM_TTS_ENDPOINT = "https://api.sarvam.ai/text-to-speech";
const SARVAM_MODEL = "bulbul:v4-flash";
const MAX_REST_TEXT_LENGTH = 2500;

const ttsRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Text must not be empty.")
    .max(MAX_REST_TEXT_LENGTH, `Text must not exceed ${MAX_REST_TEXT_LENGTH} characters.`),
  language_code: z.string().trim().min(2).default("en-IN"),
  speaker: z.string().trim().min(1).default("simran_en_customer"),
});

interface SarvamTtsApiResponse {
  request_id?: string | null;
  audios?: string[];
  error?: {
    message?: string;
    code?: string;
  };
  message?: string;
  detail?: string;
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
      {
        error: {
          code: "INVALID_JSON",
          message: "Request body must be valid JSON.",
        },
      },
      { status: 400 }
    );
  }

  const parsed = ttsRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid TTS request parameters.",
        },
      },
      { status: 400 }
    );
  }

  const { text, language_code, speaker } = parsed.data;

  try {
    const sarvamResponse = await fetch(SARVAM_TTS_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": apiKey,
      },
      body: JSON.stringify({
        text,
        language_code,
        model: SARVAM_MODEL,
        speaker,
        output_audio_codec: "mp3",
      }),
    });

    const data = (await sarvamResponse.json().catch(() => ({}))) as SarvamTtsApiResponse;

    if (!sarvamResponse.ok) {
      const upstreamMessage =
        data.error?.message ||
        data.message ||
        data.detail ||
        `Sarvam TTS request failed with status ${sarvamResponse.status}.`;

      const status =
        sarvamResponse.status === 429
          ? 429
          : sarvamResponse.status === 401 || sarvamResponse.status === 403
            ? 502
            : sarvamResponse.status >= 400 && sarvamResponse.status < 500
              ? 400
              : 502;

      return NextResponse.json(
        {
          error: {
            code: sarvamResponse.status === 429 ? "RATE_LIMITED" : "SARVAM_API_ERROR",
            message: upstreamMessage,
          },
        },
        { status }
      );
    }

    const audioBase64 = data.audios?.[0];
    if (!audioBase64) {
      return NextResponse.json(
        {
          error: {
            code: "EMPTY_AUDIO_RESPONSE",
            message: "Sarvam API did not return any audio data.",
          },
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      audioBase64,
      mimeType: "audio/mpeg",
      requestId: data.request_id ?? null,
      model: SARVAM_MODEL,
      speaker,
      languageCode: language_code,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to reach Sarvam TTS service.";
    return NextResponse.json(
      {
        error: {
          code: "SARVAM_NETWORK_ERROR",
          message,
        },
      },
      { status: 502 }
    );
  }
}
