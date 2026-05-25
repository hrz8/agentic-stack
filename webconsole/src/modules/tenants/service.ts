import type { AgentsRepository } from '#/modules/agents/repository';
import {
  requireSuperadmin,
  requireTenantAdmin,
  requireTenantMember,
} from '#/modules/auth/authz';
import type { OperatorProfile, Session } from '#/modules/auth/types';
import type { DocumentsRepository } from '#/modules/documents/repository';
import type { DocumentRecord } from '#/modules/documents/types';
import type { MembersRepository } from '#/modules/members/repository';
import { AppError } from '#/shared/errors/app-error';
import { ERROR_CODE } from '#/shared/errors/error-codes';

import { projectTenant } from './projection';
import type { TenantsRepository } from './repository';
import type {
  AgentSummary,
  Document,
  Member,
  Tenant,
  TenantRole,
} from './types';

export type TenantsServiceDeps = {
  tenants: TenantsRepository;
  agents: AgentsRepository;
  members: MembersRepository;
  documents: DocumentsRepository;
};

export class TenantsService {
  private readonly tenants: TenantsRepository;
  private readonly agents: AgentsRepository;
  private readonly members: MembersRepository;
  private readonly documents: DocumentsRepository;

  constructor(deps: TenantsServiceDeps) {
    this.tenants = deps.tenants;
    this.agents = deps.agents;
    this.members = deps.members;
    this.documents = deps.documents;
  }

  async listTenants(session: Session): Promise<Tenant[]> {
    const records = await this.tenants.list();
    return Promise.all(records.map((tenant) => this.composeTenantView(tenant, session)));
  }

  async getTenant(slug: string, session: Session): Promise<Tenant | null> {
    const record = await this.tenants.getBySlug(slug);
    if (!record) {
      return null;
    }
    return this.composeTenantView(record, session);
  }

  async getAgent(
    tenantSlug: string,
    agentSlug: string,
    session: Session,
  ): Promise<{ tenant: Tenant; agent: AgentSummary } | null> {
    const record = await this.tenants.getBySlug(tenantSlug);
    if (!record) {
      return null;
    }
    const tenant = await this.composeTenantView(record, session);
    if (tenant.operatorRole == null) {
      return null;
    }
    const agent = tenant.agents.find((a) => a.slug === agentSlug);
    if (!agent) {
      return null;
    }
    return { tenant, agent };
  }

  async listDocuments(
    tenantSlug: string,
    agentSlug: string,
    session: Session,
  ): Promise<Document[]> {
    const record = await this.tenants.getBySlug(tenantSlug);
    if (!record) {
      throw new AppError(ERROR_CODE.TENANT_NOT_FOUND, 'Tenant not found', 404);
    }
    const tenant = await this.composeTenantView(record, session);
    requireTenantMember(tenant, session);
    const agent = tenant.agents.find((a) => a.slug === agentSlug);
    if (!agent) {
      throw new AppError(ERROR_CODE.AGENT_NOT_FOUND, 'Agent not found', 404);
    }
    const docs = await this.documents.listForAgent(record.tenantId, agent.agentId);
    return docs.map(toDocumentView);
  }

  async getBanner(): Promise<string | null> {
    // TODO(banner): wire to a real source (Parameter Store / config table). Returns null until then so the UI hides the banner.
    return null;
  }

  getOperatorProfile(session: Session): OperatorProfile {
    return { email: session.email, tier: session.roleTier };
  }

  async registerTenant(
    input: { name: string; slug: string },
    session: Session,
  ): Promise<{ ok: true; tenant: Tenant } | { ok: false; reason: 'duplicate' }> {
    requireSuperadmin(session);
    try {
      const record = await this.tenants.create({
        name: input.name,
        slug: input.slug,
        createdBy: session.userId,
      });
      const tenant = await this.composeTenantView(record, session);
      return { ok: true, tenant };
    } catch (err) {
      if (err instanceof AppError && err.code === ERROR_CODE.TENANT_DUPLICATE) {
        return { ok: false, reason: 'duplicate' };
      }
      throw err;
    }
  }

  async archiveTenant(slug: string, session: Session): Promise<void> {
    const record = await this.tenants.getBySlug(slug);
    if (!record) {
      throw new AppError(ERROR_CODE.TENANT_NOT_FOUND, 'Tenant not found', 404);
    }
    const tenant = await this.composeTenantView(record, session);
    requireTenantAdmin(tenant, session);
    await this.tenants.archive(record.tenantId);
  }

