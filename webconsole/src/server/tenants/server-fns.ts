import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { getTenantsService } from '#/modules/tenants/registry';
import { safe } from '#/server/_lib/safe-handler';
import { zodInput } from '#/server/_lib/zod-input';

import { requireSession } from '../auth/require-session';

export const listTenantsServerFn = createServerFn({ method: 'GET' }).handler(
  safe('tenants.list', async () => {
    const session = await requireSession();
    return getTenantsService().listTenants(session);
  }),
);

export const getTenantServerFn = createServerFn({ method: 'GET' })
  .inputValidator(zodInput(z.object({ slug: z.string() })))
  .handler(
    safe('tenants.get', async ({ data }) => {
      const session = await requireSession();
      return getTenantsService().getTenant(data.slug, session);
    }),
  );

export const getAgentServerFn = createServerFn({ method: 'GET' })
  .inputValidator(zodInput(z.object({ tenantSlug: z.string(), agentSlug: z.string() })))
  .handler(
    safe('tenants.getAgent', async ({ data }) => {
      const session = await requireSession();
      return getTenantsService().getAgent(data.tenantSlug, data.agentSlug, session);
    }),
  );

export const listDocumentsServerFn = createServerFn({ method: 'GET' })
  .inputValidator(zodInput(z.object({ tenantSlug: z.string(), agentSlug: z.string() })))
  .handler(
    safe('tenants.listDocuments', async ({ data }) => {
      const session = await requireSession();
      return getTenantsService().listDocuments(data.tenantSlug, data.agentSlug, session);
    }),
  );

export const getOperatorServerFn = createServerFn({ method: 'GET' }).handler(
  safe('tenants.getOperator', async () => {
    const session = await requireSession();
    return getTenantsService().getOperatorProfile(session);
  }),
);

export const getSystemBannerServerFn = createServerFn({ method: 'GET' }).handler(
  safe('tenants.getSystemBanner', async () => {
    await requireSession();
    return getTenantsService().getBanner();
  }),
);

export const archiveTenantServerFn = createServerFn({ method: 'POST' })
  .inputValidator(zodInput(z.object({ slug: z.string() })))
  .handler(
    safe('tenants.archive', async ({ data }) => {
      const session = await requireSession();
      await getTenantsService().archiveTenant(data.slug, session);
      return { ok: true as const };
    }),
  );

export const archiveAgentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(zodInput(z.object({ tenantSlug: z.string(), agentSlug: z.string() })))
  .handler(
    safe('tenants.archiveAgent', async ({ data }) => {
      const session = await requireSession();
      await getTenantsService().archiveAgent(data.tenantSlug, data.agentSlug, session);
      return { ok: true as const };
    }),
  );

export const inviteMemberServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    zodInput(
      z.object({
        tenantSlug: z.string(),
        email: z.string(),
        role: z.enum(['admin', 'uploader']),
      }),
    ),
  )
  .handler(
    safe('tenants.inviteMember', async ({ data }) => {
      const session = await requireSession();
      return getTenantsService().inviteMember(data, session);
    }),
  );

export const revokeMemberServerFn = createServerFn({ method: 'POST' })
  .inputValidator(zodInput(z.object({ tenantSlug: z.string(), memberId: z.string() })))
  .handler(
    safe('tenants.revokeMember', async ({ data }) => {
      const session = await requireSession();
      await getTenantsService().revokeMember(data, session);
      return { ok: true as const };
    }),
  );

export const registerTenantServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    zodInput(z.object({ name: z.string().min(2), slug: z.string().min(2) })),
  )
  .handler(
    safe('tenants.register', async ({ data }) => {
      const session = await requireSession();
      return getTenantsService().registerTenant(data, session);
    }),
  );

export const registerAgentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    zodInput(
      z.object({
        tenantSlug: z.string(),
        name: z.string().min(2),
        slug: z.string().min(2),
        agentId: z.string(),
        runtimeArn: z.string(),
        runtimeUrl: z.string(),
        kbId: z.string(),
        docsBucket: z.string(),
      }),
    ),
  )
  .handler(
    safe('tenants.registerAgent', async ({ data }) => {
      const session = await requireSession();
      return getTenantsService().registerAgent(data, session);
    }),
  );
