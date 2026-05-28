import { vi } from 'vitest';

import type { Session } from '#/modules/auth/types';
import type { Tenant } from '#/modules/tenants/types';

import type { AuditFilter, AuditRepository } from '../repository';
import type { AuditEntry } from '../types';

export type AuditStubs = {
  audit: AuditRepository;
  tenantsService: {
    getTenant: (slug: string, session: Session) => Promise<Tenant | null>;
  };
  seedEntry(entry: AuditEntry): void;
  setTenants(tenants: Map<string, Tenant>): void;
};

export function makeStubRepos(): AuditStubs {
  const entries: AuditEntry[] = [];
  let tenants = new Map<string, Tenant>();

  const audit: AuditRepository = {
    list: vi.fn(async (filter: AuditFilter) => {
      return entries.filter((e) => {
        if (filter.tenantSlug != null && e.tenant !== filter.tenantSlug) {
          return false;
        }
        if (filter.agentSlug != null && e.agent !== filter.agentSlug) {
          return false;
        }
        return true;
      });
    }),
  };

  const tenantsService = {
    getTenant: vi.fn(async (slug: string, _session: Session) => tenants.get(slug) ?? null),
  };

  return {
    audit,
    tenantsService,
    seedEntry(entry) {
      entries.push(entry);
    },
    setTenants(t) {
      tenants = t;
    },
  };
}

export function makeTenantView(overrides: Partial<Tenant> = {}): Tenant {
  return {
    slug: 'mab',
    name: 'MAB',
    status: 'ACTIVE',
    operatorRole: null,
    agents: [],
    members: [],
    ...overrides,
  };
}
