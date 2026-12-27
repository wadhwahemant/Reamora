import { Injectable } from '@nestjs/common';
import { AuthGuard } from './auth.guard.js';

export { AuthGuard, type AuthenticatedRequest } from './auth.guard.js';

/**
 * Backward-compatible alias for `AuthGuard`, supporting both server-managed
 * HTTP-only session cookies and Supabase Bearer JWTs.
 */
@Injectable()
export class SupabaseAuthGuard extends AuthGuard {}
