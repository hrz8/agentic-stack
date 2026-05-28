import { describe, expect, it } from 'vitest';

import type { Session } from '#/modules/auth/types';
import { ERROR_CODE } from '#/shared/errors/error-codes';

import { TenantsService } from '../service';
import { makeAgent, makeMember, makeStubRepos, makeTenant } from './repo-stubs';

function buildService(): {
  service: TenantsService;
  stubs: ReturnType<typeof makeStubRepos>;
} {
  const stubs = makeStubRepos();
  const service = new TenantsService({
    tenants: stubs.tenants,
    agents: stubs.agents,
    members: stubs.members,
    documents: stubs.documents,
  });
  return { service, stubs };
}

function session(
  tier: 'superadmin' | 'member' = 'superadmin',
  email = 'op@example.com',
): Session {
  return { userId: 'user-1', email, roleTier: tier };
}

describe('TenantsService.registerTenant', () => {
  it('rejects non-superadmin callers', async () => {
    const { service } = buildService();
    await expect(
      service.registerTenant({ name: 'MAB', slug: 'mab' }, session('member')),
    ).rejects.toMatchObject({ code: ERROR_CODE.FORBIDDEN });
  });

  it('rejects invalid slugs with reason and message', async () => {
    const { service } = buildService();
    const result = await service.registerTenant(
      { name: 'MAB', slug: '1bad' },
      session(),
    );
    expect(result.ok).toBe(false);
    if (!result.ok && result.reason === 'invalid-slug') {
      expect(result.message).toBeTruthy();
    }
  });

  it('rejects reserved slugs', async () => {
    const { service } = buildService();
    const result = await service.registerTenant(
      { name: 'Admin Tools', slug: 'admin' },
      session(),
    );
    expect(result.ok).toBe(false);
    if (!result.ok && result.reason === 'invalid-slug') {
      expect(result.message).toContain('reserved');
    }
  });

  it('enforces global slug uniqueness via service-layer pre-flight', async () => {
    const { service } = buildService();
    const first = await service.registerTenant({ name: 'MAB', slug: 'mab' }, session());
    expect(first.ok).toBe(true);
    const second = await service.registerTenant({ name: 'MAB 2', slug: 'mab' }, session());
    expect(second).toEqual({ ok: false, reason: 'duplicate' });
  });

  it('returns a projected Tenant on success', async () => {
    const { service } = buildService();
    const result = await service.registerTenant(
      { name: 'MAB', slug: 'mab' },
      session(),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.tenant.slug).toBe('mab');
      expect(result.tenant.name).toBe('MAB');
      expect(result.tenant.status).toBe('ACTIVE');
      expect(result.tenant.agents).toEqual([]);
    }
  });
});

describe('TenantsService.archiveTenant', () => {
  it('rejects non-superadmin callers', async () => {
    const { service, stubs } = buildService();
    stubs.seedTenant(makeTenant());
    await expect(service.archiveTenant('mab', session('member')))
      .rejects.toMatchObject({ code: ERROR_CODE.FORBIDDEN });
  });

  it('throws TENANT_NOT_FOUND for unknown slugs', async () => {
    const { service } = buildService();
    await expect(service.archiveTenant('ghost', session()))
      .rejects.toMatchObject({ code: ERROR_CODE.TENANT_NOT_FOUND });
  });

  it('cascades: archives all active Agents under the Tenant', async () => {
    const { service, stubs } = buildService();
    const tenant = makeTenant({ tenantId: 't1' });
    stubs.seedTenant(tenant);
    stubs.seedAgent(makeAgent({ tenantId: 't1', slug: 'booking', status: 'ACTIVE' }));
    stubs.seedAgent(makeAgent({ tenantId: 't1', slug: 'care', status: 'ACTIVE' }));

    await service.archiveTenant(tenant.slug, session());

    const agents = stubs.allAgents();
    expect(agents.every((a) => a.status === 'ARCHIVED')).toBe(true);
  });

  it('cascade does not re-archive already-archived agents', async () => {
    const { service, stubs } = buildService();
    const tenant = makeTenant({ tenantId: 't1' });
    stubs.seedTenant(tenant);
    const archivedAgent = makeAgent({ tenantId: 't1', slug: 'old', status: 'ARCHIVED' });
    stubs.seedAgent(archivedAgent);

    await service.archiveTenant(tenant.slug, session());

    expect(stubs.agents.archive).not.toHaveBeenCalledWith(archivedAgent.agentId);
  });

  it('archives only the target tenant, not its siblings', async () => {
    const { service, stubs } = buildService();
    stubs.seedTenant(makeTenant({ tenantId: 't1', slug: 'mab' }));
    stubs.seedTenant(makeTenant({ tenantId: 't2', slug: 'other' }));

    await service.archiveTenant('mab', session());

    const tenants = stubs.allTenants();
    expect(tenants.find((t) => t.slug === 'mab')?.status).toBe('ARCHIVED');
    expect(tenants.find((t) => t.slug === 'other')?.status).toBe('ACTIVE');
  });
});

