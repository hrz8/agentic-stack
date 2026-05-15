import { createFileRoute, useRouter } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { useState } from 'react';

import { Button } from '#/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card';
import { m } from '#/paraglide/messages.js';

const signOut = createServerFn({ method: 'POST' }).handler(async () => {
  const { clearSessionCookie } = await import('#/server/session.server');
  clearSessionCookie();
});

export const Route = createFileRoute('/_authed/dashboard')({
  component: DashboardPage,
});

function DashboardPage() {
  const { session } = Route.useRouteContext();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function onSignOut() {
    setPending(true);
    try {
      await signOut();
      await router.navigate({ to: '/login' });
      router.invalidate();
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">{m.dashboard_title()}</CardTitle>
        <CardDescription>
          {m.dashboard_description({ email: session.email })}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {m.dashboard_placeholder_note()}
        </p>
        <Button variant="outline" disabled={pending} onClick={onSignOut}>
          {pending ? m.dashboard_sign_out_pending() : m.dashboard_sign_out()}
        </Button>
      </CardContent>
    </Card>
  );
}
