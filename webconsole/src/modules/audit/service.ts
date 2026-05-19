import { requireSuperadmin, requireTenantMember } from '#/modules/auth/authz';
import type { Session } from '#/modules/auth/types';
import { projectTenant } from '#/modules/tenants/projection';
import type { TenantsRepository } from '#/modules/tenants/repository';
import { AppError } from '#/shared/errors/app-error';
import { ERROR_CODE } from '#/shared/errors/error-codes';

import type { AuditFilter, AuditRepository } from './repository';
import type { AuditEntry } from './types';

export class AuditService {
  constructor(
    private readonly auditRepo: AuditRepository,
    private readonly tenantsRepo: TenantsRepository,
  ) {}

  async listAudit(filter: AuditFilter, session: Session): Promise<AuditEntry[]> {
    if (filter.tenantSlug) {
      const stored = await this.tenantsRepo.get(filter.tenantSlug);
      if (!stored) {
        throw new AppError(ERROR_CODE.AUDIT_TENANT_NOT_FOUND, 'Tenant not found', 404);
      }
      requireTenantMember(projectTenant(stored, session), session);
    } else {
      requireSuperadmin(session);
    }
    return this.auditRepo.list(filter);
  }
}
