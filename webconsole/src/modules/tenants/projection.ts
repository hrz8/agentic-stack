import type { AgentRecord } from '#/modules/agents/types';
import { projectOperatorRole } from '#/modules/auth/authz';
import type { Session } from '#/modules/auth/types';
import type { MemberRecord } from '#/modules/members/types';

import type { AgentSummary, Member, Tenant, TenantRecord } from './types';

export function projectTenant(input: {
  tenant: TenantRecord;
  agents: AgentRecord[];
  members: MemberRecord[];
  session: Session;
}): Tenant {
  const members = input.members.map(toMember);
  return {
    slug: input.tenant.slug,
    name: input.tenant.name,
    status: input.tenant.status,
    operatorRole: projectOperatorRole({ members }, input.session),
    agents: input.agents.map(toAgentSummary),
    members,
  };
}

function toAgentSummary(record: AgentRecord): AgentSummary {
  // TODO(kb-sync): docCount + lastSync* will come from the KB sync subsystem once it ships.
  return {
    slug: record.slug,
    name: record.name,
    status: record.status,
    agentId: record.agentId,
    runtimeArn: record.agentRuntimeArn,
    runtimeUrl: record.agentRuntimeUrl,
    kbId: record.kbId,
    docsBucket: record.docsBucket,
    docCount: 0,
    lastSyncStatus: null,
    lastSyncedAt: null,
  };
}

function toMember(record: MemberRecord): Member {
  return {
    id: record.memberId,
    email: record.email,
    role: record.role,
    joinedAt: record.joinedAt,
  };
}
