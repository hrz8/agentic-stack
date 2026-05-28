import { InMemoryAuditRepository } from './in-memory-repository';
import type { AuditRepository } from './repository';

let auditRepoSingleton: AuditRepository | undefined;

export function getAuditRepository(): AuditRepository {
  if (auditRepoSingleton) {
    return auditRepoSingleton;
  }
  auditRepoSingleton = new InMemoryAuditRepository();
  return auditRepoSingleton;
}

export function __setAuditRepository(repo: AuditRepository | undefined): void {
  auditRepoSingleton = repo;
}
