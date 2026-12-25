import { BadGatewayException, BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SarvamHttpService } from '../sarvam-http.service.js';
import type {
  SaarasMode,
  SaarasTranscribeInput,
  SaarasTranscribeResult,
} from '../sarvam.types.js';

interface SarvamSttResponse {
  request_id?: string;
  transcript?: string;
  language_code?: string | null;
}

@Injectable()
export class SaarasService {
  constructor(
    private readonly sarvamHttp: SarvamHttpService,
    private readonly configService: ConfigService,
  ) {}

  getDefaultModel(): string {
    return this.configService.get<string>('SARVAM_STT_MODEL') ?? 'saaras:v4';
  }

  async transcribeAudio(input: SaarasTranscribeInput): Promise<SaarasTranscribeResult> {
    if (!input.fileBuffer || input.fileBuffer.length === 0) {
      throw new BadRequestException({
        code: 'EMPTY_AUDIO_FILE',
        message: 'Uploaded audio file is empty.',
      });
    }

    const model = input.model ?? this.getDefaultModel();
    const mode: SaarasMode = input.mode ?? 'transcribe';
    const formData = new FormData();
    const fileBytes = new Uint8Array(input.fileBuffer);
    formData.append(
      'file',
      new Blob([fileBytes], { type: input.mimeType || 'audio/wav' }),
      input.fileName || 'voice.wav',
    );
    formData.append('model', model);
    formData.append('mode', mode);
    if (input.languageCode) {
      formData.append('language_code', input.languageCode);
    }
    if (input.keyterms && input.keyterms.length > 0) {
      formData.append('keyterms', input.keyterms.join(', '));
    }

    const startedAt = Date.now();
    try {
      const response = await this.sarvamHttp.postFormData<SarvamSttResponse>(
        '/speech-to-text',
        formData,
      );

      const transcript = response.transcript?.trim() ?? '';
      if (!transcript) {
        throw new BadGatewayException({
          code: 'SAARAS_EMPTY_TRANSCRIPT',
          message: 'Sarvam Saaras returned an empty transcript.',
        });
      }

      const latencyMs = Date.now() - startedAt;
      await this.sarvamHttp.recordAiLog({
        userId: input.userId,
        bookId: input.bookId,
        feature: 'STT',
        model,
        status: 'SUCCESS',
        inputUnits: input.fileBuffer.length,
        outputUnits: transcript.length,
        latencyMs,
        metadata: {
          mode,
          languageCode: response.language_code ?? input.languageCode ?? null,
          requestId: response.request_id ?? null,
        },
      });

      return {
        transcript,
        languageCode: response.language_code ?? input.languageCode ?? null,
        mode,
        model,
        requestId: response.request_id ?? null,
        latencyMs,
      };
    } catch (error) {
      await this.sarvamHttp.recordAiLog({
        userId: input.userId,
        bookId: input.bookId,
        feature: 'STT',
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
