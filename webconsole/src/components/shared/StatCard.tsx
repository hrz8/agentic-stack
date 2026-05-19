import * as React from 'react';

import { cn } from '#/components/_lib/utils';

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  icon: React.ComponentType<{ className?: string }>;
  mono?: boolean;
}

export function StatCard({ label, value, icon: Icon, mono = true }: StatCardProps) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
      <div className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" />
        <span>{label}</span>
      </div>
      <div
        className={cn(
          'text-lg font-medium leading-tight',
          mono && typeof value !== 'object' && 'font-mono',
        )}
      >
        {value}
      </div>
    </div>
  );
}
