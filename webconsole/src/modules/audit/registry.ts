import { getTenantsRepository } from '#/modules/tenants/registry';

import { InMemoryAuditRepository } from './in-memory-repository';
import type { AuditRepository } from './repository';
import { AuditService } from './service';

let auditRepoSingleton: AuditRepository | undefined;
let auditServiceSingleton: AuditService | undefined;

export function getAuditRepository(): AuditRepository {
  if (auditRepoSingleton) {
    return auditRepoSingleton;
  }
  auditRepoSingleton = new InMemoryAuditRepository();
  return auditRepoSingleton;
}

export function getAuditService(): AuditService {
  if (auditServiceSingleton) {
    return auditServiceSingleton;
  }
  auditServiceSingleton = new AuditService(getAuditRepository(), getTenantsRepository());
  return auditServiceSingleton;
}

/** Test-only — swap singletons. */
export function __setAuditRepository(repo: AuditRepository | undefined): void {
  auditRepoSingleton = repo;
  auditServiceSingleton = undefined;
}

export function __setAuditService(service: AuditService | undefined): void {
  auditServiceSingleton = service;
}
