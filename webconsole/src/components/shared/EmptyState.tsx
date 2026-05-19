import { AlertCircleIcon, type LucideIcon, RefreshCwIcon } from 'lucide-react';
import * as React from 'react';

import { Button } from '#/components/ui/button';
import { m } from '#/paraglide/messages.js';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  body?: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon: Icon, title, body, action }: EmptyStateProps) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
      <div className="mx-auto mb-4 grid size-11 place-items-center rounded-lg bg-muted text-muted-foreground">
        <Icon className="size-5" />
      </div>
      <h3 className="mb-1.5 text-[15px] font-semibold">{title}</h3>
      {body && (
        <p className="mx-auto mb-4 max-w-md text-[13px] text-muted-foreground">
          {body}
        </p>
      )}
      {action}
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  body: string;
  onRetry?: () => void;
}

export function ErrorState({ title, body, onRetry }: ErrorStateProps) {
  return (
    <div className="rounded-xl border border-destructive/30 bg-destructive-soft px-6 py-12 text-center">
      <h3 className="mb-1.5 flex items-center justify-center gap-2 text-[15px] font-semibold text-destructive">
        <AlertCircleIcon className="size-4" />
        {title ?? m.console_error_default_title()}
      </h3>
      <p className="mx-auto mb-4 max-w-md text-[13px] text-muted-foreground">{body}</p>
      {onRetry && (
        <Button variant="outline" onClick={onRetry}>
          <RefreshCwIcon className="size-3.5" />
          {m.console_error_retry()}
        </Button>
      )}
    </div>
  );
}
