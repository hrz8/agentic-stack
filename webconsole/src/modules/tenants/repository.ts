import type {
  AgentSummary,
  Document,
  Member,
  Tenant,
  TenantRole,
} from './types';

export type StoredTenant = Omit<Tenant, 'operatorRole'>;

export type RegisterAgentInput = {
  tenantSlug: string;
  name: string;
  slug: string;
  agentId: string;
  runtimeArn: string;
  runtimeUrl: string;
  kbId: string;
  docsBucket: string;
};

export type InviteMemberInput = {
  tenantSlug: string;
  email: string;
  role: TenantRole;
};

export interface TenantsRepository {
  list(): Promise<StoredTenant[]>;
  get(slug: string): Promise<StoredTenant | null>;
  listDocuments(tenantSlug: string, agentSlug: string): Promise<Document[]>;
  getBanner(): Promise<string | null>;
  registerTenant(input: {
    name: string;
    slug: string;
  }): Promise<{ ok: false; reason: 'duplicate' } | { ok: true; tenant: StoredTenant }>;
  archiveTenant(slug: string): Promise<void>;
  registerAgent(input: RegisterAgentInput): Promise<
    | { ok: false; reason: 'tenant-not-found' | 'duplicate' }
    | { ok: true; agent: AgentSummary }
  >;
  archiveAgent(tenantSlug: string, agentSlug: string): Promise<void>;
  inviteMember(
    input: InviteMemberInput,
  ): Promise<{ ok: false; reason: 'tenant-not-found' } | { ok: true; member: Member }>;
  revokeMember(tenantSlug: string, memberId: string): Promise<void>;
}
