import { LifeBuoyIcon, MailIcon, ShieldCheckIcon } from 'lucide-react';

import { Button } from '#/components/ui/button';
import type { OperatorProfile } from '#/modules/auth/types';
import { m } from '#/paraglide/messages.js';

interface Props {
  operator: OperatorProfile;
}

export function NoTenantsWelcome({ operator }: Props) {
  return (
    <main className="flex-1 px-8 py-16">
      <div className="mx-auto w-full max-w-2xl">
        <div className="rounded-2xl border border-border bg-card p-10 shadow-sm">
          <div className="mb-6 inline-flex size-11 items-center justify-center rounded-full bg-success-soft text-success">
            <ShieldCheckIcon className="size-5" />
          </div>

          <h1 className="m-0 mb-2 text-2xl font-semibold tracking-tight">
            {m.console_welcome_title()}
          </h1>
          <p className="m-0 mb-1 text-sm text-muted-foreground">
            {m.console_welcome_signed_in_as({ email: operator.email })}
          </p>
          <p className="m-0 mb-6 text-[15px] text-foreground">
            {m.console_welcome_body()}
          </p>

          <div className="mb-7 rounded-lg border border-border bg-muted/40 p-4">
            <p className="m-0 mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {m.console_welcome_next_steps_label()}
            </p>
            <ol className="m-0 list-decimal space-y-1.5 pl-5 text-[13.5px]">
              <li>{m.console_welcome_step_invite()}</li>
              <li>{m.console_welcome_step_refresh()}</li>
            </ol>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild variant="outline" className="sm:flex-1">
              <a href="mailto:support@trinitywizards.ai">
                <MailIcon className="size-3.5" />
                {m.console_welcome_contact_support()}
              </a>
            </Button>
            <Button asChild className="sm:flex-1">
              <a href="/logout">
                <LifeBuoyIcon className="size-3.5" />
                {m.console_welcome_sign_out_try_again()}
              </a>
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}
