import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import {
  type BatchNarrationInput,
  batchNarrationSchema,
  type GenerateNarrationInput,
  generateNarrationSchema,
  type IngestBookSegmentsInput,
  ingestBookSegmentsSchema,
  type IngestSegmentsResult,
  narrationBookIdParamSchema,
  type NarrationSegmentResult,
} from './narration.schemas.js';
import { NarrationService } from './narration.service.js';

@Controller('books/:bookId')
export class NarrationController {
  constructor(private readonly narrationService: NarrationService) {}

  @Post('narration')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Narration audio ready')
  generateNarration(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: narrationBookIdParamSchema }) bookId: string,
    @Body({ schema: generateNarrationSchema }) body: GenerateNarrationInput,
  ): Promise<NarrationSegmentResult> {
    return this.narrationService.generateSegmentNarration(user.id, bookId, body);
  }

  @Post('narration/batch')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Batch narration audio ready')
  generateBatchNarration(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: narrationBookIdParamSchema }) bookId: string,
    @Body({ schema: batchNarrationSchema }) body: BatchNarrationInput,
  ): Promise<NarrationSegmentResult[]> {
    return this.narrationService.generateBatchNarration(user.id, bookId, body);
  }

  @Post('segments')
  @ResponseMessage('Book segments stored successfully')
  ingestSegments(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: narrationBookIdParamSchema }) bookId: string,
    @Body({ schema: ingestBookSegmentsSchema }) body: IngestBookSegmentsInput,
  ): Promise<IngestSegmentsResult> {
    return this.narrationService.ingestBookSegments(user.id, bookId, body);
  }

  @Get('chapters')
  @ResponseMessage('Book chapters retrieved successfully')
  listChapters(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: narrationBookIdParamSchema }) bookId: string,
  ) {
    return this.narrationService.listBookChapters(user.id, bookId);
  }

  @Get('segments')
  @ResponseMessage('Book segments retrieved successfully')
  listSegments(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: narrationBookIdParamSchema }) bookId: string,
    @Query('chapterId', { schema: z.uuid().optional() }) chapterId?: string,
  ) {
    return this.narrationService.listBookSegments(user.id, bookId, chapterId);
  }

  @Post('segments/:segmentId/explain')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Clarified passage explanation generated')
  explainSegment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: narrationBookIdParamSchema }) bookId: string,
    @Param('segmentId', { schema: z.uuid() }) segmentId: string,
    @Body({ schema: z.object({ narratorId: z.uuid().optional() }) })
    body: { narratorId?: string },
  ) {
    return this.narrationService.explainSegmentForListening(
      user.id,
      bookId,
      segmentId,
      body.narratorId,
    );
  }
}
