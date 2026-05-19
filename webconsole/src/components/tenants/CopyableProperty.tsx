import { CheckIcon, CopyIcon } from 'lucide-react';
import * as React from 'react';

import { cn } from '#/components/_lib/utils';

interface CopyablePropertyProps {
  label: string;
  value: string;
}

export function CopyableProperty({ label, value }: CopyablePropertyProps) {
  const [copied, setCopied] = React.useState(false);
  const copy = React.useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }, [value]);
  return (
    <>
      <div className="flex items-center bg-muted/40 px-4 py-3 text-xs font-medium text-muted-foreground border-b border-border">
        {label}
      </div>
      <div className="flex items-center gap-2 px-4 py-3 font-mono text-xs break-all border-b border-border">
        <span className="flex-1">{value}</span>
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy ${label}`}
          className={cn(
            'ml-auto grid size-7 shrink-0 place-items-center rounded-sm text-muted-foreground transition-all hover:bg-muted hover:text-foreground',
            copied && 'bg-success-soft text-success',
          )}
        >
          {copied ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
        </button>
      </div>
    </>
  );
}

interface PropertyGroupProps {
  children: React.ReactNode;
}

export function PropertyGroup({ children }: PropertyGroupProps) {
  return (
    <div className="grid grid-cols-[180px_1fr] overflow-hidden rounded-xl border border-border bg-card text-sm [&>*:nth-last-child(-n+2)]:border-b-0">
      {children}
    </div>
  );
}
