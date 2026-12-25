import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  StreamableFile,
} from '@nestjs/common';
import { z } from 'zod';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { SkipEnvelope } from '../common/decorators/skip-envelope.decorator.js';
import {
  narratorIdParamSchema,
  type NarratorPreviewResponse,
  type NarratorResponse,
  type PreviewNarratorInput,
  previewNarratorSchema,
} from './narrators.schemas.js';
import { NarratorsService } from './narrators.service.js';

const toggleFavouriteSchema = z.object({
  isFavourite: z.boolean().default(true),
});

@Controller('narrators')
export class NarratorsController {
  constructor(private readonly narratorsService: NarratorsService) {}

  @Get()
  @ResponseMessage('Narrators retrieved successfully')
  listNarrators(@CurrentUser() user: AuthenticatedUser): Promise<NarratorResponse[]> {
    return this.narratorsService.listNarrators(user.id);
  }

  @Get(':narratorId')
  @ResponseMessage('Narrator retrieved successfully')
  getNarrator(
    @CurrentUser() user: AuthenticatedUser,
    @Param('narratorId', { schema: narratorIdParamSchema }) narratorId: string,
  ): Promise<NarratorResponse> {
    return this.narratorsService.getNarrator(user.id, narratorId);
  }

  @Post(':narratorId/favourite')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Narrator favourite preference updated')
  toggleFavourite(
    @CurrentUser() user: AuthenticatedUser,
    @Param('narratorId', { schema: narratorIdParamSchema }) narratorId: string,
    @Body({ schema: toggleFavouriteSchema }) body: z.infer<typeof toggleFavouriteSchema>,
  ): Promise<NarratorResponse> {
    return this.narratorsService.toggleFavourite(user.id, narratorId, body.isFavourite);
  }

  @Get(':narratorId/preview/stream')
  @SkipEnvelope()
  @Header('Cache-Control', 'private, max-age=3600')
  streamPreview(
    @Param('narratorId', { schema: narratorIdParamSchema }) narratorId: string,
  ): Promise<StreamableFile> {
    return this.narratorsService.streamPreview(narratorId);
  }

  @Post(':narratorId/preview')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Narrator preview audio ready')
  generatePreview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('narratorId', { schema: narratorIdParamSchema }) narratorId: string,
    @Body({ schema: previewNarratorSchema }) body: PreviewNarratorInput,
  ): Promise<NarratorPreviewResponse> {
    return this.narratorsService.generateOrGetPreview(user.id, narratorId, body);
  }
}
