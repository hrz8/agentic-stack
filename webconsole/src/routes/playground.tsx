import { createFileRoute } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { useCallback, useEffect, useRef, useState } from 'react';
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
const FLUSH_DELAY_MS = 400;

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
  const initial = Route.useLoaderData();
  // displayed = what the user sees; updates instantly on click.
  const [displayed, setDisplayed] = useState(initial);
  // displayedRef mirrors displayed for synchronous reads inside flush().
  const displayedRef = useRef(initial);
  // serverRef = last authoritative value confirmed by the server.
  const serverRef = useRef(initial);
  // inFlight prevents overlapping requests so responses can't arrive out of order.
  const inFlight = useRef(false);
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [syncing, setSyncing] = useState(false);

  const flush = useCallback(async () => {
    flushTimer.current = null;
    if (inFlight.current) {return;}
    const delta = displayedRef.current - serverRef.current;
    if (delta === 0) {return;}
    inFlight.current = true;
    setSyncing(true);
    try {
      const next = await updateCount({ data: { delta } });
      serverRef.current = next;
      // If the user clicked during the in-flight window, displayedRef has
      // advanced beyond `next`; schedule another flush to converge.
      if (displayedRef.current !== next) {
        scheduleFlush();
      }
    } catch (err) {
      // Roll back the delta we tried to send. Any clicks made *during* the
      // flight stay intact — they will be sent on the next flush.
      displayedRef.current -= delta;
      setDisplayed(displayedRef.current);
      console.error('Counter sync failed', err);
    } finally {
      inFlight.current = false;
      setSyncing(displayedRef.current !== serverRef.current);
    }
  }, []);

  const scheduleFlush = useCallback(() => {
    if (flushTimer.current) {clearTimeout(flushTimer.current);}
    flushTimer.current = setTimeout(flush, FLUSH_DELAY_MS);
  }, [flush]);

  useEffect(() => () => {
    if (flushTimer.current) {clearTimeout(flushTimer.current);}
  }, []);

  function bump(delta: number) {
    displayedRef.current += delta;
    setDisplayed(displayedRef.current);
    setSyncing(true);
    scheduleFlush();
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
