import { ulid } from 'ulid';
import { vi } from 'vitest';

import type { AgentsRepository } from '#/modules/agents/repository';
import type { AgentRecord } from '#/modules/agents/types';
import { AppError } from '#/shared/errors/app-error';
import { ERROR_CODE } from '#/shared/errors/error-codes';

import type { DocumentsRepository } from '../../documents/repository';
import type { DocumentRecord } from '../../documents/types';
import type { MembersRepository } from '../../members/repository';
import type { MemberRecord, TenantRole } from '../../members/types';
import type { TenantsRepository } from '../repository';
import type { TenantRecord } from '../types';

export type StubRepos = {
  tenants: TenantsRepository;
  agents: AgentsRepository;
  members: MembersRepository;
  documents: DocumentsRepository;
  seedTenant(record: TenantRecord): void;
  seedAgent(record: AgentRecord): void;
  seedMember(record: MemberRecord): void;
  seedDocument(record: DocumentRecord): void;
  allAgents(): AgentRecord[];
  allTenants(): TenantRecord[];
};

export function makeStubRepos(): StubRepos {
  const tenantsById = new Map<string, TenantRecord>();
  const tenantsBySlug = new Map<string, TenantRecord>();
  const agentsById = new Map<string, AgentRecord>();
  const membersById = new Map<string, MemberRecord>();
  const documentsById = new Map<string, DocumentRecord>();

  const tenants: TenantsRepository = {
    create: vi.fn(async (input) => {
      const record: TenantRecord = {
        tenantId: ulid(),
        name: input.name,
        slug: input.slug,
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
        createdBy: input.createdBy,
      };
      tenantsById.set(record.tenantId, record);
      tenantsBySlug.set(record.slug, record);
      return record;
    }),
    get: vi.fn(async (id) => tenantsById.get(id) ?? null),
    getBySlug: vi.fn(async (slug) => tenantsBySlug.get(slug) ?? null),
    list: vi.fn(async () => Array.from(tenantsById.values())),
    update: vi.fn(async (id, patch) => {
      const t = tenantsById.get(id);
      if (!t) {
        throw new AppError(ERROR_CODE.TENANT_NOT_FOUND, 'not found', 404);
      }
      if (patch.name !== undefined) {
        t.name = patch.name;
      }
      return t;
    }),
    archive: vi.fn(async (id) => {
      const t = tenantsById.get(id);
      if (t) {
        t.status = 'ARCHIVED';
      }
    }),
  };

  const agents: AgentsRepository = {
    create: vi.fn(),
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

  const members: MembersRepository = {
    listForTenant: vi.fn(async (tenantId) =>
      Array.from(membersById.values()).filter((m) => m.tenantId === tenantId),
    ),
    invite: vi.fn(async (input) => {
      const record: MemberRecord = {
        memberId: ulid(),
        tenantId: input.tenantId,
        userId: null,
        email: input.email,
        role: input.role,
        joinedAt: new Date().toISOString(),
      };
      membersById.set(record.memberId, record);
      return record;
    }),
    revoke: vi.fn(async (_tenantId, memberId) => {
      membersById.delete(memberId);
    }),
  };

  const documents: DocumentsRepository = {
    listForAgent: vi.fn(async (tenantId, agentId) =>
      Array.from(documentsById.values()).filter(
        (d) => d.tenantId === tenantId && d.agentId === agentId,
      ),
    ),
  };

  return {
    tenants,
    agents,
    members,
    documents,
    seedTenant(r) {
      tenantsById.set(r.tenantId, r);
      tenantsBySlug.set(r.slug, r);
    },
    seedAgent(r) {
      agentsById.set(r.agentId, r);
    },
    seedMember(r) {
      membersById.set(r.memberId, r);
    },
    seedDocument(r) {
      documentsById.set(r.documentId, r);
    },
    allAgents() {
      return Array.from(agentsById.values());
    },
    allTenants() {
      return Array.from(tenantsById.values());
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

export function makeAgent(overrides: Partial<AgentRecord>): AgentRecord {
  return {
    agentId: ulid(),
    tenantId: 'placeholder-tenant',
    name: 'Booking',
    slug: 'booking',
    agentRuntimeArn: 'arn:placeholder',
    agentRuntimeUrl: 'https://placeholder',
    kbId: 'KB-placeholder',
    docsBucket: 'bucket-placeholder',
    docsPrefix: '',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    createdBy: 'user-1',
    ...overrides,
  };
}

export function makeMember(overrides: Partial<MemberRecord> & { tenantId: string; email: string; role: TenantRole }): MemberRecord {
  return {
    memberId: ulid(),
    userId: null,
    joinedAt: new Date().toISOString(),
    ...overrides,
  };
}
