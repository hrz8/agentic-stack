import { createFileRoute, Link, useNavigate, useRouter } from '@tanstack/react-router';
import { ArchiveIcon, FolderIcon, PlusIcon } from 'lucide-react';
import { useState } from 'react';

import { EmptyState } from '#/components/shared/EmptyState';
import { PageHeader } from '#/components/shared/PageHeader';
import { RoleBadge } from '#/components/tenants/badges/RoleBadge';
import { StatusBadge } from '#/components/tenants/badges/StatusBadge';
import { ContextBar } from '#/components/tenants/ContextBar';
import { RegisterTenantDialog } from '#/components/tenants/dialogs/RegisterTenantDialog';
import { NoTenantsWelcome } from '#/components/tenants/NoTenantsWelcome';
import { Button } from '#/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table';
import { m } from '#/paraglide/messages.js';
import { registerTenantServerFn } from '#/server/tenants/server-fns';

import { Route as ConsoleRoute } from '../console';

export const Route = createFileRoute('/_authed/console/')({
  component: TenantsListPage,
});

function TenantsListPage() {
  const { tenants, operator } = ConsoleRoute.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();
  const [includeArchived, setIncludeArchived] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);

  const accessible = tenants.filter(
    (t) => t.operatorRole != null && (includeArchived || t.status === 'ACTIVE'),
  );
  // Distinguish "I have no memberships" (welcome screen) from "I'm a
  // superadmin with no tenants yet" (empty list with register CTA).
  // The welcome screen exists so a freshly-invited operator doesn't
  // think the app is broken on first sign-in.
  const hasAnyMembership = tenants.some((t) => t.operatorRole != null);
  const showWelcome = operator.tier !== 'superadmin' && !hasAnyMembership;

  async function doRegister(input: { name: string; slug: string }): Promise<void> {
    await registerTenantServerFn({ data: input });
    setRegisterOpen(false);
    await router.invalidate();
    await navigate({
      to: '/console/$tenantSlug',
      params: { tenantSlug: input.slug },
      search: { tab: 'agents' as const },
    });
  }

  if (showWelcome) {
    return (
      <>
        <ContextBar />
        <NoTenantsWelcome operator={operator} />
      </>
    );
  }

  return (
    <>
      <ContextBar />
      <main className="flex-1 px-8 py-6 pb-20">
        <div className="mx-auto w-full max-w-5xl">
          <PageHeader
            title={m.console_tenants_title()}
            subtitle={
              operator.tier === 'superadmin'
                ? m.console_tenants_subtitle_superadmin()
                : m.console_tenants_subtitle()
            }
            actions={
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setIncludeArchived((v) => !v)}
                >
                  <ArchiveIcon className="size-3.5" />
                  {includeArchived
                    ? m.console_tenants_hide_archived()
                    : m.console_tenants_include_archived()}
                </Button>
                {operator.tier === 'superadmin' && (
                  <Button size="sm" onClick={() => setRegisterOpen(true)}>
                    <PlusIcon className="size-3.5" />
                    {m.console_tenants_register()}
                  </Button>
                )}
              </>
            }
          />

          {accessible.length === 0 ? (
            <EmptyState
              icon={FolderIcon}
              title={m.console_tenants_empty_title()}
              body={
                operator.tier === 'superadmin'
                  ? m.console_tenants_empty_body_superadmin()
                  : m.console_tenants_empty_body_member()
              }
              action={
                operator.tier === 'superadmin' ? (
                  <Button onClick={() => setRegisterOpen(true)}>
                    <PlusIcon className="size-3.5" />
                    {m.console_tenants_register()}
                  </Button>
                ) : null
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[32%]">{m.console_tenants_col_tenant()}</TableHead>
                  <TableHead>{m.console_tenants_col_slug()}</TableHead>
                  <TableHead>{m.console_tenants_col_agents()}</TableHead>
                  <TableHead>{m.console_tenants_col_your_role()}</TableHead>
                  <TableHead>{m.console_tenants_col_status()}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accessible.map((t) => (
                  <TableRow
                    key={t.slug}
                    className="cursor-pointer"
                    tabIndex={0}
                    onClick={() =>
                      navigate({
                        to: '/console/$tenantSlug',
                        params: { tenantSlug: t.slug },
                        search: { tab: 'agents' as const },
                      })
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        navigate({
                          to: '/console/$tenantSlug',
                          params: { tenantSlug: t.slug },
                          search: { tab: 'agents' as const },
                        });
                      }
                    }}
                  >
                    <TableCell>
                      <Link
                        to="/console/$tenantSlug"
                        params={{ tenantSlug: t.slug }}
                        search={{ tab: 'agents' as const }}
                        className="font-medium text-foreground hover:underline"
                      >
                        {t.name}
                      </Link>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{t.slug}</TableCell>
                    <TableCell className="font-mono">{t.agents.length}</TableCell>
                    <TableCell>
                      {t.operatorRole && <RoleBadge role={t.operatorRole} />}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={t.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </main>

      <RegisterTenantDialog
        open={registerOpen}
        onOpenChange={setRegisterOpen}
        existingSlugs={tenants.map((t) => t.slug)}
        onSubmit={doRegister}
      />
    </>
  );
}
