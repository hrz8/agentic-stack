import { DownloadIcon } from 'lucide-react';
import { Dialog as RadixDialog } from 'radix-ui';
import * as React from 'react';

import { cn } from '#/components/_lib/utils';
import { Button } from '#/components/ui/button';
import {
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog';
import { Input } from '#/components/ui/input';
import { Label } from '#/components/ui/label';
import type { Tenant } from '#/modules/tenants/types';
import { m } from '#/paraglide/messages.js';

const SLUG_RE = /^[a-z][a-z0-9-]{0,16}[a-z0-9]$/;
const RESERVED = new Set([
  'shared', 'auth', 'login', 'logout', '_global',
  'admin', 'system', 'default', 'tenants', 'agents',
  'documents', 'members', 'audit-log',
]);

interface RegisterAgentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenant: Tenant;
  onConfirm: (data: {
    name: string;
    slug: string;
    agentId: string;
    runtimeArn: string;
    runtimeUrl: string;
    kbId: string;
    docsBucket: string;
  }) => void;
}

function sampleStackOutputs(slug: string) {
  return `{
  "StackName": "TwaiTenantStack-${slug}",
  "Outputs": [
    { "OutputKey": "RuntimeArn", "OutputValue": "arn:aws:bedrock-agentcore:us-east-1:847291038475:runtime/${slug}-agent-prod" },
    { "OutputKey": "RuntimeUrl", "OutputValue": "https://runtime.${slug}-agent.twai.aws/v1" },
    { "OutputKey": "KnowledgeBaseId", "OutputValue": "KB-${slug.slice(0, 2).toUpperCase()}-AG-9X4P" },
    { "OutputKey": "DocsBucketName", "OutputValue": "twai-${slug}-agent-docs-prod-847291038475" }
  ]
}`;
}

export function RegisterAgentDialog({
  open,
  onOpenChange,
  tenant,
  onConfirm,
}: RegisterAgentDialogProps) {
  const [mode, setMode] = React.useState<'manual' | 'cfn'>('manual');
  const [name, setName] = React.useState('');
  const [slug, setSlug] = React.useState('');
  const [agentId, setAgentId] = React.useState('');
  const [runtimeArn, setRuntimeArn] = React.useState('');
  const [runtimeUrl, setRuntimeUrl] = React.useState('');
  const [kbId, setKbId] = React.useState('');
  const [docsBucket, setDocsBucket] = React.useState('');
  const [stackText, setStackText] = React.useState(sampleStackOutputs(tenant.slug));
  const [parsing, setParsing] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setMode('manual');
      setName('');
      setSlug('');
      setAgentId('');
      setRuntimeArn('');
      setRuntimeUrl('');
      setKbId('');
      setDocsBucket('');
      setStackText(sampleStackOutputs(tenant.slug));
      setBusy(false);
      setParsing(false);
    }
  }, [open, tenant.slug]);

  const takenSlugs = React.useMemo(
    () => new Set(tenant.agents.map((a) => a.slug)),
    [tenant.agents],
  );

  const slugOk =
    slug.length > 0 &&
    SLUG_RE.test(slug) &&
    !RESERVED.has(slug) &&
    !takenSlugs.has(slug);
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
    if (takenSlugs.has(slug)) {
      return 'Already in use in this Tenant. Pick another.';
    }
    return null;
  })();

  const valid =
    name.length >= 2 &&
    slugOk &&
    agentId.length > 0 &&
    runtimeArn.length > 0 &&
    runtimeUrl.length > 0 &&
    kbId.length > 0 &&
    docsBucket.length > 0;

  function parseCfn() {
    setParsing(true);
    setTimeout(() => {
      try {
        const parsed = JSON.parse(stackText) as {
          Outputs: { OutputKey: string; OutputValue: string }[];
        };
        const out = new Map(parsed.Outputs.map((o) => [o.OutputKey, o.OutputValue]));
        const effectiveSlug = slug || 'agent';
        setAgentId(
          '01HXY' + Math.random().toString(36).slice(2, 12).toUpperCase(),
        );
        setRuntimeArn(out.get('RuntimeArn') ?? '');
        setRuntimeUrl(out.get('RuntimeUrl') ?? '');
        setKbId(out.get('KnowledgeBaseId') ?? '');
        setDocsBucket(
          out.get('DocsBucketName') ??
            `twai-${tenant.slug}-${effectiveSlug}-docs-prod-847291038475`,
        );
      } catch {
        // ignore JSON parse failures — user keeps the textarea contents
      }
      setParsing(false);
    }, 500);
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!valid) {
      return;
    }
    setBusy(true);
    await new Promise((r) => setTimeout(r, 500));
    onConfirm({ name, slug, agentId, runtimeArn, runtimeUrl, kbId, docsBucket });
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

          <div className="flex gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={mode === 'manual' ? 'default' : 'ghost'}
              onClick={() => setMode('manual')}
            >
              {m.console_register_agent_mode_manual()}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === 'cfn' ? 'default' : 'ghost'}
              onClick={() => setMode('cfn')}
            >
              {m.console_register_agent_mode_cfn()}
            </Button>
          </div>

          {mode === 'cfn' && (
            <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/40 p-3">
              <p className="m-0 text-xs text-muted-foreground">
                {m.console_register_agent_cfn_hint({ slug: tenant.slug })}
              </p>
              <Label htmlFor="cfn-outputs" className="text-xs font-medium">
                {m.console_register_agent_stack_outputs()}
              </Label>
              <textarea
                id="cfn-outputs"
                rows={8}
                value={stackText}
                onChange={(e) => setStackText(e.target.value)}
                className="w-full resize-y rounded-md border border-input bg-card p-2.5 font-mono text-xs"
              />
              <div>
                <Button
                  type="button"
                  size="sm"
                  onClick={parseCfn}
                  disabled={parsing}
                >
                  <DownloadIcon className="size-3.5" />
                  {m.console_register_agent_prefill()}
                </Button>
              </div>
            </div>
          )}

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

          <Field
            id="agentId"
            label="agentId"
            value={agentId}
            onChange={setAgentId}
            placeholder="01HXY…"
            mono
          />
          <div className="grid grid-cols-2 gap-3">
            <Field
              id="runtimeArn"
              label="runtimeArn"
              value={runtimeArn}
              onChange={setRuntimeArn}
              placeholder="arn:aws:bedrock-agentcore:…"
              mono
            />
            <Field
              id="runtimeUrl"
              label="runtimeUrl"
              value={runtimeUrl}
              onChange={setRuntimeUrl}
              placeholder="https://runtime.…"
              mono
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field
              id="kbId"
              label="kbId"
              value={kbId}
              onChange={setKbId}
              placeholder="KB-…"
              mono
            />
            <Field
              id="docsBucket"
              label="docsBucket"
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
  mono,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  mono?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="font-mono text-[12px]">
        {label} <span className="text-destructive">*</span>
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
