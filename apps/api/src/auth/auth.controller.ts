import { Body, Controller, Get, Patch } from '@nestjs/common';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { AuthService, type UpdateProfileInput, updateProfileSchema } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('me')
  @ResponseMessage('Authenticated user retrieved successfully')
  getMe(@CurrentUser() user: AuthenticatedUser): Promise<AuthenticatedUser> {
    return this.authService.getCurrentProfile(user);
  }

  @Patch('me')
  @ResponseMessage('Profile updated successfully')
  updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: updateProfileSchema }) body: UpdateProfileInput,
  ): Promise<AuthenticatedUser> {
    return this.authService.updateCurrentProfile(user.id, body);
  }
}
