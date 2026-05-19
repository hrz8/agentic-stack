import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { getPostsService } from '#/modules/posts/registry';
import { safe } from '#/server/_lib/safe-handler';
import { zodInput } from '#/server/_lib/zod-input';

import { requireSession } from '../auth/require-session';

export const listPostsServerFn = createServerFn({ method: 'GET' }).handler(
  safe('posts.list', async () => {
    await requireSession();
    return getPostsService().list();
  }),
);

export const getPostServerFn = createServerFn({ method: 'GET' })
  .inputValidator(zodInput(z.object({ id: z.number().int().positive() })))
  .handler(
    safe('posts.get', async ({ data }) => {
      await requireSession();
      return getPostsService().get(data.id);
    }),
  );
