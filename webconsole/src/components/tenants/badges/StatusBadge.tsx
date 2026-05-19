import * as React from 'react';

import { cn } from '#/components/_lib/utils';
import { Badge } from '#/components/ui/badge';
import type { SyncStatus, TenantStatus } from '#/modules/tenants/types';
import { m } from '#/paraglide/messages.js';

type Status = TenantStatus | SyncStatus;

const VARIANT: Record<Status, React.ComponentProps<typeof Badge>['variant']> = {
  ACTIVE: 'active',
  ARCHIVED: 'archived',
  QUEUED: 'queued',
  RUNNING: 'running',
  COMPLETE: 'complete',
  FAILED: 'failed',
};

const LABEL: Record<Status, () => string> = {
  ACTIVE: () => m.console_status_active(),
  ARCHIVED: () => m.console_status_archived(),
  QUEUED: () => m.console_status_queued(),
  RUNNING: () => m.console_status_running(),
  COMPLETE: () => m.console_status_complete(),
  FAILED: () => m.console_status_failed(),
};

interface StatusBadgeProps {
  status: Status | null;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  if (!status) {
    return <Badge variant="default" className={className}>—</Badge>;
  }
  return (
    <Badge variant={VARIANT[status]} className={className}>
      <span
        className={cn(
          'size-1.5 rounded-full bg-current',
          status === 'RUNNING' && 'console-pulse-dot',
        )}
      />
      {LABEL[status]()}
    </Badge>
  );
}
