import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthRateLimiterService } from './auth-rate-limiter.service.js';
import { AuthService } from './auth.service.js';
import { GoogleAuthStrategy } from './auth.strategy.js';
import { SessionService } from './session.service.js';
import { SupabaseAuthGuard } from './supabase-auth.guard.js';
import { SupabaseJwtService } from './supabase-jwt.service.js';

@Module({
  controllers: [AuthController],
  providers: [
    AuthRateLimiterService,
    SessionService,
    GoogleAuthStrategy,
    SupabaseJwtService,
    AuthService,
    AuthGuard,
    SupabaseAuthGuard,
    {
      provide: APP_GUARD,
      useExisting: AuthGuard,
    },
  ],
  exports: [
    SupabaseJwtService,
    SessionService,
    GoogleAuthStrategy,
    AuthService,
    AuthGuard,
    SupabaseAuthGuard,
    AuthRateLimiterService,
  ],
})
export class AuthModule {}
