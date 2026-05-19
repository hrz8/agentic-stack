import { createFileRoute } from '@tanstack/react-router';
import { useCallback } from 'react';

import { Button } from '#/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card';
import { useDebouncedDeltaSync } from '#/hooks/use-debounced-delta-sync';
import {
  getCountServerFn,
  updateCountServerFn,
} from '#/server/playground/server-fns';
import {
  VITE_APP_NAME,
  VITE_COMMIT_SHA,
  VITE_STAGE,
} from '#/shared/client-config';

const FLUSH_DELAY_MS = 400;

export const Route = createFileRoute('/playground')({
  component: PlaygroundPage,
  loader: () => getCountServerFn(),
});

function PlaygroundPage() {
  const initial = Route.useLoaderData();

  const sync = useCallback(
    (delta: number) => updateCountServerFn({ data: { delta } }),
    [],
  );

  const { value: displayed, bump, syncing } = useDebouncedDeltaSync({
    initial,
    sync,
    debounceMs: FLUSH_DELAY_MS,
  });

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
            Clicks update the UI instantly and batch to the server after{' '}
            {FLUSH_DELAY_MS}ms of idle.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            <Button variant="outline" size="lg" onClick={() => bump(-1)}>
              -1
            </Button>
            <span className="min-w-[3ch] text-center text-3xl font-semibold tabular-nums">
              {displayed}
            </span>
            <Button size="lg" onClick={() => bump(1)}>
              +1
            </Button>
            <span
              aria-live="polite"
              className={`text-xs text-muted-foreground transition-opacity ${
                syncing ? 'opacity-100' : 'opacity-0'
              }`}
            >
              syncing…
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Client env (VITE_*)</CardTitle>
          <CardDescription>
            Vite inlines{' '}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">VITE_*</code>
            {' '}values into the client bundle at{' '}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">npm run build</code>
            . They&apos;re read here via{' '}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">
              import.meta.env
            </code>
            {' '}through{' '}
            <code className="rounded bg-muted px-1 py-0.5 text-xs">
              src/shared/client-config.ts
            </code>
            . Setting them on the Lambda at runtime has no effect — change them
            before the build instead.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="font-mono text-muted-foreground">VITE_APP_NAME</dt>
            <dd className="font-mono">{VITE_APP_NAME}</dd>
            <dt className="font-mono text-muted-foreground">VITE_STAGE</dt>
            <dd className="font-mono">{VITE_STAGE}</dd>
            <dt className="font-mono text-muted-foreground">VITE_COMMIT_SHA</dt>
            <dd className="font-mono">{VITE_COMMIT_SHA}</dd>
          </dl>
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
