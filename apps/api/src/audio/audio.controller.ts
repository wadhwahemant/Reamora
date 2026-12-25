import { Controller, Get, Header, Param, StreamableFile } from '@nestjs/common';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { SkipEnvelope } from '../common/decorators/skip-envelope.decorator.js';
import {
  audioSegmentIdParamSchema,
  type AudioSegmentPlaybackResponse,
  type AudioSegmentStatusResponse,
} from './audio.schemas.js';
import { AudioService } from './audio.service.js';

@Controller('audio')
export class AudioController {
  constructor(private readonly audioService: AudioService) {}

  @Get(':audioSegmentId/status')
  @ResponseMessage('Audio segment status retrieved successfully')
  getAudioStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('audioSegmentId', { schema: audioSegmentIdParamSchema }) audioSegmentId: string,
  ): Promise<AudioSegmentStatusResponse> {
    return this.audioService.getAudioStatus(user.id, audioSegmentId);
  }

  @Get(':audioSegmentId/stream')
  @SkipEnvelope()
  @Header('Cache-Control', 'private, max-age=3600')
  streamAudio(
    @CurrentUser() user: AuthenticatedUser,
    @Param('audioSegmentId', { schema: audioSegmentIdParamSchema }) audioSegmentId: string,
  ): Promise<StreamableFile> {
    return this.audioService.streamAudioSegment(user.id, audioSegmentId);
  }

  @Get(':audioSegmentId')
  @ResponseMessage('Audio segment retrieved successfully')
  getAudio(
    @CurrentUser() user: AuthenticatedUser,
    @Param('audioSegmentId', { schema: audioSegmentIdParamSchema }) audioSegmentId: string,
  ): Promise<AudioSegmentPlaybackResponse> {
    return this.audioService.getAudioSegment(user.id, audioSegmentId);
  }
}
