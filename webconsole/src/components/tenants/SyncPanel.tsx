import { BookIcon, RefreshCwIcon } from 'lucide-react';
import * as React from 'react';

import { StatusBadge } from '#/components/tenants/badges/StatusBadge';
import { fmtRel } from '#/components/tenants/lib/format';
import { Button } from '#/components/ui/button';
import type { AgentSummary, SyncStatus } from '#/modules/tenants/types';
import { m } from '#/paraglide/messages.js';

interface SyncPanelProps {
  agent: AgentSummary;
  initialState?: SyncStatus | null;
  canSync: boolean;
}

export function SyncPanel({ agent, initialState, canSync }: SyncPanelProps) {
  const [syncState, setSyncState] = React.useState<SyncStatus | null>(
    initialState ?? agent.lastSyncStatus,
  );
  const [startedAt, setStartedAt] = React.useState<number | null>(null);
  const [now, setNow] = React.useState(Date.now());

  React.useEffect(() => {
    if (syncState !== 'RUNNING') {
      return;
    }
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [syncState]);

  const startSync = () => {
    setSyncState('QUEUED');
    setStartedAt(Date.now());
    const t1 = setTimeout(() => setSyncState('RUNNING'), 700);
    const t2 = setTimeout(() => setSyncState('COMPLETE'), 4500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  };

  const elapsed = syncState === 'RUNNING' && startedAt
    ? Math.floor((now - startedAt) / 1000)
    : null;
  const fmtSec = (s: number | null) => {
    if (s == null) {
      return '—';
    }
    const mins = Math.floor(s / 60);
    return (mins ? `${mins}m ` : '') + `${s % 60}s`;
  };

  const docCount = agent.docCount;
  const procCount =
    syncState === 'COMPLETE'
      ? docCount
      : syncState === 'RUNNING'
        ? Math.floor(docCount * 0.6)
        : syncState === 'FAILED'
          ? Math.floor(docCount * 0.3)
          : 0;

  const busy = syncState === 'RUNNING' || syncState === 'QUEUED';

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center gap-3 border-b border-border bg-muted/40 px-4 py-3">
        <BookIcon className="size-3.5" />
        <strong className="text-[13px] font-medium">
          {m.console_sync_kb()}
        </strong>
        <span className="font-mono text-xs text-muted-foreground">{agent.kbId}</span>
        <div className="flex-1" />
        {syncState && <StatusBadge status={syncState} />}
        <Button
          size="sm"
          variant={busy ? 'ghost' : 'default'}
          onClick={startSync}
          disabled={!canSync || busy}
          title={!canSync ? m.console_sync_role_required() : undefined}
        >
          <RefreshCwIcon className="size-3.5" />
          {syncState === 'RUNNING'
            ? m.console_sync_running()
            : syncState === 'QUEUED'
              ? m.console_sync_queued()
              : m.console_sync_action()}
        </Button>
      </div>

      {syncState === 'RUNNING' && (
        <div className="relative h-0.5 bg-muted">
          <div className="console-progress-bar" />
        </div>
      )}

      <dl className="grid grid-cols-4">
        <StripStat label={m.console_sync_state()}>
          <span className="capitalize">
            {syncState ? syncState.toLowerCase() : m.console_sync_never_run()}
          </span>
        </StripStat>
        <StripStat label={m.console_sync_documents()}>
          {procCount} / {docCount}
        </StripStat>
        <StripStat
          label={
            syncState === 'COMPLETE' || syncState === 'FAILED'
              ? m.console_sync_duration()
              : m.console_sync_elapsed()
          }
        >
          {syncState === 'RUNNING'
            ? fmtSec(elapsed)
            : syncState === 'COMPLETE'
              ? '3m 4s'
              : syncState === 'FAILED'
                ? '0m 47s'
                : '—'}
        </StripStat>
        <StripStat label={m.console_sync_last_completed()}>
          <span className="font-sans text-[13px]">{fmtRel(agent.lastSyncedAt)}</span>
        </StripStat>
      </dl>

      {syncState === 'FAILED' && (
        <div className="border-t border-destructive/30 bg-destructive-soft px-4 py-3 text-[13px] text-destructive">
          <strong>{m.console_sync_failed_title()}</strong>{' '}
          {m.console_sync_failed_body()}
          <div className="mt-1 font-mono text-xs text-foreground/80">
            ops-manual-v18.pdf exceeds the 50 MB ingestion limit. Split it before retrying.
          </div>
        </div>
      )}
    </div>
  );
}

function StripStat({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-r border-border px-4 py-3 last:border-r-0">
      <dt className="mb-1 text-[11px] font-normal uppercase tracking-wider text-muted-foreground">
        {label}
      </dt>
      <dd className="font-mono text-lg font-medium leading-tight tracking-tight">
        {children}
      </dd>
    </div>
  );
}