describe('TenantsService.getAgent (read projection)', () => {
  it('returns null when the tenant is missing', async () => {
    const { service } = buildService();
    expect(await service.getAgent('ghost', 'booking', session())).toBeNull();
  });

  it('returns null when the agent slug is unknown', async () => {
    const { service, stubs } = buildService();
    stubs.seedTenant(makeTenant({ tenantId: 't1' }));
    expect(await service.getAgent('mab', 'ghost', session())).toBeNull();
  });

  it('returns the tenant projection + agent when both exist (superadmin)', async () => {
    const { service, stubs } = buildService();
    const tenant = makeTenant({ tenantId: 't1' });
    stubs.seedTenant(tenant);
    stubs.seedAgent(makeAgent({ tenantId: 't1', slug: 'booking', name: 'Booking' }));
    const result = await service.getAgent('mab', 'booking', session());
    expect(result).not.toBeNull();
    expect(result?.tenant.slug).toBe('mab');
    expect(result?.agent.slug).toBe('booking');
  });
});

describe('TenantsService.listDocuments', () => {
  it('requires tenant membership', async () => {
    const { service, stubs } = buildService();
    const tenant = makeTenant({ tenantId: 't1' });
    stubs.seedTenant(tenant);
    stubs.seedAgent(makeAgent({ tenantId: 't1', slug: 'booking' }));
    await expect(
      service.listDocuments('mab', 'booking', session('member')),
    ).rejects.toMatchObject({ code: ERROR_CODE.FORBIDDEN });
  });

  it('returns documents for tenant members', async () => {
    const { service, stubs } = buildService();
    const tenant = makeTenant({ tenantId: 't1' });
    stubs.seedTenant(tenant);
    const agent = makeAgent({ tenantId: 't1', slug: 'booking' });
    stubs.seedAgent(agent);
    stubs.seedMember(makeMember({
      tenantId: 't1',
      email: 'op@example.com',
      role: 'admin',
    }));
    stubs.seedDocument({
      documentId: 'd1',
      tenantId: 't1',
      agentId: agent.agentId,
      filename: 'menu.pdf',
      size: '120 KB',
      uploader: 'op@example.com',
      lastIngestedAt: null,
    });
    const docs = await service.listDocuments('mab', 'booking', session('member'));
    expect(docs).toHaveLength(1);
    expect(docs[0].filename).toBe('menu.pdf');
  });
});

describe('TenantsService.inviteMember', () => {
  it('requires tenant admin (not just member)', async () => {
    const { service, stubs } = buildService();
    const tenant = makeTenant({ tenantId: 't1' });
    stubs.seedTenant(tenant);
    stubs.seedMember(makeMember({
      tenantId: 't1',
      email: 'op@example.com',
      role: 'uploader',
    }));
    await expect(service.inviteMember({
      tenantSlug: 'mab', email: 'new@example.com', role: 'uploader',
    }, session('member'))).rejects.toMatchObject({ code: ERROR_CODE.FORBIDDEN });
  });

  it('allows tenant admins to invite', async () => {
    const { service, stubs } = buildService();
    const tenant = makeTenant({ tenantId: 't1' });
    stubs.seedTenant(tenant);
    stubs.seedMember(makeMember({
      tenantId: 't1', email: 'op@example.com', role: 'admin',
    }));
    const result = await service.inviteMember({
      tenantSlug: 'mab', email: 'new@example.com', role: 'uploader',
    }, session('member'));
    expect(result.ok).toBe(true);
  });
});

describe('TenantsService.revokeMember', () => {
  it('blocks revoking the last admin', async () => {
    const { service, stubs } = buildService();
    const tenant = makeTenant({ tenantId: 't1' });
    stubs.seedTenant(tenant);
    const adminMember = makeMember({
      tenantId: 't1', email: 'op@example.com', role: 'admin',
    });
    stubs.seedMember(adminMember);
    await expect(service.revokeMember({
      tenantSlug: 'mab', memberId: adminMember.memberId,
    }, session())).rejects.toMatchObject({ code: ERROR_CODE.TENANT_LAST_ADMIN });
  });
});

describe('TenantsService.getOperatorProfile', () => {
  it('reflects the session', () => {
    const { service } = buildService();
    const profile = service.getOperatorProfile(session('superadmin', 'a@b.co'));
    expect(profile).toEqual({ email: 'a@b.co', tier: 'superadmin' });
  });
});

describe('TenantsService.listTenants', () => {
  it('returns projected tenants', async () => {
    const { service, stubs } = buildService();
    stubs.seedTenant(makeTenant({ tenantId: 't1', slug: 'mab' }));
    stubs.seedTenant(makeTenant({ tenantId: 't2', slug: 'other' }));
    const list = await service.listTenants(session());
    expect(list.map((t) => t.slug).sort()).toEqual(['mab', 'other']);
  });
});
