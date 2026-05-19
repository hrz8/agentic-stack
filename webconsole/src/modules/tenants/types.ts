/**
 * Tenants domain types. Pure shapes — no UI helpers, no formatting.
 */

export type TenantStatus = 'ACTIVE' | 'ARCHIVED';
export type SyncStatus = 'QUEUED' | 'RUNNING' | 'COMPLETE' | 'FAILED';
export type TenantRole = 'admin' | 'uploader';

export type AgentSummary = {
  slug: string;
  name: string;
  status: TenantStatus;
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
  /** Per-operator projection. Computed by the service from members × session. */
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
