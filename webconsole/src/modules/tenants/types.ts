import type { AgentStatus } from '#/modules/agents/types';
import type { TenantRole } from '#/modules/members/types';
export type { TenantRole };

export type TenantStatus = 'ACTIVE' | 'ARCHIVED';
export type SyncStatus = 'QUEUED' | 'RUNNING' | 'COMPLETE' | 'FAILED';

export type TenantRecord = {
  tenantId: string;
  name: string;
  slug: string;
  status: TenantStatus;
  createdAt: string;
  createdBy: string;
};

export type CreateTenantInput = {
  name: string;
  slug: string;
  createdBy: string;
};

export type UpdateTenantPatch = {
  name?: string;
};

export type AgentSummary = {
  slug: string;
  name: string;
  status: AgentStatus;
  agentId: string;
  runtimeArn: string;
  runtimeUrl: string;
  kbId: string;
  docsBucket: string;
  docCount: number;
  lastSyncStatus: SyncStatus | null;
  lastSyncedAt: string | null;
};

export type Member = {
  id: string;
  email: string;
  role: TenantRole;
  joinedAt: string;
};

export type Tenant = {
  slug: string;
  name: string;
  status: TenantStatus;
  operatorRole: TenantRole | null;
  agents: AgentSummary[];
  members: Member[];
};

export type Document = {
  id: string;
  filename: string;
  size: string;
  uploader: string;
  lastIngestedAt: string | null;
};
