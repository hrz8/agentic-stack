import type { AgentRecord, CreateAgentInput, UpdateAgentPatch } from './types';

export interface AgentsRepository {
  create(input: CreateAgentInput): Promise<AgentRecord>;
  get(agentId: string): Promise<AgentRecord | null>;
  listForTenant(tenantId: string): Promise<AgentRecord[]>;
  getBySlug(tenantId: string, slug: string): Promise<AgentRecord | null>;
  update(agentId: string, patch: UpdateAgentPatch): Promise<AgentRecord>;
  archive(agentId: string): Promise<void>;
}
