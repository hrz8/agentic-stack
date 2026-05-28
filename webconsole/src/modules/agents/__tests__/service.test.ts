import { describe, expect, it } from 'vitest';

import type { Session } from '#/modules/auth/types';
import { AppError } from '#/shared/errors/app-error';
import { ERROR_CODE } from '#/shared/errors/error-codes';

import { AgentsService, deriveAgentRuntimeUrl } from '../service';
import { makeStubRepos, makeTenant } from './repo-stubs';

const AWS_REGION = 'us-east-1';

function buildService(): {
  service: AgentsService;
  stubs: ReturnType<typeof makeStubRepos>;
} {
  const stubs = makeStubRepos();
  const service = new AgentsService({
    tenants: stubs.tenants,
    agents: stubs.agents,
    awsRegion: AWS_REGION,
  });
  return { service, stubs };
}

function session(tier: 'superadmin' | 'member' = 'superadmin'): Session {
  return { userId: 'user-1', email: 'op@example.com', roleTier: tier };
}

const baseInput = {
  tenantSlug: 'mab',
  name: 'Booking',
  slug: 'booking',
  agentRuntimeArn: 'arn:aws:bedrock-agentcore:us-east-1:123456789012:runtime/booking',
  kbId: 'KB-AB-1',
  docsBucket: 'twai-mab-booking-docs-prod-123456789012',
};

describe('AgentsService.register', () => {
  it('rejects non-superadmin callers', async () => {
    const { service, stubs } = buildService();
    stubs.seedTenant(makeTenant());
    await expect(service.register(baseInput, session('member'))).rejects.toThrow(AppError);
  });

  it('rejects invalid slugs with a reason and message', async () => {
    const { service, stubs } = buildService();
    stubs.seedTenant(makeTenant());
    const result = await service.register({ ...baseInput, slug: '1bad' }, session());
    expect(result).toEqual({
      ok: false,
      reason: 'invalid-slug',
      message: expect.any(String),
    });
  });

  it('rejects reserved slugs', async () => {
    const { service, stubs } = buildService();
    stubs.seedTenant(makeTenant());
    const result = await service.register({ ...baseInput, slug: 'admin' }, session());
    expect(result.ok).toBe(false);
    if (!result.ok && result.reason === 'invalid-slug') {
      expect(result.message).toContain('reserved');
    }
  });

  it('returns tenant-not-found when the tenant slug is unknown', async () => {
    const { service } = buildService();
    const result = await service.register(baseInput, session());
    expect(result).toEqual({ ok: false, reason: 'tenant-not-found' });
  });

  it('enforces (tenantId, slug) composite uniqueness', async () => {
    const { service, stubs } = buildService();
    const tenant = makeTenant();
    stubs.seedTenant(tenant);
    const first = await service.register(baseInput, session());
    expect(first.ok).toBe(true);
    const second = await service.register(baseInput, session());
    expect(second).toEqual({ ok: false, reason: 'duplicate' });
  });

  it('allows the same slug under a different tenant', async () => {
    const { service, stubs } = buildService();
    stubs.seedTenant(makeTenant({ tenantId: 't1', slug: 'mab' }));
    stubs.seedTenant(makeTenant({ tenantId: 't2', slug: 'other' }));
    const a = await service.register(baseInput, session());
    expect(a.ok).toBe(true);
    const b = await service.register({ ...baseInput, tenantSlug: 'other' }, session());
    expect(b.ok).toBe(true);
  });

  it('generates a server-side ULID for agentId', async () => {
    const { service, stubs } = buildService();
    stubs.seedTenant(makeTenant());
    const result = await service.register(baseInput, session());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.agent.agentId).toMatch(/^[0-9A-Z]{26}$/);
    }
  });

  it('derives agentRuntimeUrl from the ARN when blank', async () => {
    const { service, stubs } = buildService();
    stubs.seedTenant(makeTenant());
    const result = await service.register(baseInput, session());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.agent.agentRuntimeUrl).toBe(
        deriveAgentRuntimeUrl(AWS_REGION, baseInput.agentRuntimeArn),
      );
    }
  });

  it('preserves an operator-supplied agentRuntimeUrl override', async () => {
    const { service, stubs } = buildService();
    stubs.seedTenant(makeTenant());
    const override = 'http://localhost:8081';
    const result = await service.register(
      { ...baseInput, agentRuntimeUrl: override },
      session(),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.agent.agentRuntimeUrl).toBe(override);
    }
  });

  it('treats whitespace-only override as blank and derives', async () => {
    const { service, stubs } = buildService();
    stubs.seedTenant(makeTenant());
    const result = await service.register(
      { ...baseInput, agentRuntimeUrl: '   ' },
      session(),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.agent.agentRuntimeUrl).toBe(
        deriveAgentRuntimeUrl(AWS_REGION, baseInput.agentRuntimeArn),
      );
    }
  });

  it('stores docsPrefix as empty string when omitted', async () => {
    const { service, stubs } = buildService();
    stubs.seedTenant(makeTenant());
    const result = await service.register(baseInput, session());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.agent.docsPrefix).toBe('');
    }
  });
});

