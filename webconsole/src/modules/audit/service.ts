import { requireSuperadmin, requireTenantMember } from '#/modules/auth/authz';
import type { Session } from '#/modules/auth/types';
import type { TenantsService } from '#/modules/tenants/service';
import { AppError } from '#/shared/errors/app-error';
import { ERROR_CODE } from '#/shared/errors/error-codes';

import type { AuditFilter, AuditRepository } from './repository';
import type { AuditEntry } from './types';

export class AuditService {
  constructor(
    private readonly auditRepo: AuditRepository,
    private readonly tenantsService: TenantsService,
  ) {}

  async listAudit(filter: AuditFilter, session: Session): Promise<AuditEntry[]> {
    if (filter.tenantSlug) {
      const tenant = await this.tenantsService.getTenant(filter.tenantSlug, session);
      if (!tenant) {
        throw new AppError(ERROR_CODE.AUDIT_TENANT_NOT_FOUND, 'Tenant not found', 404);
      }
      requireTenantMember(tenant, session);
    } else {
      requireSuperadmin(session);
    }
    return this.auditRepo.list(filter);
  }
}
