import { Dialog as RadixDialog } from 'radix-ui';
import * as React from 'react';

import { cn } from '#/components/_lib/utils';
import { ErrorAlert } from '#/components/shared/ErrorAlert';
import { Button } from '#/components/ui/button';
import {
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog';
import { Input } from '#/components/ui/input';
import { Label } from '#/components/ui/label';
import { m } from '#/paraglide/messages.js';

const SLUG_RE = /^[a-z][a-z0-9-]{0,16}[a-z0-9]$/;
const RESERVED = new Set([
  'shared', 'auth', 'login', 'logout', '_global',
  'admin', 'system', 'default', 'tenants', 'agents',
  'documents', 'members', 'audit-log',
]);

interface RegisterTenantDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingSlugs: string[];
  onSubmit: (data: { name: string; slug: string }) => Promise<void>;
}

export function RegisterTenantDialog({
  open,
  onOpenChange,
  existingSlugs,
  onSubmit,
}: RegisterTenantDialogProps) {
  const [name, setName] = React.useState('');
  const [slug, setSlug] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<unknown>(null);

  React.useEffect(() => {
    if (open) {
      setName('');
      setSlug('');
      setBusy(false);
      setSubmitError(null);
    }
  }, [open]);

  const taken = React.useMemo(() => new Set(existingSlugs), [existingSlugs]);
  const slugError = (() => {
    if (slug.length === 0) {
      return null;
    }
    if (slug.length < 2) {
      return 'Minimum 2 characters.';
    }
    if (slug.length > 18) {
      return 'Maximum 18 characters.';
    }
    if (!SLUG_RE.test(slug)) {
      return 'Use lowercase letters, digits, and hyphens. Must start with a letter and end with a letter or digit.';
    }
    if (RESERVED.has(slug)) {
      return `"${slug}" is reserved. Pick another slug.`;
    }
    if (taken.has(slug)) {
      return 'Already in use. Pick another slug.';
    }
    return null;
  })();
  const valid = name.length >= 2 && slug.length > 0 && !slugError;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!valid) {
      return;
    }
    setBusy(true);
    setSubmitError(null);
    try {
      await onSubmit({ name, slug });
    } catch (err) {
      setSubmitError(err);
      setBusy(false);
    }
  }

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{m.console_register_tenant_title()}</DialogTitle>
        </DialogHeader>

        <form className="flex flex-col gap-3" onSubmit={submit}>
          <p className="m-0 text-xs text-muted-foreground">
            {m.console_register_tenant_intro()}
          </p>

          {submitError != null && <ErrorAlert error={submitError} />}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tenant-name">
              {m.console_register_tenant_display_name()}{' '}
              <span className="text-destructive">*</span>
            </Label>
            <Input
              id="tenant-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="MAB Booking"
            />
            <p className="text-xs text-muted-foreground">
              {m.console_register_tenant_display_name_hint()}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tenant-slug">
              {m.console_register_tenant_slug()}{' '}
              <span className="text-destructive">*</span>
            </Label>
            <Input
              id="tenant-slug"
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
              placeholder="my-tenant"
              autoCapitalize="off"
              spellCheck={false}
              className={cn('font-mono', slugError && 'border-destructive')}
              aria-invalid={!!slugError}
            />
            <p
              className={cn(
                'text-xs',
                slugError ? 'text-destructive' : 'text-muted-foreground',
              )}
            >
              {slugError ?? m.console_register_tenant_slug_hint()}
            </p>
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
              {m.console_register_tenant_submit()}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </RadixDialog.Root>
  );
}
