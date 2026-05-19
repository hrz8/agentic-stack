import { Link } from '@tanstack/react-router';
import {
  ClockIcon,
  CpuIcon,
  LayersIcon,
  LogOutIcon,
  MoonIcon,
  ShieldIcon,
  SunIcon,
  UsersIcon,
} from 'lucide-react';
import * as React from 'react';

import { cn } from '#/components/_lib/utils';
import { AgentDot } from '#/components/tenants/badges/AgentDot';
import type { OperatorProfile } from '#/modules/auth/types';
import type { Tenant } from '#/modules/tenants/types';
import { m } from '#/paraglide/messages.js';

import { ConsoleLocaleSwitcher } from './ConsoleLocaleSwitcher';
import { TenantSwitcher } from './TenantSwitcher';

interface SidebarProps {
  tenants: Tenant[];
  activeTenantSlug: string | null;
  activeAgentSlug: string | null;
  operator: OperatorProfile;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSignOut: () => void;
}

export function Sidebar({
  tenants,
  activeTenantSlug,
  activeAgentSlug,
  operator,
  theme,
  onToggleTheme,
  onSignOut,
}: SidebarProps) {
  const activeTenant = tenants.find((t) => t.slug === activeTenantSlug) ?? null;

  return (
    <nav
      aria-label={m.console_sidebar_aria()}
      className="sticky top-0 z-30 flex h-screen flex-col border-r border-border bg-card"
    >
      {/* brand */}
      <div className="flex h-13 items-center border-b border-border px-3">
        <Link
          to="/console"
          className="flex items-center gap-2.5 px-1 py-1 text-foreground"
          aria-label={m.console_brand_aria()}
        >
          <span className="grid size-6 place-items-center rounded-md bg-foreground font-mono text-[11px] font-semibold text-background">
            TW
          </span>
          <span className="text-sm font-semibold tracking-tight">
            TWAI <span className="font-normal text-muted-foreground">{m.console_brand_suffix()}</span>
          </span>
        </Link>
      </div>

      {/* switcher */}
      <div className="px-2.5 pt-2.5 pb-1.5">
        <TenantSwitcher
          tenants={tenants}
          activeSlug={activeTenantSlug}
          operatorTier={operator.tier}
        />
      </div>

      {/* nav */}
      <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto px-2.5 py-3">
        {activeTenant ? (
          <TenantScopedNav
            tenant={activeTenant}
            activeAgentSlug={activeAgentSlug}
          />
        ) : (
          <UnscopedNav tenantCount={tenants.length} />
        )}

        {operator.tier === 'superadmin' && (
          <section className="flex flex-col gap-0.5">
            <h3 className="px-2 pb-1 pt-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
              {m.console_sidebar_section_system()}
            </h3>
            <Link
              to="/console/audit"
              activeProps={{ 'data-active': 'true' }}
              className={SIDEBAR_LINK_CLASS}
            >
              <SidebarLinkBody icon={ClockIcon}>
                {m.console_sidebar_global_audit()}
              </SidebarLinkBody>
            </Link>
          </section>
        )}
      </div>

      <div className="border-t border-border p-2">
        <div className="flex items-start gap-1">
          <button
            type="button"
            onClick={onSignOut}
            aria-label={m.console_sidebar_sign_out()}
            title={m.console_sidebar_sign_out()}
            className="group flex flex-1 min-w-0 items-start gap-2.5 rounded-md p-2 text-left transition-colors hover:bg-muted"
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-subtle font-mono text-[11px] font-semibold uppercase">
              {operator.email.slice(0, 2)}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex items-center gap-2">
                <span className="flex-1 truncate text-[12.5px] font-medium leading-tight">
                  {operator.email}
                </span>
                <LogOutIcon className="size-3.5 shrink-0 text-muted-foreground opacity-55 transition-opacity group-hover:opacity-100" />
              </span>
              <span className="inline-flex items-center gap-1 text-[10.5px] leading-tight text-muted-foreground">
                {operator.tier === 'superadmin' && (
                  <>
                    <ShieldIcon className="size-2.5 text-accent opacity-85" />
                    <span>{m.console_role_superadmin()}</span>
                  </>
                )}
                {operator.tier === 'member' && (
                  <span>{m.console_role_operator()}</span>
                )}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              theme === 'dark'
                ? m.console_sidebar_light_mode()
                : m.console_sidebar_dark_mode()
            }
            title={
              theme === 'dark'
                ? m.console_sidebar_light_mode()
                : m.console_sidebar_dark_mode()
            }
            className="grid shrink-0 place-items-start rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <span className="grid h-[15.625px] place-items-center">
              {theme === 'dark' ? (
                <SunIcon className="size-3.5" />
              ) : (
                <MoonIcon className="size-3.5" />
              )}
            </span>
          </button>
          <ConsoleLocaleSwitcher />
        </div>
      </div>
    </nav>
  );
}

