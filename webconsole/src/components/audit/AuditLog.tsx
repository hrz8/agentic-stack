import { ChevronDownIcon, ListIcon } from 'lucide-react';
import * as React from 'react';

import { cn } from '#/components/_lib/utils';
import { EmptyState } from '#/components/shared/EmptyState';
import { fmtTimeShort } from '#/components/tenants/lib/format';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table';
import type { AuditEntry } from '#/modules/audit/types';
import { m } from '#/paraglide/messages.js';

interface AuditLogProps {
  rows: AuditEntry[];
}

export function AuditLog({ rows }: AuditLogProps) {
  const [openIdx, setOpenIdx] = React.useState<number | null>(null);

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={ListIcon}
        title={m.console_audit_empty_title()}
        body={m.console_audit_empty_body()}
      />
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-[160px]">{m.console_audit_col_time()}</TableHead>
          <TableHead>{m.console_audit_col_actor()}</TableHead>
          <TableHead>{m.console_audit_col_action()}</TableHead>
          <TableHead>{m.console_audit_col_target()}</TableHead>
          <TableHead>{m.console_audit_col_payload()}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r, i) => {
          const open = openIdx === i;
          return (
            <React.Fragment key={i}>
              <TableRow
                role="button"
                tabIndex={0}
                onClick={() => setOpenIdx(open ? null : i)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setOpenIdx(open ? null : i);
                  }
                }}
                className="cursor-pointer"
              >
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {fmtTimeShort(r.ts)}
                </TableCell>
                <TableCell className="font-mono text-xs">{r.actor}</TableCell>
                <TableCell>
                  <span className="font-mono text-xs">{r.action}</span>
                </TableCell>
                <TableCell className="max-w-[240px] truncate font-mono text-xs">
                  {r.target}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <span className="truncate font-mono text-xs text-muted-foreground max-w-[360px]">
                      {JSON.stringify(r.payload)}
                    </span>
                    <ChevronDownIcon
                      className={cn(
                        'size-3 text-muted-foreground transition-transform',
                        open && 'rotate-180',
                      )}
                    />
                  </div>
                </TableCell>
              </TableRow>
              {open && (
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableCell colSpan={5} className="px-4 py-3">
                    <pre className="m-0 overflow-auto whitespace-pre-wrap break-all rounded-md bg-[hsl(240_10%_4%)] p-4 font-mono text-xs leading-relaxed text-[hsl(120_30%_80%)]">
                      {JSON.stringify(
                        { tenant: r.tenant, agent: r.agent, target: r.target, ts: r.ts, ...r.payload },
                        null,
                        2,
                      )}
                    </pre>
                  </TableCell>
                </TableRow>
              )}
            </React.Fragment>
          );
        })}
      </TableBody>
    </Table>
  );
}
