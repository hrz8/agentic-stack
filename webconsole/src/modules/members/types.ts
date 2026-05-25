export type TenantRole = 'admin' | 'uploader';

export type MemberRecord = {
  memberId: string;
  tenantId: string;
  userId: string | null;
  email: string;
  role: TenantRole;
  joinedAt: string;
};
