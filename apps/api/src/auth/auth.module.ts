import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { SupabaseAuthGuard } from './supabase-auth.guard.js';
import { SupabaseJwtService } from './supabase-jwt.service.js';

@Module({
  controllers: [AuthController],
  providers: [
    SupabaseJwtService,
    AuthService,
    SupabaseAuthGuard,
    {
      provide: APP_GUARD,
      useExisting: SupabaseAuthGuard,
    },
  ],
  exports: [SupabaseJwtService, AuthService, SupabaseAuthGuard],
})
export class AuthModule {}
