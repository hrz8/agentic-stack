import { createFileRoute, redirect } from '@tanstack/react-router';
import { ArrowRightIcon, InfoIcon } from 'lucide-react';
import { useState } from 'react';

import { Button } from '#/components/ui/button';
import { m } from '#/paraglide/messages.js';
import { getSessionServerFn } from '#/server/auth/server-fns';

export const Route = createFileRoute('/sign-in/')({
  validateSearch: (search: Record<string, unknown>) => ({
    returnTo: typeof search.returnTo === 'string' ? search.returnTo : undefined,
    error: typeof search.error === 'string' ? search.error : undefined,
  }),
  beforeLoad: async () => {
    const session = await getSessionServerFn();
    if (session) {
      throw redirect({ to: '/console' });
    }
  },
  component: SignInPage,
});

function SignInPage() {
  const { returnTo, error } = Route.useSearch();
  const [busy, setBusy] = useState(false);

  function onSignIn() {
    setBusy(true);
    const target = new URL('/login', window.location.origin);
    if (returnTo) {
      target.searchParams.set('returnTo', returnTo);
    }
    window.location.assign(target.toString());
  }

  return (
    <div
      data-theme="twai-amber"
      className="min-h-screen w-full grid place-items-center bg-background text-foreground p-6"
      style={{
        backgroundImage:
          'radial-gradient(ellipse at top, color-mix(in oklab, var(--accent) 6%, transparent), transparent 60%), radial-gradient(ellipse at bottom right, color-mix(in oklab, var(--accent) 4%, transparent), transparent 50%)',
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-9 shadow-lg">
        <div className="mb-7 flex items-center gap-2.5">
          <span className="grid size-6 place-items-center rounded-md bg-foreground font-mono text-[12px] font-semibold text-background">
            TW
          </span>
          <span className="text-[15px] font-semibold tracking-tight">
            TWAI{' '}
            <span className="font-normal text-muted-foreground">
              {m.console_brand_suffix()}
            </span>
          </span>
        </div>

        <h1 className="m-0 mb-2 text-[22px] font-semibold leading-tight tracking-tight">
          {m.sign_in_title()}
        </h1>
        <p className="m-0 mb-6 text-[13.5px] text-muted-foreground">
          {m.sign_in_description()}
        </p>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-md bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
          >
            {m.sign_in_error_generic()}
          </div>
        )}

        <Button
          size="lg"
          disabled={busy}
          onClick={onSignIn}
          className="w-full justify-center"
        >
          {busy ? m.sign_in_pending() : m.sign_in_continue()}
          {!busy && <ArrowRightIcon className="size-3.5" />}
        </Button>

        <div className="mt-5 flex items-start gap-2 rounded-md bg-muted px-3 py-2.5 text-xs text-muted-foreground">
          <InfoIcon className="mt-0.5 size-3.5 shrink-0" />
          <span>{m.sign_in_redirect_note()}</span>
        </div>

        <div className="my-5 h-px bg-border" />

        <p className="m-0 text-center text-xs text-muted-foreground">
          {m.sign_in_need_access()}{' '}
          <a
            href="mailto:support@trinitywizards.ai"
            className="text-accent hover:underline"
          >
            support@trinitywizards.ai
          </a>
          .
        </p>
      </div>
    </div>
  );
}
