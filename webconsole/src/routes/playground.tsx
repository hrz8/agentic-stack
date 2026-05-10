import { createFileRoute, useRouter } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

import { Button } from '#/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card';
import { getCounterRepository } from '#/server/db';
import { PublicError } from '#/server/errors';
import { safe } from '#/server/safe-handler';

const COUNTER_ID = 'demo';

const getCount = createServerFn({ method: 'GET' }).handler(
  safe('playground.getCount', async () => {
    return getCounterRepository().get(COUNTER_ID);
  }),
);

const updateCount = createServerFn({ method: 'POST' })
  .inputValidator((raw: unknown) => {
    const parsed = z.object({ delta: z.number().int() }).safeParse(raw);
    if (!parsed.success) {
      throw new PublicError('Invalid input');
    }
    return parsed.data;
  })
  .handler(safe('playground.updateCount', async ({ data }) => {
    return getCounterRepository().bump(COUNTER_ID, data.delta);
  }));

export const Route = createFileRoute('/playground')({
  component: PlaygroundPage,
  loader: () => getCount(),
});

function PlaygroundPage() {
  const router = useRouter();
  const count = Route.useLoaderData();

  function bump(delta: number) {
    updateCount({ data: { delta } }).then(() => router.invalidate());
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Playground</CardTitle>
          <CardDescription>
            The counter below is server-rendered from a DynamoDB row
            (<code className="rounded bg-muted px-1 py-0.5 text-xs">
              twai-{'<stage>'}-webconsole-demo
            </code>, id <code className="rounded bg-muted px-1 py-0.5 text-xs">demo</code>).
            View source of this page to confirm the value is in the initial HTML.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            <Button variant="outline" size="lg" onClick={() => bump(-1)}>
              -1
            </Button>
            <span className="min-w-[3ch] text-center text-3xl font-semibold tabular-nums">
              {count}
            </span>
            <Button size="lg" onClick={() => bump(1)}>
              +1
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">CloudFront caching demo</CardTitle>
          <CardDescription>
            Three URL classes, three caching strategies. Open each link, then{' '}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">curl -I</code>{' '}
            it twice — only the cacheable ones flip from{' '}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">x-cache: Miss</code>{' '}
            to{' '}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">x-cache: Hit</code>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-3 text-sm">
            <li>
              <a
                href="/assets/"
                className="font-medium underline underline-offset-4"
              >
                /assets/* (hashed bundles)
              </a>
              <span className="text-muted-foreground">
                {' '}— Vite output. Cache: forever (filename hash changes on edit).
                No invalidation ever needed.
              </span>
            </li>
            <li>
              <a
                href="/static/cloudfront-demo.txt"
                className="font-medium underline underline-offset-4"
              >
                /static/cloudfront-demo.txt (stable-name static)
              </a>
              <span className="text-muted-foreground">
                {' '}— served from{' '}
                <code className="rounded bg-muted px-1 py-0.5 text-xs">
                  webconsole/public/static/
                </code>
                . Cache: long TTL. Invalidate on edit.
              </span>
            </li>
            <li>
              <a
                href="/robots.txt"
                className="font-medium underline underline-offset-4"
              >
                /robots.txt (root-level static)
              </a>
              <span className="text-muted-foreground">
                {' '}— root convention path. Hits the default behavior unless
                you add a per-file CloudFront behavior. Logo + favicons skip
                this category by being{' '}
                <code className="rounded bg-muted px-1 py-0.5 text-xs">import</code>
                ed from{' '}
                <code className="rounded bg-muted px-1 py-0.5 text-xs">
                  src/public/
                </code>
                {' '}— Vite hashes them under{' '}
                <code className="rounded bg-muted px-1 py-0.5 text-xs">/assets/*</code>.
              </span>
            </li>
            <li>
              <span className="font-medium">/playground (this page)</span>
              <span className="text-muted-foreground">
                {' '}— SSR HTML. Cache: never (CachingDisabled). Every request
                invokes the Lambda.
              </span>
            </li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
