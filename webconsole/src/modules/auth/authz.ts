import type { Tenant, TenantRole } from '#/modules/tenants/types';
import { AppError } from '#/shared/errors/app-error';
import { ERROR_CODE } from '#/shared/errors/error-codes';

import type { Session } from './types';

export function projectOperatorRole(
  tenant: Pick<Tenant, 'members'>,
  session: Pick<Session, 'email' | 'roleTier'>,
): TenantRole | null {
  if (session.roleTier === 'superadmin') {
    return 'admin';
  }
  return tenant.members.find((m) => m.email === session.email)?.role ?? null;
}

export function requireSuperadmin(session: Session): void {
  if (session.roleTier !== 'superadmin') {
    throw new AppError(ERROR_CODE.FORBIDDEN, 'Forbidden', 403);
  }
}

export function requireTenantAdmin(tenant: Tenant, session: Session): void {
  const role = projectOperatorRole(tenant, session);
  if (role !== 'admin') {
    throw new AppError(ERROR_CODE.FORBIDDEN, 'Forbidden', 403);
  }
}

export function requireTenantMember(tenant: Tenant, session: Session): void {
  const role = projectOperatorRole(tenant, session);
  if (role == null) {
    throw new AppError(ERROR_CODE.FORBIDDEN, 'Forbidden', 403);
  }
}
