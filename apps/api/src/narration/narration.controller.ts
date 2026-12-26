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
  type CancelPredictiveInput,
  cancelPredictiveSchema,
  type GenerateNarrationInput,
  generateNarrationSchema,
  type IngestBookSegmentsInput,
  ingestBookSegmentsSchema,
  type IngestSegmentsResult,
  narrationBookIdParamSchema,
  type NarrationSegmentResult,
  type PreparePredictiveInput,
  preparePredictiveSchema,
} from './narration.schemas.js';
import {
  type EvaluateReactionInput,
  evaluateReactionBodySchema,
  type EvaluateReactionResponse,
  type NarratorReactionResponse,
} from './living-narrator.schemas.js';
import { LivingNarratorService } from './living-narrator.service.js';
import { NarrationService } from './narration.service.js';
import {
  type PredictiveMetricsSnapshot,
  PredictiveNarrationService,
  type PreparePredictiveResponse,
} from './predictive-narration.service.js';

@Controller('books/:bookId')
export class NarrationController {
  constructor(
    private readonly narrationService: NarrationService,
    private readonly livingNarratorService: LivingNarratorService,
    private readonly predictiveNarrationService: PredictiveNarrationService,
  ) {}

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

  @Post('reactions/evaluate')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Living narrator reaction evaluated')
  evaluateReaction(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: narrationBookIdParamSchema }) bookId: string,
    @Body({ schema: evaluateReactionBodySchema }) body: EvaluateReactionInput,
  ): Promise<EvaluateReactionResponse> {
    return this.livingNarratorService.evaluateAndGenerateReaction(user.id, bookId, body);
  }

  @Get('reactions')
  @ResponseMessage('Book narrator reactions retrieved successfully')
  listReactions(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: narrationBookIdParamSchema }) bookId: string,
  ): Promise<NarratorReactionResponse[]> {
    return this.livingNarratorService.listBookReactions(user.id, bookId);
  }

  @Post('narration/predictive/prepare')
  @HttpCode(HttpStatus.ACCEPTED)
  @ResponseMessage('Predictive narration preparation scheduled')
  preparePredictive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: narrationBookIdParamSchema }) bookId: string,
    @Body({ schema: preparePredictiveSchema }) body: PreparePredictiveInput,
  ): Promise<PreparePredictiveResponse> {
    return this.predictiveNarrationService.prepareUpcoming(user.id, bookId, body);
  }

  @Post('narration/predictive/cancel')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Predictive narration jobs cancelled')
  cancelPredictive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: narrationBookIdParamSchema }) bookId: string,
    @Body({ schema: cancelPredictiveSchema }) body: CancelPredictiveInput,
  ): { cancelled: number } {
    const cancelled = this.predictiveNarrationService.cancelForBook(
      user.id,
      bookId,
      body.reason,
    );
    return { cancelled };
  }

  @Get('narration/predictive/metrics')
  @ResponseMessage('Predictive narration metrics retrieved')
  getPredictiveMetrics(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: narrationBookIdParamSchema }) bookId: string,
  ): Promise<PredictiveMetricsSnapshot> {
    return this.predictiveNarrationService.getMetricsForBook(user.id, bookId);
  }
}
