import { describe, expect, it } from 'vitest';

import type { Session } from '#/modules/auth/types';
import type { TenantsService } from '#/modules/tenants/service';
import { ERROR_CODE } from '#/shared/errors/error-codes';

import { AuditService } from '../service';
import { makeStubRepos, makeTenantView } from './repo-stubs';

function buildService(): {
  service: AuditService;
  stubs: ReturnType<typeof makeStubRepos>;
} {
  const stubs = makeStubRepos();
  // Service only calls `tenantsService.getTenant`; cast the thin stub.
  const service = new AuditService(stubs.audit, stubs.tenantsService as unknown as TenantsService);
  return { service, stubs };
}

function session(tier: 'superadmin' | 'member' = 'member', email = 'op@example.com'): Session {
  return { userId: 'user-1', email, roleTier: tier };
}

describe('AuditService.listAudit — tenant-scoped branch', () => {
  it('throws when the tenant slug is unknown', async () => {
    const { service } = buildService();
    await expect(
      service.listAudit({ tenantSlug: 'ghost' }, session()),
    ).rejects.toMatchObject({ code: ERROR_CODE.AUDIT_TENANT_NOT_FOUND });
  });

  it('blocks non-members', async () => {
    const { service, stubs } = buildService();
    stubs.setTenants(new Map([
      ['mab', makeTenantView({ slug: 'mab', operatorRole: null })],
    ]));
    await expect(
      service.listAudit({ tenantSlug: 'mab' }, session()),
    ).rejects.toMatchObject({ code: ERROR_CODE.FORBIDDEN });
  });

  it('permits tenant members', async () => {
    const { service, stubs } = buildService();
    // requireTenantMember re-projects via members[].email — the projected
    // operatorRole alone isn't enough; members must contain the session email.
    stubs.setTenants(new Map([
      ['mab', makeTenantView({
        slug: 'mab',
        operatorRole: 'uploader',
        members: [{ id: 'm1', email: 'op@example.com', role: 'uploader', joinedAt: '' }],
      })],
    ]));
    stubs.seedEntry({
      ts: '2026-05-25T00:00:00Z',
      actor: 'op@example.com',
      action: 'document.upload',
      target: 'menu.pdf',
      tenant: 'mab',
      agent: 'booking',
      payload: {},
    });
    const rows = await service.listAudit({ tenantSlug: 'mab' }, session());
    expect(rows).toHaveLength(1);
  });

  it('permits superadmins even without a TenantMembership', async () => {
    const { service, stubs } = buildService();
    // projectOperatorRole returns 'admin' for superadmins regardless of members.
    stubs.setTenants(new Map([
      ['mab', makeTenantView({ slug: 'mab', operatorRole: 'admin' })],
    ]));
    const rows = await service.listAudit({ tenantSlug: 'mab' }, session('superadmin'));
    expect(rows).toEqual([]);
  });

  it('passes agentSlug filter through to the repository', async () => {
    const { service, stubs } = buildService();
    stubs.setTenants(new Map([
      ['mab', makeTenantView({ slug: 'mab', operatorRole: 'admin' })],
    ]));
    stubs.seedEntry({
      ts: '2026-05-25T00:00:00Z', actor: 'op', action: 'kb.sync.trigger',
      target: 'kb', tenant: 'mab', agent: 'booking', payload: {},
    });
    stubs.seedEntry({
      ts: '2026-05-25T00:00:00Z', actor: 'op', action: 'kb.sync.trigger',
      target: 'kb', tenant: 'mab', agent: 'care', payload: {},
    });
    const rows = await service.listAudit({ tenantSlug: 'mab', agentSlug: 'booking' }, session('superadmin'));
    expect(rows.map((r) => r.agent)).toEqual(['booking']);
  });
});

describe('AuditService.listAudit — superadmin-only branch (no tenantSlug)', () => {
  it('blocks non-superadmins', async () => {
    const { service } = buildService();
    await expect(
      service.listAudit({}, session('member')),
    ).rejects.toMatchObject({ code: ERROR_CODE.FORBIDDEN });
  });

  it('permits superadmins and returns repo data', async () => {
    const { service, stubs } = buildService();
    stubs.seedEntry({
      ts: '2026-05-25T00:00:00Z', actor: 'op', action: 'tenant.register',
      target: 'mab', tenant: 'mab', agent: null, payload: {},
    });
    const rows = await service.listAudit({}, session('superadmin'));
    expect(rows).toHaveLength(1);
  });
});
