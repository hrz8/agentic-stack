import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { getPlaygroundService } from '#/modules/playground/registry';
import { safe } from '#/server/_lib/safe-handler';
import { zodInput } from '#/server/_lib/zod-input';

export const COUNTER_ID = 'demo';

export const getCountServerFn = createServerFn({ method: 'GET' }).handler(
  safe('playground.getCount', async () => {
    return getPlaygroundService().getCount(COUNTER_ID);
  }),
);

export const updateCountServerFn = createServerFn({ method: 'POST' })
  .inputValidator(zodInput(z.object({ delta: z.number().int() })))
  .handler(
    safe('playground.updateCount', async ({ data }) => {
      return getPlaygroundService().bumpCount(COUNTER_ID, data.delta);
    }),
  );