// Shared visual chrome for sidebar items. Kept as a fragment because
// each call site uses its own `<Link>` so TanStack Router can infer the
// per-route search/params shape — wrapping `<Link>` in a generic helper
// erases that inference and forces `any`.
const SIDEBAR_LINK_CLASS = cn(
  'group flex items-center gap-2 rounded-sm px-2 py-1.5 text-[13px] text-foreground transition-colors',
  'hover:bg-muted',
  'data-[active=true]:bg-accent/10 data-[active=true]:font-medium data-[active=true]:text-accent-soft-foreground',
);

function SidebarLinkBody({
  icon: Icon,
  count,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <>
      <Icon className="size-3.5 shrink-0 opacity-75 group-data-[active=true]:opacity-100" />
      <span className="flex-1 truncate">{children}</span>
      {count !== undefined && (
        <span className="rounded-full bg-muted px-1.5 py-px text-center font-mono text-[11px] text-muted-foreground group-data-[active=true]:bg-accent/20 group-data-[active=true]:text-accent-soft-foreground">
          {count}
        </span>
      )}
    </>
  );
}

function UnscopedNav({ tenantCount }: { tenantCount: number }) {
  return (
    <section className="flex flex-col gap-0.5">
      <Link
        to="/console"
        activeOptions={{ exact: true }}
        activeProps={{ 'data-active': 'true' }}
        className={SIDEBAR_LINK_CLASS}
      >
        <SidebarLinkBody icon={LayersIcon} count={tenantCount}>
          {m.console_sidebar_all_tenants()}
        </SidebarLinkBody>
      </Link>
      <p className="mt-1.5 mx-2 rounded-md bg-muted/50 px-2.5 py-2 text-[11.5px] leading-relaxed text-muted-foreground">
        {m.console_sidebar_hint()}
      </p>
    </section>
  );
}

function TenantScopedNav({
  tenant,
  activeAgentSlug,
}: {
  tenant: Tenant;
  activeAgentSlug: string | null;
}) {
  return (
    <section className="flex flex-col gap-0.5">
      <Link
        to="/console/$tenantSlug"
        params={{ tenantSlug: tenant.slug }}
        search={{ tab: 'agents' as const }}
        activeOptions={{ exact: false, includeSearch: true }}
        activeProps={{ 'data-active': 'true' }}
        className={SIDEBAR_LINK_CLASS}
      >
        <SidebarLinkBody icon={CpuIcon} count={tenant.agents.length}>
          {m.console_sidebar_agents()}
        </SidebarLinkBody>
      </Link>
      {tenant.agents.length === 0 ? (
        <p className="ml-7 mb-1 text-[11.5px] italic text-muted-foreground">
          {m.console_sidebar_no_agents_yet()}
        </p>
      ) : (
        <ul className="mb-2 ml-5.5 flex list-none flex-col gap-px">
          {tenant.agents.map((a) => (
            <li key={a.slug}>
              <Link
                to="/console/$tenantSlug/$agentSlug"
                params={{ tenantSlug: tenant.slug, agentSlug: a.slug }}
                search={{ view: 'overview' as const }}
                title={`${a.name} (${a.slug})`}
                className={cn(
                  'flex w-full items-center gap-2 rounded-sm px-2 py-1 text-[12.5px] transition-colors',
                  'hover:bg-muted',
                  a.slug === activeAgentSlug &&
                    'bg-accent/10 font-medium text-accent-soft-foreground',
                )}
              >
                <AgentDot slug={a.slug} />
                <span className="truncate">{a.name}</span>
                {a.status === 'ARCHIVED' && (
                  <span className="ml-auto rounded-sm bg-muted px-1.5 py-px font-mono text-[9.5px] font-medium uppercase tracking-wider text-muted-foreground">
                    arch
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Link
        to="/console/$tenantSlug"
        params={{ tenantSlug: tenant.slug }}
        search={{ tab: 'members' as const }}
        activeOptions={{ exact: false, includeSearch: true }}
        activeProps={{ 'data-active': 'true' }}
        className={SIDEBAR_LINK_CLASS}
      >
        <SidebarLinkBody icon={UsersIcon} count={tenant.members.length}>
          {m.console_sidebar_members()}
        </SidebarLinkBody>
      </Link>
      <Link
        to="/console/$tenantSlug"
        params={{ tenantSlug: tenant.slug }}
        search={{ tab: 'audit' as const }}
        activeOptions={{ exact: false, includeSearch: true }}
        activeProps={{ 'data-active': 'true' }}
        className={SIDEBAR_LINK_CLASS}
      >
        <SidebarLinkBody icon={ClockIcon}>
          {m.console_sidebar_audit_log()}
        </SidebarLinkBody>
      </Link>
    </section>
  );
}