describe('AgentsService.archive', () => {
  it('rejects non-superadmin callers', async () => {
    const { service, stubs } = buildService();
    const tenant = makeTenant();
    stubs.seedTenant(tenant);
    stubs.seedAgent({
      agentId: 'a1', tenantId: tenant.tenantId, name: 'B', slug: 'booking',
      agentRuntimeArn: '', agentRuntimeUrl: '', kbId: '', docsBucket: '',
      docsPrefix: '', status: 'ACTIVE', createdAt: '', createdBy: '',
    });
    await expect(service.archive('mab', 'booking', session('member'))).rejects.toThrow(AppError);
  });

  it('throws TENANT_NOT_FOUND when the tenant is missing', async () => {
    const { service } = buildService();
    await expect(service.archive('nope', 'booking', session()))
      .rejects.toMatchObject({ code: ERROR_CODE.TENANT_NOT_FOUND });
  });

  it('throws AGENT_NOT_FOUND when the agent slug is missing under the tenant', async () => {
    const { service, stubs } = buildService();
    stubs.seedTenant(makeTenant());
    await expect(service.archive('mab', 'ghost', session()))
      .rejects.toMatchObject({ code: ERROR_CODE.AGENT_NOT_FOUND });
  });

  it('flips status to ARCHIVED', async () => {
    const { service, stubs } = buildService();
    const tenant = makeTenant();
    stubs.seedTenant(tenant);
    const ok = await service.register(baseInput, session());
    expect(ok.ok).toBe(true);
    await service.archive('mab', 'booking', session());
    const fetched = await service.getBySlug(tenant.tenantId, 'booking');
    expect(fetched?.status).toBe('ARCHIVED');
  });
});

describe('AgentsService.listForTenant + get', () => {
  it('returns agents for a tenant; empty list when none', async () => {
    const { service, stubs } = buildService();
    const tenant = makeTenant();
    stubs.seedTenant(tenant);
    expect(await service.listForTenant(tenant.tenantId)).toEqual([]);
    await service.register(baseInput, session());
    expect(await service.listForTenant(tenant.tenantId)).toHaveLength(1);
  });
});

describe('deriveAgentRuntimeUrl', () => {
  it('matches the chat-path computation', () => {
    const url = deriveAgentRuntimeUrl(
      'us-east-1',
      'arn:aws:bedrock-agentcore:us-east-1:123456789012:runtime/foo',
    );
    expect(url).toBe(
      'https://bedrock-agentcore.us-east-1.amazonaws.com/runtimes/arn%3Aaws%3Abedrock-agentcore%3Aus-east-1%3A123456789012%3Aruntime%2Ffoo/invocations?qualifier=DEFAULT',
    );
  });
});
