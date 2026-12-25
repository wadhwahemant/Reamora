import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import {
  progressBookIdParamSchema,
  type ReadingProgressResponse,
  type SaveProgressInput,
  saveProgressSchema,
} from './progress.schemas.js';
import { ProgressService } from './progress.service.js';

@Controller('books/:bookId/progress')
export class ProgressController {
  constructor(private readonly progressService: ProgressService) {}

  @Get()
  @ResponseMessage('Listening progress retrieved successfully')
  getProgress(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: progressBookIdParamSchema }) bookId: string,
  ): Promise<ReadingProgressResponse> {
    return this.progressService.getProgress(user.id, bookId);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Listening progress saved')
  saveProgress(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: progressBookIdParamSchema }) bookId: string,
    @Body({ schema: saveProgressSchema }) body: SaveProgressInput,
  ): Promise<ReadingProgressResponse> {
    return this.progressService.saveProgress(user.id, bookId, body);
  }
}
