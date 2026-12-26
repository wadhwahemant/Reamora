import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedUser } from '../decorators/current-user.decorator.js';
import { type AppUserRole, ROLES_KEY } from '../decorators/roles.decorator.js';

/**
 * Server-side authorization guard enforcing `@Roles(...)` against the DB-backed `request.user.role`.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<AppUserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    if (!request.user) {
      throw new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Authentication required.',
      });
    }

    const userRole: AppUserRole = request.user.role === 'ADMIN' ? 'ADMIN' : 'USER';
    if (!requiredRoles.includes(userRole)) {
      throw new ForbiddenException({
        code: 'ADMIN_REQUIRED',
        message: 'Administrator privileges are required for this action.',
      });
    }

    return true;
  }
}
