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
import { validateSlug } from '#/lib/slug';
import type { Tenant } from '#/modules/tenants/types';
import { m } from '#/paraglide/messages.js';

export type RegisterAgentInput = {
  name: string;
  slug: string;
  agentRuntimeArn: string;
  agentRuntimeUrl?: string;
  kbId: string;
  docsBucket: string;
};

interface RegisterAgentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenant: Tenant;
  onSubmit: (data: RegisterAgentInput) => Promise<void>;
}

export function RegisterAgentDialog({
  open,
  onOpenChange,
  tenant,
  onSubmit,
}: RegisterAgentDialogProps) {
  const [name, setName] = React.useState('');
  const [slug, setSlug] = React.useState('');
  const [agentRuntimeArn, setAgentRuntimeArn] = React.useState('');
  const [agentRuntimeUrl, setAgentRuntimeUrl] = React.useState('');
  const [kbId, setKbId] = React.useState('');
  const [docsBucket, setDocsBucket] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<unknown>(null);

  React.useEffect(() => {
    if (open) {
      setName('');
      setSlug('');
      setAgentRuntimeArn('');
      setAgentRuntimeUrl('');
      setKbId('');
      setDocsBucket('');
      setBusy(false);
      setSubmitError(null);
    }
  }, [open]);

  const takenSlugs = React.useMemo(
    () => new Set(tenant.agents.map((a) => a.slug)),
    [tenant.agents],
  );

  const slugError = (() => {
    if (slug.length === 0) {
      return null;
    }
    const result = validateSlug(slug);
    if (!result.ok) {
      return result.message;
    }
    if (takenSlugs.has(slug)) {
      return 'Already in use in this Tenant. Pick another.';
    }
    return null;
  })();

  const valid =
    name.length >= 2 &&
    slug.length > 0 &&
    !slugError &&
    agentRuntimeArn.length > 0 &&
    kbId.length > 0 &&
    docsBucket.length > 0;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!valid) {
      return;
    }
    setBusy(true);
    setSubmitError(null);
    try {
      await onSubmit({
        name,
        slug,
        agentRuntimeArn,
        agentRuntimeUrl: agentRuntimeUrl.trim() || undefined,
        kbId,
        docsBucket,
      });
    } catch (err) {
      setSubmitError(err);
      setBusy(false);
    }
  }

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {m.console_register_agent_title({ tenantName: tenant.name })}
          </DialogTitle>
        </DialogHeader>

        <div className="-mx-2 flex items-center gap-2.5 rounded-md border border-border bg-muted px-3 py-2 text-xs">
          <span className="text-muted-foreground">Tenant:</span>
          <span className="font-mono">{tenant.slug}</span>
        </div>

        <form className="flex flex-col gap-4" onSubmit={submit}>
          <p className="m-0 text-xs text-muted-foreground">
            {m.console_register_agent_intro()}
          </p>

          {submitError != null && <ErrorAlert error={submitError} />}

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="agent-name">
                {m.console_register_agent_display_name()}{' '}
                <span className="text-destructive">*</span>
              </Label>
              <Input
                id="agent-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Booking Concierge"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="agent-slug">
                {m.console_register_agent_slug()}{' '}
                <span className="text-destructive">*</span>
              </Label>
              <Input
                id="agent-slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
                placeholder="my-agent"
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
                {slugError ?? m.console_register_agent_slug_hint()}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field
              id="agentRuntimeArn"
              label="agentRuntimeArn"
              required
              value={agentRuntimeArn}
              onChange={setAgentRuntimeArn}
              placeholder="arn:aws:bedrock-agentcore:…"
              mono
            />
            <Field
              id="agentRuntimeUrl"
              label="agentRuntimeUrl"
              value={agentRuntimeUrl}
              onChange={setAgentRuntimeUrl}
              placeholder="(leave blank to derive from ARN)"
              mono
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field
              id="kbId"
              label="kbId"
              required
              value={kbId}
              onChange={setKbId}
              placeholder="KB-…"
              mono
            />
            <Field
              id="docsBucket"
              label="docsBucket"
              required
              value={docsBucket}
              onChange={setDocsBucket}
              placeholder="twai-…-docs-…"
              mono
            />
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
              {m.console_register_agent_submit()}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </RadixDialog.Root>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  placeholder,
  required,
  mono,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
  mono?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="font-mono text-[12px]">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={mono ? 'font-mono text-xs' : undefined}
        spellCheck={false}
      />
    </div>
  );
}
