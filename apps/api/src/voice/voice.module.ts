import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Module,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { CompanionModule } from '../companion/companion.module.js';
import type {
  DictateAudioResult,
  SaarasTranscribeResult,
} from '../sarvam/sarvam.types.js';
import { SarvamModule } from '../sarvam/sarvam.module.js';
import { SpeechController } from './speech.controller.js';
import { SpeechRateLimiterService } from './speech-rate-limiter.service.js';
import { VoiceConversationController } from './voice-conversation.controller.js';
import { VoiceConversationService } from './voice-conversation.service.js';
import {
  type DictateBodyInput,
  dictateBodySchema,
  MAX_AUDIO_UPLOAD_BYTES,
  type TranscribeBodyInput,
  transcribeBodySchema,
  type UploadedAudioFile,
} from './voice.schemas.js';
import { VoiceService } from './voice.service.js';

export { VoiceService } from './voice.service.js';

@Controller('voice')
export class VoiceController {
  constructor(private readonly voiceService: VoiceService) {}

  @Post('transcribe')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_AUDIO_UPLOAD_BYTES },
    }),
  )
  @ResponseMessage('Audio transcribed successfully')
  transcribe(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedAudioFile | undefined,
    @Body({ schema: transcribeBodySchema }) body: TranscribeBodyInput,
  ): Promise<SaarasTranscribeResult> {
    return this.voiceService.transcribe(user.id, file, body);
  }

  @Post('dictate')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_AUDIO_UPLOAD_BYTES },
    }),
  )
  @ResponseMessage('Audio dictated successfully')
  dictate(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedAudioFile | undefined,
    @Body({ schema: dictateBodySchema }) body: DictateBodyInput,
  ): Promise<DictateAudioResult> {
    return this.voiceService.runDictate(user.id, file, body);
  }
}

@Module({
  imports: [SarvamModule, CompanionModule],
  controllers: [VoiceController, SpeechController, VoiceConversationController],
  providers: [VoiceService, SpeechRateLimiterService, VoiceConversationService],
  exports: [VoiceService, SpeechRateLimiterService, VoiceConversationService],
})
export class VoiceModule {}
