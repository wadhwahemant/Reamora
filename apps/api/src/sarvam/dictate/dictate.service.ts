import { BadGatewayException, BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SarvamHttpService } from '../sarvam-http.service.js';
import type { DictateAudioInput, DictateAudioResult } from '../sarvam.types.js';

interface SarvamDictateResponse {
  request_id?: string;
  transcript?: string;
  text?: string;
  language_code?: string | null;
}

@Injectable()
export class DictateService {
  constructor(
    private readonly sarvamHttp: SarvamHttpService,
    private readonly configService: ConfigService,
  ) {}

  getDefaultModel(): string {
    return this.configService.get<string>('SARVAM_DICTATE_MODEL') ?? 'saaras:v3';
  }

  async dictateAudio(input: DictateAudioInput): Promise<DictateAudioResult> {
    if (!input.fileBuffer || input.fileBuffer.length === 0) {
      throw new BadRequestException({
        code: 'EMPTY_AUDIO_FILE',
        message: 'Uploaded audio file is empty.',
      });
    }

    const model = input.model ?? this.getDefaultModel();
    const formData = new FormData();
    const fileBytes = new Uint8Array(input.fileBuffer);
    formData.append(
      'file',
      new Blob([fileBytes], { type: input.mimeType || 'audio/wav' }),
      input.fileName || 'dictation.wav',
    );
    formData.append('language_code', input.languageCode ?? 'en-IN');
    formData.append('model', model);
    if (input.mode) {
      formData.append('mode', input.mode);
    }
    if (input.vocabulary && input.vocabulary.length > 0) {
      formData.append('vocabulary', JSON.stringify(input.vocabulary));
    }
    if (input.style) {
      formData.append('style', input.style);
    }
    if (input.context) {
      formData.append('context', input.context);
    }

    const startedAt = Date.now();
    try {
      const response = await this.sarvamHttp.postFormData<SarvamDictateResponse>(
        '/v2/dictate',
        formData,
      );

      const formattedText = (response.text ?? response.transcript ?? '').trim();
      const rawTranscript = (response.transcript ?? response.text ?? '').trim();

      if (!formattedText && !rawTranscript) {
        throw new BadGatewayException({
          code: 'DICTATE_EMPTY_OUTPUT',
          message: 'Sarvam Dictate returned an empty response.',
        });
      }

      const latencyMs = Date.now() - startedAt;
      await this.sarvamHttp.recordAiLog({
        userId: input.userId,
        bookId: input.bookId,
        feature: 'DICTATE',
        model,
        status: 'SUCCESS',
        inputUnits: input.fileBuffer.length,
        outputUnits: formattedText.length,
        latencyMs,
        metadata: {
          mode: input.mode ?? null,
          languageCode: response.language_code ?? input.languageCode ?? 'en-IN',
          requestId: response.request_id ?? null,
        },
      });

      return {
        transcript: rawTranscript,
        text: formattedText,
        languageCode: response.language_code ?? input.languageCode ?? 'en-IN',
        model,
        requestId: response.request_id ?? null,
        latencyMs,
      };
    } catch (error) {
      await this.sarvamHttp.recordAiLog({
        userId: input.userId,
        bookId: input.bookId,
        feature: 'DICTATE',
        model,
        status: 'FAILED',
        inputUnits: input.fileBuffer.length,
        latencyMs: Date.now() - startedAt,
        errorMessage: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}
