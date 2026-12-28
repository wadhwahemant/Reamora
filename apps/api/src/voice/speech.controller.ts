import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { VoiceService } from './voice.service.js';
import {
  type InterpretCommandBodyInput,
  interpretCommandBodySchema,
  type InterpretCommandResponse,
  MAX_AUDIO_UPLOAD_BYTES,
  type SpeechTranscribeResponse,
  type TranscribeBodyInput,
  transcribeBodySchema,
  type UploadedAudioFile,
} from './voice.schemas.js';

interface TranscribeFileFields {
  file?: UploadedAudioFile[];
  audio?: UploadedAudioFile[];
}

@Controller('speech')
export class SpeechController {
  constructor(private readonly voiceService: VoiceService) {}

  @Post('transcribe')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'file', maxCount: 1 },
        { name: 'audio', maxCount: 1 },
      ],
      {
        limits: { fileSize: MAX_AUDIO_UPLOAD_BYTES },
      },
    ),
  )
  @ResponseMessage('Speech transcribed successfully')
  async transcribe(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFiles() files: TranscribeFileFields | undefined,
    @Body({ schema: transcribeBodySchema }) body: TranscribeBodyInput,
  ): Promise<SpeechTranscribeResponse> {
    const uploaded = files?.file?.[0] ?? files?.audio?.[0];
    const result = await this.voiceService.transcribe(user.id, uploaded, body);

    return {
      transcript: result.transcript,
      language_code: result.languageCode,
      language_probability: result.languageProbability ?? null,
      model: result.model,
      mode: result.mode,
      request_id: result.requestId,
    };
  }

  @Post('interpret-command')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Voice command interpreted successfully')
  async interpretCommand(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: interpretCommandBodySchema }) body: InterpretCommandBodyInput,
  ): Promise<InterpretCommandResponse> {
    return this.voiceService.interpretPlayerCommand(user.id, body);
  }
}
