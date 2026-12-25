import { BadRequestException, Injectable, UnprocessableEntityException } from '@nestjs/common';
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
  language_probability?: number | null;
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
    const requestedLanguage = input.languageCode?.trim() || 'unknown';
    const formData = new FormData();
    const fileBytes = new Uint8Array(input.fileBuffer);
    formData.append(
      'file',
      new Blob([fileBytes], { type: input.mimeType || 'audio/wav' }),
      input.fileName || 'voice.wav',
    );
    formData.append('model', model);
    formData.append('mode', mode);
    formData.append('language_code', requestedLanguage);

    const promptHint =
      input.prompt?.trim() ||
      (input.keyterms && input.keyterms.length > 0 ? input.keyterms.join(', ') : '');
    if (promptHint) {
      formData.append('prompt', promptHint);
    }

    if (input.inputAudioCodec) {
      formData.append('input_audio_codec', input.inputAudioCodec);
    }

    const startedAt = Date.now();
    try {
      const response = await this.sarvamHttp.postFormData<SarvamSttResponse>(
        '/speech-to-text',
        formData,
      );

      const transcript = response.transcript?.trim() ?? '';
      if (!transcript) {
        throw new UnprocessableEntityException({
          code: 'SAARAS_EMPTY_TRANSCRIPT',
          message: 'No speech was detected in the audio recording.',
        });
      }

      const detectedLanguage =
        response.language_code ??
        (requestedLanguage !== 'unknown' ? requestedLanguage : null);
      const languageProbability =
        typeof response.language_probability === 'number'
          ? response.language_probability
          : null;
      const latencyMs = Date.now() - startedAt;

      // Only log safe operational telemetry (byte size & character count; never audio or transcript)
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
          languageCode: detectedLanguage,
          languageProbability,
          requestId: response.request_id ?? null,
        },
      });

      return {
        transcript,
        languageCode: detectedLanguage,
        languageProbability,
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
