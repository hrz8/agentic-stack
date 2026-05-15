import { createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { useState } from 'react';
import { z } from 'zod';

import { Logo } from '#/components/Logo';
import { Button } from '#/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card';
import { Input } from '#/components/ui/input';
import { Label } from '#/components/ui/label';
import { ERROR_CODES, type ErrorCode } from '#/i18n/error-codes';
import { translateError } from '#/i18n/errors';
import { m } from '#/paraglide/messages.js';
import { getSessionServerFn } from '#/server/session';

const loginInput = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

type LoginResult =
  | { ok: true }
  | { ok: false; code: ErrorCode };

// TODO: replace with real Cognito sign-in. Any password ≥ 4 chars currently
// succeeds and writes an unsigned session cookie.
const submitLogin = createServerFn({ method: 'POST' })
  .inputValidator((raw: unknown) => loginInput.parse(raw))
  .handler(async ({ data }): Promise<LoginResult> => {
    if (data.password.length < 4) {
      return { ok: false, code: ERROR_CODES.loginInvalidCredentials };
    }
    const { writeSession } = await import('#/server/session.server');
    writeSession({ email: data.email });
    return { ok: true };
  });

export const Route = createFileRoute('/login')({
  beforeLoad: async () => {
    const session = await getSessionServerFn();
    if (session) {
      throw redirect({ to: '/dashboard' });
    }
  },
  component: LoginPage,
});

function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState<ErrorCode | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      const res = await submitLogin({
        data: {
          email: String(formData.get('email') ?? ''),
          password: String(formData.get('password') ?? ''),
        },
      });
      if (res.ok) {
        await router.navigate({ to: '/dashboard' });
        router.invalidate();
      } else {
        setError(res.code);
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm">
      <div className="mb-6 flex justify-center">
        <Logo imgClassName="h-7" className="px-4 py-2" />
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">{m.login_title()}</CardTitle>
          <CardDescription>{m.login_description()}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="login-email">{m.login_email_label()}</Label>
              <Input
                id="login-email"
                name="email"
                type="email"
                required
                autoComplete="email"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="login-password">{m.login_password_label()}</Label>
              <Input
                id="login-password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
              />
            </div>

            <Button type="submit" size="lg" disabled={pending}>
              {pending ? m.login_submit_pending() : m.login_submit()}
            </Button>

            {error && (
              <p
                role="alert"
                className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {translateError(error)}
              </p>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
