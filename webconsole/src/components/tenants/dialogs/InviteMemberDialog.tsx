import { AlertCircleIcon } from 'lucide-react';
import { Dialog as RadixDialog } from 'radix-ui';
import * as React from 'react';

import { Button } from '#/components/ui/button';
import {
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog';
import { Input } from '#/components/ui/input';
import { Label } from '#/components/ui/label';
import type { Tenant, TenantRole } from '#/modules/tenants/types';
import { m } from '#/paraglide/messages.js';

interface InviteMemberDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenant: Tenant;
  onConfirm: (data: { email: string; role: TenantRole }) => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function InviteMemberDialog({
  open,
  onOpenChange,
  tenant,
  onConfirm,
}: InviteMemberDialogProps) {
  const [email, setEmail] = React.useState('');
  const [role, setRole] = React.useState<TenantRole>('uploader');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setEmail('');
      setRole('uploader');
      setBusy(false);
    }
  }, [open]);

  const existingEmails = React.useMemo(
    () => tenant.members.map((mm) => mm.email.toLowerCase()),
    [tenant.members],
  );
  const emailOk = EMAIL_RE.test(email);
  const duplicate = email.length > 0 && existingEmails.includes(email.toLowerCase());
  const valid = emailOk && !duplicate;
  const showInvalid = email.length > 0 && !emailOk;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!valid) {
      return;
    }
    setBusy(true);
    await new Promise((r) => setTimeout(r, 400));
    onConfirm({ email, role });
  }

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {m.console_invite_title({ tenantName: tenant.name })}
          </DialogTitle>
        </DialogHeader>

        <div className="-mx-2 flex items-center gap-2.5 rounded-md border border-border bg-muted px-3 py-2 text-xs">
          <span className="text-muted-foreground">Tenant:</span>
          <span className="font-mono">{tenant.slug}</span>
        </div>

        <form className="flex flex-col gap-3" onSubmit={submit}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invite-email">
              {m.console_invite_email()}{' '}
              <span className="text-destructive">*</span>
            </Label>
            <Input
              id="invite-email"
              type="email"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              placeholder="alice@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={showInvalid || duplicate}
            />
            {(showInvalid || duplicate) && (
              <p
                role="alert"
                className="flex items-start gap-1.5 text-xs text-destructive"
              >
                <AlertCircleIcon className="mt-px size-3" />
                <span>
                  {duplicate
                    ? m.console_invite_email_duplicate()
                    : m.console_invite_email_invalid()}
                </span>
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="invite-role">
              {m.console_invite_role()} <span className="text-destructive">*</span>
            </Label>
            <select
              id="invite-role"
              value={role}
              onChange={(e) => setRole(e.target.value as TenantRole)}
              className="h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm transition-colors focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <option value="uploader">{m.console_invite_role_uploader()}</option>
              <option value="admin">{m.console_invite_role_admin()}</option>
            </select>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              {m.console_confirm_cancel()}
            </Button>
            <Button type="submit" disabled={!valid || busy}>
              {m.console_invite_submit()}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </RadixDialog.Root>
  );
}
