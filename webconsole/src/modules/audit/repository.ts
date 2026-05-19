import type { AuditEntry } from './types';

export type AuditFilter = {
  tenantSlug?: string;
  agentSlug?: string;
};

export interface AuditRepository {
  list(filter: AuditFilter): Promise<AuditEntry[]>;
}
