import path from 'node:path';
import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { z } from 'zod';
import type { SaarasMode } from '../sarvam/sarvam.types.js';

export const MAX_AUDIO_UPLOAD_BYTES = 25 * 1024 * 1024;

export const SUPPORTED_STT_AUDIO_EXTENSIONS = new Set([
  '.wav',
  '.mp3',
  '.aac',
  '.aiff',
  '.aif',
  '.ogg',
  '.opus',
  '.flac',
  '.mp4',
  '.m4a',
  '.amr',
  '.wma',
  '.webm',
  '.pcm',
  '.raw',
]);

export const SUPPORTED_STT_MIME_TYPES = new Set([
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/vnd.wave',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
  'audio/x-aac',
  'audio/aiff',
  'audio/x-aiff',
  'audio/ogg',
  'application/ogg',
  'audio/opus',
  'audio/flac',
  'audio/x-flac',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/amr',
  'audio/x-ms-wma',
  'audio/webm',
  'video/webm',
  'audio/pcm',
  'audio/l16',
]);

export interface UploadedAudioFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export const transcribeBodySchema = z.object({
  mode: z.enum(['transcribe', 'translate', 'verbatim', 'translit', 'codemix']).default('transcribe'),
  languageCode: z.string().trim().min(2).max(16).optional(),
  language_code: z.string().trim().min(2).max(16).optional(),
  prompt: z.string().trim().max(1500).optional(),
  keyterms: z.string().trim().max(1000).optional(),
  inputAudioCodec: z.enum(['pcm_s16le']).optional(),
  input_audio_codec: z.enum(['pcm_s16le']).optional(),
  bookId: z.uuid().optional(),
});

export type TranscribeBodyInput = z.infer<typeof transcribeBodySchema>;

export const dictateBodySchema = z.object({
  languageCode: z.string().trim().min(2).max(16).default('en-IN'),
  mode: z.string().trim().min(1).max(32).optional(),
  vocabulary: z.string().trim().max(1500).optional(),
  style: z.string().trim().max(120).optional(),
  context: z.string().trim().max(1000).optional(),
  bookId: z.uuid().optional(),
});

export type DictateBodyInput = z.infer<typeof dictateBodySchema>;

export interface SpeechTranscribeResponse {
  transcript: string;
  language_code: string | null;
  language_probability: number | null;
  model: string;
  mode: SaarasMode;
  request_id: string | null;
}

export const interpretCommandBodySchema = z.object({
  transcript: z.string().trim().min(1).max(1000),
  bookId: z.string().trim().min(1).max(128).optional(),
  bookTitle: z.string().trim().max(200).optional(),
  currentChapter: z.string().trim().max(200).optional(),
  currentSegmentIndex: z.coerce.number().int().min(0).default(0),
  totalSegments: z.coerce.number().int().min(0).default(0),
  currentLineCount: z.coerce.number().int().min(0).optional(),
  isPlaying: z.boolean().default(false),
  volume: z.coerce.number().min(0).max(1).default(1),
  playbackSpeed: z.coerce.number().min(0.5).max(2.5).default(1),
  currentNarratorName: z.string().trim().max(120).optional(),
  availableNarrators: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        name: z.string().trim().min(1),
        languageCode: z.string().trim().optional(),
      }),
    )
    .max(50)
    .default([]),
  availableFonts: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        label: z.string().trim().min(1),
      }),
    )
    .max(20)
    .default([]),
  availableThemes: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        name: z.string().trim().min(1),
      }),
    )
    .max(30)
    .default([]),
  currentFont: z.string().trim().max(64).optional(),
  currentFontSize: z.coerce.number().min(12).max(32).optional(),
  currentPageWarmth: z.string().trim().max(32).optional(),
  recentSettingChanges: z
    .array(
      z.object({
        settingType: z.string().trim().min(1).max(40),
        label: z.string().trim().min(1).max(60),
      }),
    )
    .max(10)
    .optional(),
});

export type InterpretCommandBodyInput = z.infer<typeof interpretCommandBodySchema>;

export type VoiceCommandClassification =
  | 'PLAYER_ACTION'
  | 'BOOK_NAVIGATION'
  | 'APPEARANCE_ACTION'
  | 'COMPANION_QUESTION'
  | 'CLARIFICATION_REQUIRED';

