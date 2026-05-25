import { ulid } from 'ulid';

import type { InviteMemberInput, MembersRepository } from './repository';
import type { MemberRecord } from './types';

export class InMemoryMembersRepository implements MembersRepository {
  private readonly members: MemberRecord[];

  constructor(seed: MemberRecord[] = []) {
    this.members = [...seed];
  }

  async listForTenant(tenantId: string): Promise<MemberRecord[]> {
    return this.members.filter((m) => m.tenantId === tenantId);
  }

  async invite(input: InviteMemberInput): Promise<MemberRecord> {
    const record: MemberRecord = {
      memberId: ulid(),
      tenantId: input.tenantId,
      userId: null,
      email: input.email,
      role: input.role,
      joinedAt: new Date().toISOString().slice(0, 10),
    };
    this.members.push(record);
    return record;
  }

  async revoke(tenantId: string, memberId: string): Promise<void> {
    const idx = this.members.findIndex(
      (m) => m.tenantId === tenantId && m.memberId === memberId,
    );
    if (idx >= 0) {
      this.members.splice(idx, 1);
    }
  }
}
