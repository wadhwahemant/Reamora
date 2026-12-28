import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import {
  type EnchantedStreakSummaryResponse,
  type GetStreaksQueryInput,
  getStreaksQuerySchema,
  milestoneParamSchema,
  type ProtectStreakInput,
  protectStreakSchema,
  type RecordActivityInput,
  recordActivitySchema,
  type UpdateGoalInput,
  updateGoalSchema,
} from './streaks.schemas.js';
import { StreaksService } from './streaks.service.js';

@Controller('streaks')
export class StreaksController {
  constructor(private readonly streaksService: StreaksService) {}

  @Get()
  @ResponseMessage('Reading streak summary retrieved successfully')
  getStreakSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query({ schema: getStreaksQuerySchema }) query: GetStreaksQueryInput,
  ): Promise<EnchantedStreakSummaryResponse> {
    return this.streaksService.getStreakSummary(user.id, {
      timezone: query.timezone,
      month: query.month,
    });
  }

  @Post('activity')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Qualifying reading activity recorded')
  recordActivity(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: recordActivitySchema }) body: RecordActivityInput,
  ): Promise<EnchantedStreakSummaryResponse> {
    return this.streaksService.recordActivity(user.id, body);
  }

  @Patch('goal')
  @ResponseMessage('Daily reading goal updated')
  updateGoal(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: updateGoalSchema }) body: UpdateGoalInput,
  ): Promise<EnchantedStreakSummaryResponse> {
    return this.streaksService.updateGoal(user.id, body);
  }

  @Post('protect')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('The Timeless Hourglass shielded yesterday successfully')
  protectMissedDay(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: protectStreakSchema }) body: ProtectStreakInput,
  ): Promise<EnchantedStreakSummaryResponse> {
    return this.streaksService.protectMissedDay(user.id, body);
  }

  @Post('milestones/:days/dismiss')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Milestone celebration acknowledged')
  dismissMilestone(
    @CurrentUser() user: AuthenticatedUser,
    @Param('days', { schema: milestoneParamSchema }) days: number,
    @Query({ schema: getStreaksQuerySchema }) query: GetStreaksQueryInput,
  ): Promise<EnchantedStreakSummaryResponse> {
    return this.streaksService.dismissMilestone(user.id, days, query.timezone);
  }
}