  async registerAgent(
    input: {
      tenantSlug: string;
      name: string;
      slug: string;
      agentId: string;
      runtimeArn: string;
      runtimeUrl: string;
      kbId: string;
      docsBucket: string;
    },
    session: Session,
  ): Promise<
    | { ok: true; agent: AgentSummary }
    | { ok: false; reason: 'tenant-not-found' | 'duplicate' }
  > {
    const record = await this.tenants.getBySlug(input.tenantSlug);
    if (!record) {
      throw new AppError(ERROR_CODE.TENANT_NOT_FOUND, 'Tenant not found', 404);
    }
    const tenant = await this.composeTenantView(record, session);
    requireTenantAdmin(tenant, session);
    try {
      const created = await this.agents.create({
        tenantId: record.tenantId,
        name: input.name,
        slug: input.slug,
        agentRuntimeArn: input.runtimeArn,
        agentRuntimeUrl: input.runtimeUrl,
        kbId: input.kbId,
        docsBucket: input.docsBucket,
        createdBy: session.userId,
      });
      return {
        ok: true,
        agent: {
          slug: created.slug,
          name: created.name,
          status: created.status,
          agentId: created.agentId,
          runtimeArn: created.agentRuntimeArn,
          runtimeUrl: created.agentRuntimeUrl,
          kbId: created.kbId,
          docsBucket: created.docsBucket,
          docCount: 0,
          lastSyncStatus: null,
          lastSyncedAt: null,
        },
      };
    } catch (err) {
      if (err instanceof AppError && err.code === ERROR_CODE.AGENT_DUPLICATE) {
        return { ok: false, reason: 'duplicate' };
      }
      throw err;
    }
  }

  async archiveAgent(
    tenantSlug: string,
    agentSlug: string,
    session: Session,
  ): Promise<void> {
    const record = await this.tenants.getBySlug(tenantSlug);
    if (!record) {
      throw new AppError(ERROR_CODE.TENANT_NOT_FOUND, 'Tenant not found', 404);
    }
    const tenant = await this.composeTenantView(record, session);
    requireTenantAdmin(tenant, session);
    const agent = await this.agents.getBySlug(record.tenantId, agentSlug);
    if (!agent) {
      throw new AppError(ERROR_CODE.AGENT_NOT_FOUND, 'Agent not found', 404);
    }
    await this.agents.archive(agent.agentId);
  }

  async inviteMember(
    input: { tenantSlug: string; email: string; role: TenantRole },
    session: Session,
  ): Promise<
    { ok: true; member: Member } | { ok: false; reason: 'tenant-not-found' }
  > {
    const record = await this.tenants.getBySlug(input.tenantSlug);
    if (!record) {
      throw new AppError(ERROR_CODE.TENANT_NOT_FOUND, 'Tenant not found', 404);
    }
    const tenant = await this.composeTenantView(record, session);
    requireTenantAdmin(tenant, session);
    const created = await this.members.invite({
      tenantId: record.tenantId,
      email: input.email,
      role: input.role,
    });
    return {
      ok: true,
      member: {
        id: created.memberId,
        email: created.email,
        role: created.role,
        joinedAt: created.joinedAt,
      },
    };
  }

  async revokeMember(
    input: { tenantSlug: string; memberId: string },
    session: Session,
  ): Promise<void> {
    const record = await this.tenants.getBySlug(input.tenantSlug);
    if (!record) {
      throw new AppError(ERROR_CODE.TENANT_NOT_FOUND, 'Tenant not found', 404);
    }
    const tenant = await this.composeTenantView(record, session);
    requireTenantAdmin(tenant, session);
    const target = tenant.members.find((m) => m.id === input.memberId);
    if (target?.role === 'admin') {
      const adminCount = tenant.members.filter((m) => m.role === 'admin').length;
      if (adminCount <= 1) {
        throw new AppError(ERROR_CODE.TENANT_LAST_ADMIN, 'Cannot revoke the last admin', 409);
      }
    }
    await this.members.revoke(record.tenantId, input.memberId);
  }

  async composeTenantView(record: import('./types').TenantRecord, session: Session): Promise<Tenant> {
    const [agents, members] = await Promise.all([
      this.agents.listForTenant(record.tenantId),
      this.members.listForTenant(record.tenantId),
    ]);
    return projectTenant({ tenant: record, agents, members, session });
  }
}

function toDocumentView(record: DocumentRecord): Document {
  return {
    id: record.documentId,
    filename: record.filename,
    size: record.size,
    uploader: record.uploader,
    lastIngestedAt: record.lastIngestedAt,
  };
}
