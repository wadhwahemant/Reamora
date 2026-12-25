import { Body, Controller, Get, Patch } from '@nestjs/common';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import {
  type UpdatePreferencesInput,
  updatePreferencesSchema,
  type UserPreferencesResponse,
} from './users.schemas.js';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('preferences')
  @ResponseMessage('User preferences retrieved successfully')
  getPreferences(@CurrentUser() user: AuthenticatedUser): Promise<UserPreferencesResponse> {
    return this.usersService.getPreferences(user.id);
  }

  @Patch('preferences')
  @ResponseMessage('User preferences updated successfully')
  updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: updatePreferencesSchema }) body: UpdatePreferencesInput,
  ): Promise<UserPreferencesResponse> {
    return this.usersService.updatePreferences(user.id, body);
  }
}
