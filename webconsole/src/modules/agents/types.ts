export type AgentStatus = 'ACTIVE' | 'ARCHIVED';

export type AgentRecord = {
  agentId: string;
  tenantId: string;
  name: string;
  slug: string;
  agentRuntimeArn: string;
  agentRuntimeUrl: string;
  kbId: string;
  docsBucket: string;
  docsPrefix: string;
  status: AgentStatus;
  createdAt: string;
  createdBy: string;
};

export type CreateAgentInput = {
  tenantId: string;
  name: string;
  slug: string;
  agentRuntimeArn: string;
  agentRuntimeUrl: string;
  kbId: string;
  docsBucket: string;
  docsPrefix?: string;
  createdBy: string;
};

export type UpdateAgentPatch = {
  name?: string;
  agentRuntimeArn?: string;
  agentRuntimeUrl?: string;
  kbId?: string;
  docsBucket?: string;
  docsPrefix?: string;
};
