import { ulid } from 'ulid';
import { vi } from 'vitest';

import { AppError } from '#/shared/errors/app-error';
import { ERROR_CODE } from '#/shared/errors/error-codes';

import type { TenantsRepository } from '../../tenants/repository';
import type { TenantRecord } from '../../tenants/types';
import type { AgentsRepository } from '../repository';
import type { AgentRecord } from '../types';

export type StubRepos = {
  tenants: TenantsRepository;
  agents: AgentsRepository;
  seedTenant(record: TenantRecord): void;
  seedAgent(record: AgentRecord): void;
  allAgents(): AgentRecord[];
};

export function makeStubRepos(): StubRepos {
  const tenantsById = new Map<string, TenantRecord>();
  const tenantsBySlug = new Map<string, TenantRecord>();
  const agentsById = new Map<string, AgentRecord>();

  const tenants: TenantsRepository = {
    create: vi.fn(),
    get: vi.fn(async (id) => tenantsById.get(id) ?? null),
    getBySlug: vi.fn(async (slug) => tenantsBySlug.get(slug) ?? null),
    list: vi.fn(async () => Array.from(tenantsById.values())),
    update: vi.fn(),
    archive: vi.fn(async (id) => {
      const t = tenantsById.get(id);
      if (t) {
        t.status = 'ARCHIVED';
      }
    }),
  };

  const agents: AgentsRepository = {
    create: vi.fn(async (input) => {
      for (const existing of agentsById.values()) {
        if (existing.tenantId === input.tenantId && existing.slug === input.slug) {
          throw new AppError(
            ERROR_CODE.AGENT_DUPLICATE,
            `Agent slug already used in tenant: ${input.slug}`,
            409,
          );
        }
      }
      const record: AgentRecord = {
        agentId: ulid(),
        tenantId: input.tenantId,
        name: input.name,
        slug: input.slug,
        agentRuntimeArn: input.agentRuntimeArn,
        agentRuntimeUrl: input.agentRuntimeUrl,
        kbId: input.kbId,
        docsBucket: input.docsBucket,
        docsPrefix: input.docsPrefix ?? '',
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
        createdBy: input.createdBy,
      };
      agentsById.set(record.agentId, record);
      return record;
    }),
    get: vi.fn(async (id) => agentsById.get(id) ?? null),
    listForTenant: vi.fn(async (tenantId) =>
      Array.from(agentsById.values()).filter((a) => a.tenantId === tenantId),
    ),
    getBySlug: vi.fn(async (tenantId, slug) =>
      Array.from(agentsById.values()).find(
        (a) => a.tenantId === tenantId && a.slug === slug,
      ) ?? null,
    ),
    update: vi.fn(),
    archive: vi.fn(async (id) => {
      const a = agentsById.get(id);
      if (a) {
        a.status = 'ARCHIVED';
      }
    }),
  };

  return {
    tenants,
    agents,
    seedTenant(record) {
      tenantsById.set(record.tenantId, record);
      tenantsBySlug.set(record.slug, record);
    },
    seedAgent(record) {
      agentsById.set(record.agentId, record);
    },
    allAgents() {
      return Array.from(agentsById.values());
    },
  };
}

export function makeTenant(overrides: Partial<TenantRecord> = {}): TenantRecord {
  return {
    tenantId: ulid(),
    name: 'MAB',
    slug: 'mab',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    createdBy: 'user-1',
    ...overrides,
  };
}
