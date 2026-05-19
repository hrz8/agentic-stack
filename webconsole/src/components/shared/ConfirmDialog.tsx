import { Dialog as RadixDialog } from 'radix-ui';
import * as React from 'react';

import { AgentDot } from '#/components/tenants/badges/AgentDot';
import { Button } from '#/components/ui/button';
import {
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog';
import { m } from '#/paraglide/messages.js';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  body: React.ReactNode;
  /** Optional contextual chip rendered between title and body. */
  contextLabel?: string;
  contextValue?: string;
  /** When provided, renders the deterministic per-Agent colour dot in context chip. */
  agentDot?: string | null;
  /** Short paragraph explaining downstream effect. Encouraged for destructive actions. */
  whatHappens?: React.ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  contextLabel,
  contextValue,
  agentDot,
  whatHappens,
  confirmLabel,
  destructive = true,
  busy = false,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        {contextLabel && (
          <div className="-mx-2 flex items-center gap-2.5 rounded-md border border-border bg-muted px-3 py-2 text-xs">
            {agentDot && (
              <span
                aria-hidden="true"
                className="inline-block size-2 shrink-0 rounded-full"
                style={{ background: agentDot }}
              />
            )}
            <span className="text-muted-foreground">{contextLabel}</span>
            <span className="font-mono">{contextValue}</span>
          </div>
        )}

        <div className="text-[13.5px]">
          {typeof body === 'string' ? <p className="m-0">{body}</p> : body}
          {whatHappens && (
            <p className="mt-3 rounded-md bg-muted px-3 py-2.5 text-[12.5px] text-muted-foreground">
              <strong className="font-medium text-foreground">
                {m.console_confirm_what_happens()}
              </strong>{' '}
              {whatHappens}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            {m.console_confirm_cancel()}
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            onClick={onConfirm}
            disabled={busy}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </RadixDialog.Root>
  );
}

export function agentDotColor(slug: string | undefined | null) {
  if (!slug) {
    return null;
  }
  // Defer to the same hashing as <AgentDot/>; expose via a small helper so
  // callers don't need to import the function directly.
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  AgentDot;
  let h = 0;
  for (let i = 0; i < slug.length; i++) {
    h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  }
  return `hsl(${h % 360} 70% 52%)`;
}
