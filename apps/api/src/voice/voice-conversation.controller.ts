import {
  Body,
  Controller,
  Get,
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
import { MAX_AUDIO_UPLOAD_BYTES, type UploadedAudioFile } from './voice.schemas.js';
import {
  type StartVoiceSessionInput,
  startVoiceSessionSchema,
  type StartVoiceSessionResponse,
  type VoiceConversationAccessStatus,
  type VoiceConversationTurnBodyInput,
  voiceConversationTurnBodySchema,
  type VoiceConversationTurnResponse,
} from './voice-conversation.schemas.js';
import { VoiceConversationService } from './voice-conversation.service.js';

interface TurnAudioFields {
  file?: UploadedAudioFile[];
  audio?: UploadedAudioFile[];
}

@Controller('speech/conversation')
export class VoiceConversationController {
  constructor(private readonly conversationService: VoiceConversationService) {}

  @Get('access')
  @ResponseMessage('Voice conversation access checked successfully')
  getAccess(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<VoiceConversationAccessStatus> {
    return this.conversationService.getAccessStatus(user);
  }

  @Post('start')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Interactive voice conversation started')
  startSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: startVoiceSessionSchema }) body: StartVoiceSessionInput,
  ): Promise<StartVoiceSessionResponse> {
    return this.conversationService.startSession(user, body);
  }

  @Post('turn')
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
  @ResponseMessage('Voice conversation turn processed')
  processTurn(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFiles() files: TurnAudioFields | undefined,
    @Body({ schema: voiceConversationTurnBodySchema })
    body: VoiceConversationTurnBodyInput,
  ): Promise<VoiceConversationTurnResponse> {
    const uploaded = files?.file?.[0] ?? files?.audio?.[0];
    return this.conversationService.processTurn(user, uploaded, body);
  }
}
