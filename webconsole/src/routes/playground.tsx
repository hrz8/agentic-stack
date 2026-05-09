import * as fs from 'node:fs';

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

const filePath = 'count.txt';

async function readCount(): Promise<number> {
  const raw = await fs.promises.readFile(filePath, 'utf-8').catch(() => '0');
  return Number.parseInt(raw, 10) || 0;
}

const getCount = createServerFn({ method: 'GET' }).handler(readCount);

const updateCount = createServerFn({ method: 'POST' })
  .inputValidator((raw: unknown) => z.object({ delta: z.number().int() }).parse(raw))
  .handler(async ({ data }) => {
    const next = (await readCount()) + data.delta;
    await fs.promises.writeFile(filePath, String(next), 'utf-8');
    return next;
  });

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
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Playground</CardTitle>
        <CardDescription>
          The counter below is server-rendered from{' '}
          <code className="rounded bg-muted px-1 py-0.5 text-xs">
            count.txt
          </code>{' '}
          on disk. View source of this page to confirm the value is in the
          initial HTML.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-4">
          <Button variant="outline" size="lg" onClick={() => bump(-1)}>
            −1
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
  );
}
