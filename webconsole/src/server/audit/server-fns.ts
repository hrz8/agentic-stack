import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { getAuditService } from '#/modules/audit/registry';
import { safe } from '#/server/_lib/safe-handler';
import { zodInput } from '#/server/_lib/zod-input';

import { requireSession } from '../auth/require-session';

export const listAuditServerFn = createServerFn({ method: 'GET' })
  .inputValidator(
    zodInput(
      z.object({
        tenantSlug: z.string().optional(),
        agentSlug: z.string().optional(),
      }),
    ),
  )
  .handler(
    safe('audit.list', async ({ data }) => {
      const session = await requireSession();
      return getAuditService().listAudit(data, session);
    }),
  );
