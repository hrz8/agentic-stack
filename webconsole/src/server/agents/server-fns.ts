import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { getAgentsService, getTenantsService } from '#/modules/_composition';
import { safe } from '#/server/_lib/safe-handler';
import { zodInput } from '#/server/_lib/zod-input';

import { requireSession } from '../auth/require-session';

export const getAgentServerFn = createServerFn({ method: 'GET' })
  .inputValidator(zodInput(z.object({ tenantSlug: z.string(), agentSlug: z.string() })))
  .handler(
    safe('agents.get', async ({ data }) => {
      const session = await requireSession();
      return getTenantsService().getAgent(data.tenantSlug, data.agentSlug, session);
    }),
  );

export const registerAgentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(
    zodInput(
      z.object({
        tenantSlug: z.string(),
        name: z.string().min(2),
        slug: z.string().min(2),
        agentRuntimeArn: z.string().min(1),
        agentRuntimeUrl: z.string().optional(),
        kbId: z.string().min(1),
        docsBucket: z.string().min(1),
      }),
    ),
  )
  .handler(
    safe('agents.register', async ({ data }) => {
      const session = await requireSession();
      return getAgentsService().register(data, session);
    }),
  );

export const archiveAgentServerFn = createServerFn({ method: 'POST' })
  .inputValidator(zodInput(z.object({ tenantSlug: z.string(), agentSlug: z.string() })))
  .handler(
    safe('agents.archive', async ({ data }) => {
      const session = await requireSession();
      await getAgentsService().archive(data.tenantSlug, data.agentSlug, session);
      return { ok: true as const };
    }),
  );
