import { BadGatewayException, BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { splitTextForBulbul } from '../bulbul/bulbul.service.js';
import { SarvamHttpService } from '../sarvam-http.service.js';
import type {
  SarvamTranslateInput,
  SarvamTranslateResult,
} from '../sarvam.types.js';

interface SarvamTranslateResponse {
  request_id?: string;
  translated_text?: string;
  source_language_code?: string;
}

const MAYURA_CHUNK_LIMIT = 950;
const SARVAM_TRANSLATE_CHUNK_LIMIT = 1900;

const SARVAM_LANG_ALIASES: Record<string, string> = {
  en: 'en-IN',
  'en-us': 'en-IN',
  'en-gb': 'en-IN',
  'en-in': 'en-IN',
  english: 'en-IN',
  hi: 'hi-IN',
  'hi-in': 'hi-IN',
  hindi: 'hi-IN',
  bn: 'bn-IN',
  'bn-in': 'bn-IN',
  gu: 'gu-IN',
  'gu-in': 'gu-IN',
  kn: 'kn-IN',
  'kn-in': 'kn-IN',
  ml: 'ml-IN',
  'ml-in': 'ml-IN',
  mr: 'mr-IN',
  'mr-in': 'mr-IN',
  od: 'od-IN',
  or: 'od-IN',
  'or-in': 'od-IN',
  'od-in': 'od-IN',
  pa: 'pa-IN',
  'pa-in': 'pa-IN',
  ta: 'ta-IN',
  'ta-in': 'ta-IN',
  te: 'te-IN',
  'te-in': 'te-IN',
};

export function normalizeSarvamTranslateLanguage(code: string | null | undefined): string {
  const raw = (code ?? '').trim();
  if (!raw) return 'en-IN';
  const lower = raw.toLowerCase();
  if (SARVAM_LANG_ALIASES[lower]) return SARVAM_LANG_ALIASES[lower];
  const base = lower.split(/[-_]/)[0];
  if (base && SARVAM_LANG_ALIASES[base]) return SARVAM_LANG_ALIASES[base];
  return raw;
}

@Injectable()
export class SarvamTranslateService {
  constructor(
    private readonly sarvamHttp: SarvamHttpService,
    private readonly configService: ConfigService,
  ) {}

  getDefaultModel(): string {
    return this.configService.get<string>('SARVAM_TRANSLATE_MODEL') ?? 'sarvam-translate:v1';
  }

  async translateText(input: SarvamTranslateInput): Promise<SarvamTranslateResult> {
    const cleanText = input.text.trim();
    if (!cleanText) {
      throw new BadRequestException({
        code: 'EMPTY_TRANSLATION_TEXT',
        message: 'Text to translate cannot be empty.',
      });
    }

    const model = input.model ?? this.getDefaultModel();
    const isDocumentModel = model === 'sarvam-translate:v1';
    const chunkLimit = isDocumentModel ? SARVAM_TRANSLATE_CHUNK_LIMIT : MAYURA_CHUNK_LIMIT;
    const sourceLanguageCode = normalizeSarvamTranslateLanguage(input.sourceLanguageCode);
    const targetLanguageCode = normalizeSarvamTranslateLanguage(input.targetLanguageCode);
    const effectiveMode = isDocumentModel ? 'formal' : input.mode;

    const chunks = splitTextForBulbul(cleanText, chunkLimit);
    const startedAt = Date.now();
    const translatedChunks: string[] = [];
    let resolvedSourceLang = sourceLanguageCode;

    try {
      for (const chunk of chunks) {
        const response = await this.sarvamHttp.postJson<SarvamTranslateResponse>('/translate', {
          input: chunk,
          source_language_code: sourceLanguageCode,
          target_language_code: targetLanguageCode,
          model,
          ...(effectiveMode ? { mode: effectiveMode } : {}),
          ...(!isDocumentModel && input.speakerGender
            ? { speaker_gender: input.speakerGender }
            : {}),
        });

        const piece = response.translated_text?.trim();
        if (!piece) {
          throw new BadGatewayException({
            code: 'SARVAM_EMPTY_TRANSLATION',
            message: 'Sarvam Translate returned empty translated text.',
          });
        }

        translatedChunks.push(piece);
        if (response.source_language_code) {
          resolvedSourceLang = response.source_language_code;
        }
      }

      const translatedText = translatedChunks.join(' ').trim();
      const latencyMs = Date.now() - startedAt;

      await this.sarvamHttp.recordAiLog({
        userId: input.userId,
        bookId: input.bookId,
        feature: 'TRANSLATION',
        model,
        status: 'SUCCESS',
        inputUnits: cleanText.length,
        outputUnits: translatedText.length,
        latencyMs,
        metadata: {
          sourceLanguageCode: resolvedSourceLang,
          targetLanguageCode: input.targetLanguageCode,
          chunkCount: chunks.length,
        },
      });

      return {
        translatedText,
        sourceLanguageCode: resolvedSourceLang,
        targetLanguageCode: input.targetLanguageCode,
        model,
        latencyMs,
      };
    } catch (error) {
      await this.sarvamHttp.recordAiLog({
        userId: input.userId,
        bookId: input.bookId,
        feature: 'TRANSLATION',
        model,
        status: 'FAILED',
        inputUnits: cleanText.length,
        latencyMs: Date.now() - startedAt,
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}