export interface InterpretCommandResponse {
  classification: VoiceCommandClassification;
  actionName: string;
  args: Record<string, unknown>;
  feedbackText: string;
  clarificationPrompt: string | null;
  question: string | null;
  model: string;
}

export interface ValidatedAudioDescriptor {
  fileBuffer: Buffer;
  fileName: string;
  mimeType: string;
  inferredCodec?: 'pcm_s16le';
}

function hasSuspiciousNonAudioSignature(buffer: Buffer): boolean {
  const head = buffer.subarray(0, 16);
  const ascii = head.toString('utf8').trimStart();
  if (
    ascii.startsWith('%PDF-') ||
    ascii.startsWith('<!DOCTYPE') ||
    ascii.startsWith('<html') ||
    ascii.startsWith('<HTML') ||
    ascii.startsWith('{') ||
    ascii.startsWith('[')
  ) {
    return true;
  }

  // PNG or JPEG image headers
  if (
    head.length >= 4 &&
    head[0] === 0x89 &&
    head[1] === 0x50 &&
    head[2] === 0x4e &&
    head[3] === 0x47
  ) {
    return true;
  }
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
    return true;
  }

  return false;
}

/**
 * Validates audio uploads against Sarvam STT size limits, MIME types, extensions,
 * and basic binary signatures before hitting upstream APIs.
 */
export function validateUploadedAudioFile(
  file: UploadedAudioFile | undefined,
  maxBytes = MAX_AUDIO_UPLOAD_BYTES,
): ValidatedAudioDescriptor {
  if (!file) {
    throw new BadRequestException({
      code: 'MISSING_AUDIO_FILE',
      message: 'An audio file must be uploaded in field "file".',
    });
  }

  if (!file.buffer || file.buffer.length === 0 || file.size === 0) {
    throw new BadRequestException({
      code: 'EMPTY_AUDIO_FILE',
      message: 'Uploaded audio recording is empty.',
    });
  }

  if (file.buffer.length > maxBytes || file.size > maxBytes) {
    throw new PayloadTooLargeException({
      code: 'FILE_TOO_LARGE',
      message: `Audio file exceeds maximum size limit of ${Math.round(maxBytes / (1024 * 1024))} MB.`,
    });
  }

  const fileName = (file.originalname || 'voice.wav').trim() || 'voice.wav';
  const ext = path.extname(fileName).toLowerCase();
  const baseMime = (file.mimetype || '').split(';')[0]?.trim().toLowerCase() ?? '';

  if (hasSuspiciousNonAudioSignature(file.buffer)) {
    throw new BadRequestException({
      code: 'INVALID_AUDIO_FILE',
      message: 'Uploaded file does not contain valid audio data.',
    });
  }

  if (ext && !SUPPORTED_STT_AUDIO_EXTENSIONS.has(ext)) {
    throw new UnsupportedMediaTypeException({
      code: 'UNSUPPORTED_AUDIO_FORMAT',
      message:
        'Unsupported audio extension. Supported formats: WAV, MP3, AAC, AIFF, OGG, OPUS, FLAC, MP4/M4A, AMR, WMA, WebM, and PCM.',
    });
  }

  const isGenericBinaryMime = !baseMime || baseMime === 'application/octet-stream';
  const mimeSupported = SUPPORTED_STT_MIME_TYPES.has(baseMime);
  const extSupported = ext.length > 0 && SUPPORTED_STT_AUDIO_EXTENSIONS.has(ext);

  if (!mimeSupported && !(isGenericBinaryMime && extSupported)) {
    throw new UnsupportedMediaTypeException({
      code: 'UNSUPPORTED_AUDIO_FORMAT',
      message:
        'Unsupported audio MIME type. Supported formats: WAV, MP3, AAC, AIFF, OGG, OPUS, FLAC, MP4/M4A, AMR, WMA, WebM, and PCM.',
    });
  }

  const isPcm =
    baseMime === 'audio/pcm' ||
    baseMime === 'audio/l16' ||
    ext === '.pcm' ||
    ext === '.raw';

  return {
    fileBuffer: file.buffer,
    fileName,
    mimeType: baseMime || 'audio/wav',
    inferredCodec: isPcm ? 'pcm_s16le' : undefined,
  };
}
