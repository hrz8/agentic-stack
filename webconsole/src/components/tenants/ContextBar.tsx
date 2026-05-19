import { Link } from '@tanstack/react-router';
import * as React from 'react';

import { cn } from '#/components/_lib/utils';
import { AgentDot } from '#/components/tenants/badges/AgentDot';
import { RoleBadge } from '#/components/tenants/badges/RoleBadge';
import { StatusBadge } from '#/components/tenants/badges/StatusBadge';
import type { AgentSummary, Tenant } from '#/modules/tenants/types';
import { m } from '#/paraglide/messages.js';

interface ContextBarProps {
  tenant?: Tenant | null;
  agent?: AgentSummary | null;
  section?: string | null;
  isGlobal?: boolean;
}

const crumbCls = (active: boolean) =>
  cn(
    'font-medium transition-colors',
    active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
  );

export function ContextBar({ tenant, agent, section, isGlobal }: ContextBarProps) {
  return (
    <div className="sticky top-0 z-20 flex items-center gap-3.5 border-b border-border bg-background px-6 py-2.5 text-sm">
      <div className="flex items-center gap-2">
        <Link to="/console" className={crumbCls(!tenant && !isGlobal)}>
          {m.console_crumb_tenants()}
        </Link>

        {tenant && (
          <>
            <CrumbSeparator />
            <Link
              to="/console/$tenantSlug"
              params={{ tenantSlug: tenant.slug }}
              search={{ tab: 'agents' }}
              className={crumbCls(!agent && !section)}
            >
              {tenant.name}
            </Link>
            <span className="font-mono text-xs text-muted-foreground">{tenant.slug}</span>
          </>
        )}

        {tenant && agent && (
          <>
            <CrumbSeparator />
            <AgentDot slug={agent.slug} />
            <Link
              to="/console/$tenantSlug/$agentSlug"
              params={{ tenantSlug: tenant.slug, agentSlug: agent.slug }}
              search={{ view: 'overview' }}
              className={crumbCls(!section)}
            >
              {agent.name}
            </Link>
            <span className="font-mono text-xs text-muted-foreground">{agent.slug}</span>
          </>
        )}

        {section && (
          <>
            <CrumbSeparator />
            <span className="font-medium capitalize text-foreground">{section}</span>
          </>
        )}

        {isGlobal && (
          <>
            <CrumbSeparator />
            <span className="font-medium text-foreground">{m.console_crumb_audit_log()}</span>
            <span className="font-mono text-xs text-muted-foreground">global</span>
          </>
        )}
      </div>

      <div className="flex-1" />

      {tenant && (
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-muted-foreground">
            {m.console_context_tenant_role()}
          </span>
          {tenant.operatorRole ? (
            <RoleBadge role={tenant.operatorRole} />
          ) : (
            <span className="text-xs text-muted-foreground italic">
              {m.console_context_no_access()}
            </span>
          )}
          <StatusBadge status={tenant.status} />
        </div>
      )}
    </div>
  );
}

function CrumbSeparator() {
  return <span className="font-mono text-xs text-muted-foreground/50">/</span>;
}
