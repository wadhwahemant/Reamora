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

@Injectable()
export class SarvamTranslateService {
  constructor(
    private readonly sarvamHttp: SarvamHttpService,
    private readonly configService: ConfigService,
  ) {}

  getDefaultModel(): string {
    return this.configService.get<string>('SARVAM_TRANSLATE_MODEL') ?? 'mayura:v1';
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
    const chunks = splitTextForBulbul(cleanText, MAYURA_CHUNK_LIMIT);
    const startedAt = Date.now();
    const translatedChunks: string[] = [];
    let resolvedSourceLang = input.sourceLanguageCode;

    try {
      for (const chunk of chunks) {
        const response = await this.sarvamHttp.postJson<SarvamTranslateResponse>('/translate', {
          input: chunk,
          source_language_code: input.sourceLanguageCode,
          target_language_code: input.targetLanguageCode,
          model,
          ...(input.mode ? { mode: input.mode } : {}),
          ...(input.speakerGender ? { speaker_gender: input.speakerGender } : {}),
        });

        const piece = response.translated_text?.trim();
        if (!piece) {
          throw new BadGatewayException({
            code: 'SARVAM_EMPTY_TRANSLATION',
            message: 'Sarvam Mayura returned empty translated text.',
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
