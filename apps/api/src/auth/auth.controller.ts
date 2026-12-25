import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post } from '@nestjs/common';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { Public } from '../common/decorators/public.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import {
  type AuthSessionResponse,
  AuthService,
  type LoginInput,
  loginSchema,
  type SignupInput,
  signupSchema,
  type UpdateProfileInput,
  updateProfileSchema,
} from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('signup')
  @ResponseMessage('Account created and authenticated')
  signup(@Body({ schema: signupSchema }) body: SignupInput): Promise<AuthSessionResponse> {
    return this.authService.signup(body);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Signed in successfully')
  login(@Body({ schema: loginSchema }) body: LoginInput): Promise<AuthSessionResponse> {
    return this.authService.login(body);
  }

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
