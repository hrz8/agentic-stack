import { projectOperatorRole } from '#/modules/auth/authz';
import type { Session } from '#/modules/auth/types';

import type { StoredTenant } from './repository';
import type { Tenant } from './types';

export function projectTenant(stored: StoredTenant, session: Session): Tenant {
  return {
    slug: stored.slug,
    name: stored.name,
    status: stored.status,
    operatorRole: projectOperatorRole(stored, session),
    agents: stored.agents,
    members: stored.members,
  };
}
