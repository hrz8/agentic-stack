import { validateSlug } from '#/lib/slug';
import { requireSuperadmin } from '#/modules/auth/authz';
import type { Session } from '#/modules/auth/types';
import type { TenantsRepository } from '#/modules/tenants/repository';
import { AppError } from '#/shared/errors/app-error';
import { ERROR_CODE } from '#/shared/errors/error-codes';

import type { AgentsRepository } from './repository';
import type { AgentRecord } from './types';

export type AgentsServiceDeps = {
  tenants: TenantsRepository;
  agents: AgentsRepository;
  awsRegion: string;
};

export type RegisterAgentInput = {
  tenantSlug: string;
  name: string;
  slug: string;
  agentRuntimeArn: string;
  agentRuntimeUrl?: string;
  kbId: string;
  docsBucket: string;
};

export type RegisterAgentResult =
  | { ok: true; agent: AgentRecord }
  | { ok: false; reason: 'tenant-not-found' }
  | { ok: false; reason: 'duplicate' }
  | { ok: false; reason: 'invalid-slug'; message: string };

export class AgentsService {
  private readonly tenants: TenantsRepository;
  private readonly agents: AgentsRepository;
  private readonly awsRegion: string;

  constructor(deps: AgentsServiceDeps) {
    this.tenants = deps.tenants;
    this.agents = deps.agents;
    this.awsRegion = deps.awsRegion;
  }

  async listForTenant(tenantId: string): Promise<AgentRecord[]> {
    return this.agents.listForTenant(tenantId);
  }

  async get(agentId: string): Promise<AgentRecord | null> {
    return this.agents.get(agentId);
  }

  async getBySlug(tenantId: string, slug: string): Promise<AgentRecord | null> {
    return this.agents.getBySlug(tenantId, slug);
  }

  async register(input: RegisterAgentInput, session: Session): Promise<RegisterAgentResult> {
    requireSuperadmin(session);

    const slugCheck = validateSlug(input.slug);
    if (!slugCheck.ok) {
      return { ok: false, reason: 'invalid-slug', message: slugCheck.message };
    }

    const tenant = await this.tenants.getBySlug(input.tenantSlug);
    if (!tenant) {
      return { ok: false, reason: 'tenant-not-found' };
    }

    const agentRuntimeUrl = input.agentRuntimeUrl?.trim()
      ? input.agentRuntimeUrl
      : deriveAgentRuntimeUrl(this.awsRegion, input.agentRuntimeArn);

    try {
      const created = await this.agents.create({
        tenantId: tenant.tenantId,
        name: input.name,
        slug: input.slug,
        agentRuntimeArn: input.agentRuntimeArn,
        agentRuntimeUrl,
        kbId: input.kbId,
        docsBucket: input.docsBucket,
        createdBy: session.userId,
      });
      return { ok: true, agent: created };
    } catch (err) {
      if (err instanceof AppError && err.code === ERROR_CODE.AGENT_DUPLICATE) {
        return { ok: false, reason: 'duplicate' };
      }
      throw err;
    }
  }

  async archive(tenantSlug: string, agentSlug: string, session: Session): Promise<void> {
    requireSuperadmin(session);
    const tenant = await this.tenants.getBySlug(tenantSlug);
    if (!tenant) {
      throw new AppError(ERROR_CODE.TENANT_NOT_FOUND, 'Tenant not found', 404);
    }
    const agent = await this.agents.getBySlug(tenant.tenantId, agentSlug);
    if (!agent) {
      throw new AppError(ERROR_CODE.AGENT_NOT_FOUND, 'Agent not found', 404);
    }
    await this.agents.archive(agent.agentId);
  }
}

// Mirrors `backend/src/shared/config.ts:resolveAgentUrl` — AgentCore Runtimes
// don't emit a URL output, so both surfaces compute it from the ARN.
export function deriveAgentRuntimeUrl(awsRegion: string, agentRuntimeArn: string): string {
  return `https://bedrock-agentcore.${awsRegion}.amazonaws.com/runtimes/${encodeURIComponent(agentRuntimeArn)}/invocations?qualifier=DEFAULT`;
}
