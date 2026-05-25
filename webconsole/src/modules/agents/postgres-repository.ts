import type { AgentsRepository } from './repository';
import type { AgentRecord, CreateAgentInput, UpdateAgentPatch } from './types';

export class PostgresAgentsRepository implements AgentsRepository {
  async create(_input: CreateAgentInput): Promise<AgentRecord> {
    throw new Error('not implemented: PostgresAgentsRepository.create — see Epic 15');
  }

  async get(_agentId: string): Promise<AgentRecord | null> {
    throw new Error('not implemented: PostgresAgentsRepository.get — see Epic 15');
  }

  async listForTenant(_tenantId: string): Promise<AgentRecord[]> {
    throw new Error('not implemented: PostgresAgentsRepository.listForTenant — see Epic 15');
  }

  async getBySlug(_tenantId: string, _slug: string): Promise<AgentRecord | null> {
    throw new Error('not implemented: PostgresAgentsRepository.getBySlug — see Epic 15');
  }

  async update(_agentId: string, _patch: UpdateAgentPatch): Promise<AgentRecord> {
    throw new Error('not implemented: PostgresAgentsRepository.update — see Epic 15');
  }

  async archive(_agentId: string): Promise<void> {
    throw new Error('not implemented: PostgresAgentsRepository.archive — see Epic 15');
  }
}
