import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { signupSchema, updateProfileSchema } from '../../auth/auth.service.js';
import { RolesGuard } from './roles.guard.js';

describe('RolesGuard', () => {
  function buildContext(user: { id: string; role?: 'USER' | 'ADMIN' } | undefined) {
    return {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    } as unknown as ExecutionContext;
  }

  it('allows ADMIN user on @Roles("ADMIN") routes and blocks USER role', () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(['ADMIN']),
    } as unknown as Reflector;

    const guard = new RolesGuard(reflector);

    expect(guard.canActivate(buildContext({ id: 'u1', role: 'ADMIN' }))).toBe(true);
    expect(() => guard.canActivate(buildContext({ id: 'u2', role: 'USER' }))).toThrow(
      ForbiddenException,
    );
    expect(() => guard.canActivate(buildContext(undefined))).toThrow(UnauthorizedException);
  });

  it('strips any role field from signupSchema and updateProfileSchema', () => {
    const parsedSignup = signupSchema.parse({
      displayName: 'Reader',
      email: 'reader@reamora.app',
      password: 'password123',
      role: 'ADMIN',
    });
    expect('role' in parsedSignup).toBe(false);

    const parsedProfile = updateProfileSchema.parse({
      displayName: 'Updated Reader',
      role: 'ADMIN',
    });
    expect('role' in parsedProfile).toBe(false);
  });
});
