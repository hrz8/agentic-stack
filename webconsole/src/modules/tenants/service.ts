import {
  requireSuperadmin,
  requireTenantAdmin,
  requireTenantMember,
} from '#/modules/auth/authz';
import type {
  OperatorProfile,
  Session,
} from '#/modules/auth/types';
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

export class TenantsService {
  constructor(private readonly repo: TenantsRepository) {}

  async listTenants(session: Session): Promise<Tenant[]> {
    const stored = await this.repo.list();
    return stored.map((t) => projectTenant(t, session));
  }

  async getTenant(slug: string, session: Session): Promise<Tenant | null> {
    const stored = await this.repo.get(slug);
    return stored ? projectTenant(stored, session) : null;
  }

  async getAgent(
    tenantSlug: string,
    agentSlug: string,
    session: Session,
  ): Promise<{ tenant: Tenant; agent: AgentSummary } | null> {
    const stored = await this.repo.get(tenantSlug);
    if (!stored) {
      return null;
    }
    const agent = stored.agents.find((a) => a.slug === agentSlug);
    if (!agent) {
      return null;
    }
    const tenant = projectTenant(stored, session);
    if (tenant.operatorRole == null) {
      return null;
    }
    return { tenant, agent };
  }

  async listDocuments(
    tenantSlug: string,
    agentSlug: string,
    session: Session,
  ): Promise<Document[]> {
    const stored = await this.repo.get(tenantSlug);
    if (!stored) {
      throw new AppError(ERROR_CODE.TENANT_NOT_FOUND, 'Tenant not found', 404);
    }
    requireTenantMember(projectTenant(stored, session), session);
    return this.repo.listDocuments(tenantSlug, agentSlug);
  }

  async getBanner(): Promise<string | null> {
    return this.repo.getBanner();
  }

  getOperatorProfile(session: Session): OperatorProfile {
    return { email: session.email, tier: session.roleTier };
  }

  async registerTenant(
    input: { name: string; slug: string },
    session: Session,
  ): Promise<{ ok: true; tenant: Tenant } | { ok: false; reason: 'duplicate' }> {
    requireSuperadmin(session);
    const result = await this.repo.registerTenant(input);
    if (!result.ok) {
      return result;
    }
    return { ok: true, tenant: projectTenant(result.tenant, session) };
  }

  async archiveTenant(slug: string, session: Session): Promise<void> {
    const stored = await this.repo.get(slug);
    if (!stored) {
      throw new AppError(ERROR_CODE.TENANT_NOT_FOUND, 'Tenant not found', 404);
    }
    requireTenantAdmin(projectTenant(stored, session), session);
    await this.repo.archiveTenant(slug);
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
    const stored = await this.repo.get(input.tenantSlug);
    if (!stored) {
      throw new AppError(ERROR_CODE.TENANT_NOT_FOUND, 'Tenant not found', 404);
    }
    requireTenantAdmin(projectTenant(stored, session), session);
    return this.repo.registerAgent(input);
  }

  async archiveAgent(
    tenantSlug: string,
    agentSlug: string,
    session: Session,
  ): Promise<void> {
    const stored = await this.repo.get(tenantSlug);
    if (!stored) {
      throw new AppError(ERROR_CODE.TENANT_NOT_FOUND, 'Tenant not found', 404);
    }
    requireTenantAdmin(projectTenant(stored, session), session);
    await this.repo.archiveAgent(tenantSlug, agentSlug);
  }

  async inviteMember(
    input: { tenantSlug: string; email: string; role: TenantRole },
    session: Session,
  ): Promise<
    { ok: true; member: Member } | { ok: false; reason: 'tenant-not-found' }
  > {
    const stored = await this.repo.get(input.tenantSlug);
    if (!stored) {
      throw new AppError(ERROR_CODE.TENANT_NOT_FOUND, 'Tenant not found', 404);
    }
    requireTenantAdmin(projectTenant(stored, session), session);
    return this.repo.inviteMember(input);
  }

  async revokeMember(
    input: { tenantSlug: string; memberId: string },
    session: Session,
  ): Promise<void> {
    const stored = await this.repo.get(input.tenantSlug);
    if (!stored) {
      throw new AppError(ERROR_CODE.TENANT_NOT_FOUND, 'Tenant not found', 404);
    }
    requireTenantAdmin(projectTenant(stored, session), session);

    const target = stored.members.find((m) => m.id === input.memberId);
    if (target?.role === 'admin') {
      const adminCount = stored.members.filter((m) => m.role === 'admin').length;
      if (adminCount <= 1) {
        throw new AppError(ERROR_CODE.TENANT_LAST_ADMIN, 'Cannot revoke the last admin', 409);
      }
    }
    await this.repo.revokeMember(input.tenantSlug, input.memberId);
  }
}
