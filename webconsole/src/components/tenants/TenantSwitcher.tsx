import { Link, useNavigate } from '@tanstack/react-router';
import { CheckIcon, ChevronsUpDownIcon, CpuIcon, LayersIcon, PlusIcon, SearchIcon, XIcon } from 'lucide-react';
import * as React from 'react';

import { cn } from '#/components/_lib/utils';
import { RoleBadge } from '#/components/tenants/badges/RoleBadge';
import { tenantColorFor, tenantMark } from '#/components/tenants/lib/colors';
import { AvatarSquare } from '#/components/ui/avatar';
import { Badge } from '#/components/ui/badge';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#/components/ui/popover';
import type { OperatorTier } from '#/modules/auth/types';
import type { Tenant } from '#/modules/tenants/types';
import { m } from '#/paraglide/messages.js';

interface TenantSwitcherProps {
  tenants: Tenant[];
  activeSlug: string | null;
  operatorTier: OperatorTier;
}

export function TenantSwitcher({ tenants, activeSlug, operatorTier }: TenantSwitcherProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [hoverIdx, setHoverIdx] = React.useState(0);
  const navigate = useNavigate();
  const inputRef = React.useRef<HTMLInputElement>(null);

  const active = tenants.find((t) => t.slug === activeSlug) ?? null;

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return tenants
      .filter((t) => t.status === 'ACTIVE' || q || t.slug === activeSlug)
      .filter(
        (t) =>
          !q ||
          t.name.toLowerCase().includes(q) ||
          t.slug.toLowerCase().includes(q),
      );
  }, [tenants, query, activeSlug]);

  React.useEffect(() => {
    setHoverIdx(0);
  }, [query, open]);

  React.useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const pick = (slug: string) => {
    setOpen(false);
    setQuery('');
    navigate({
      to: '/console/$tenantSlug',
      params: { tenantSlug: slug },
      search: { tab: 'agents' },
    });
  };

  const onKeyDown: React.KeyboardEventHandler<HTMLDivElement> = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHoverIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHoverIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const t = filtered[hoverIdx];
      if (t) {
        pick(t.slug);
      }
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={m.console_switcher_open()}
          className={cn(
            'flex w-full items-center gap-2.5 rounded-md border border-border bg-card px-2 py-2 text-left transition-colors',
            'hover:bg-muted',
            'data-[state=open]:border-accent data-[state=open]:shadow-[0_0_0_3px] data-[state=open]:shadow-accent/15',
          )}
        >
          {active ? (
            <>
              <AvatarSquare
                style={{ background: tenantColorFor(active.slug) }}
              >
                {tenantMark(active.slug)}
              </AvatarSquare>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground leading-tight">
                  {m.console_switcher_label_tenant()}
                </span>
                <span className="flex items-center gap-1.5 truncate text-[13px] font-medium leading-tight">
                  {active.name}
                  {active.status === 'ARCHIVED' && <ArchivedTag />}
                </span>
              </div>
            </>
          ) : (
            <>
              <AvatarSquare className="bg-muted text-muted-foreground">
                <LayersIcon className="size-3.5" />
              </AvatarSquare>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground leading-tight">
                  {m.console_switcher_label_workspace()}
                </span>
                <span className="text-[13px] font-normal leading-tight text-muted-foreground">
                  {m.console_switcher_placeholder()}
                </span>
              </div>
            </>
          )}
          <ChevronsUpDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={4}
        className="w-(--radix-popover-trigger-width) min-w-72 max-h-[460px] flex flex-col p-0"
        onKeyDown={onKeyDown}
      >
        {/* search */}
        <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
          <SearchIcon className="size-3.5 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={m.console_switcher_search_placeholder()}
            className="flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground"
          />
          {query && (
            <button
              type="button"
              aria-label={m.console_switcher_clear_search()}
              onClick={() => setQuery('')}
              className="grid size-5 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <XIcon className="size-3" />
            </button>
          )}
        </div>

        {/* list */}
        <div className="flex-1 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <div className="px-3 py-5 text-center text-[13px]">
              <p className="m-0">
                {m.console_switcher_empty_title({ query })}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {m.console_switcher_empty_hint()}
              </p>
            </div>
          ) : (
            filtered.map((t, i) => {
              const isCurrent = t.slug === activeSlug;
              return (
                <button
                  key={t.slug}
                  type="button"
                  onMouseEnter={() => setHoverIdx(i)}
                  onClick={() => pick(t.slug)}
                  className={cn(
                    'grid w-full grid-cols-[28px_1fr_20px] items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors',
                    i === hoverIdx && 'bg-muted',
                    isCurrent && 'bg-accent/10',
                  )}
                >
                  <AvatarSquare
                    className="size-7 rounded-md text-[11px]"
                    style={{
                      background: tenantColorFor(t.slug),
                      opacity: t.status === 'ARCHIVED' ? 0.5 : 1,
                    }}
                  >
                    {tenantMark(t.slug)}
                  </AvatarSquare>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-[13px] font-medium leading-tight">
                      {t.name}
                    </span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      {t.operatorRole ? (
                        <RoleBadge role={t.operatorRole} />
                      ) : operatorTier === 'superadmin' ? (
                        <Badge variant="accent" className="text-[10px]">
                          {m.console_switcher_superadmin_view()}
                        </Badge>
                      ) : (
                        <Badge variant="default" className="text-[10px]">
                          {m.console_switcher_no_access()}
                        </Badge>
                      )}
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-1.5 py-px font-mono text-[10.5px] text-muted-foreground">
                        <CpuIcon className="size-2.5 opacity-70" />
                        {t.agents.length}
                      </span>
                      {t.status === 'ARCHIVED' && <ArchivedTag />}
                    </span>
                  </div>
                  <div className="grid place-items-center text-accent">
                    {isCurrent && <CheckIcon className="size-3.5" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* footer */}
        <div className="flex border-t border-border">
          <Link
            to="/console"
            onClick={() => {
              setOpen(false);
              setQuery('');
            }}
            className="flex flex-1 items-center justify-center gap-1.5 border-r border-border px-3 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <LayersIcon className="size-3.5" />
            {m.console_switcher_view_all()}
          </Link>
          {operatorTier === 'superadmin' && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex flex-1 items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <PlusIcon className="size-3.5" />
              {m.console_switcher_register_tenant()}
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ArchivedTag() {
  return (
    <span className="rounded-sm bg-muted px-1.5 py-px font-mono text-[9.5px] font-medium uppercase tracking-wider text-muted-foreground">
      {m.console_tag_archived()}
    </span>
  );
}
