import type { MemberRecord, TenantRole } from './types';

export type InviteMemberInput = {
  tenantId: string;
  email: string;
  role: TenantRole;
};

export interface MembersRepository {
  listForTenant(tenantId: string): Promise<MemberRecord[]>;
  invite(input: InviteMemberInput): Promise<MemberRecord>;
  revoke(tenantId: string, memberId: string): Promise<void>;
}
