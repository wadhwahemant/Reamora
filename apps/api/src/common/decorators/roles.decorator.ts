import { SetMetadata } from '@nestjs/common';

export type AppUserRole = 'USER' | 'ADMIN';

export const ROLES_KEY = 'reamora_roles';

/**
 * Restricts a controller or route handler to users with one of the specified roles.
 */
export const Roles = (...roles: AppUserRole[]) => SetMetadata(ROLES_KEY, roles);
