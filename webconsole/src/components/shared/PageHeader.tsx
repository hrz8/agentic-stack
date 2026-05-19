import * as React from 'react';

import { cn } from '#/components/_lib/utils';

interface PageHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({ title, subtitle, actions, className }: PageHeaderProps) {
  return (
    <div className={cn('mb-7 flex items-start gap-4', className)}>
      <div className="flex flex-1 flex-col gap-1.5">
        <h1 className="m-0 flex items-center gap-3 text-2xl font-semibold leading-tight tracking-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="m-0 text-sm text-muted-foreground">{subtitle}</p>
        )}
      </div>
      {actions && <div className="ml-auto flex shrink-0 gap-2 self-start">{actions}</div>}
    </div>
  );
}

export function Slug({ children }: { children: React.ReactNode }) {
  return (
    <span className="font-mono text-sm font-normal text-muted-foreground">
      {children}
    </span>
  );
}
