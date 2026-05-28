import { createFileRoute, Link, useNavigate, useRouter } from '@tanstack/react-router';
import { ArchiveIcon, CpuIcon, PlusIcon, UsersIcon } from 'lucide-react';

import { AuditLog } from '#/components/audit/AuditLog';
import { ConfirmDialog } from '#/components/shared/ConfirmDialog';
import { EmptyState } from '#/components/shared/EmptyState';
import { PageHeader, Slug } from '#/components/shared/PageHeader';
import { AgentDot } from '#/components/tenants/badges/AgentDot';
import { RoleBadge } from '#/components/tenants/badges/RoleBadge';
import { StatusBadge } from '#/components/tenants/badges/StatusBadge';
import { ContextBar } from '#/components/tenants/ContextBar';
import { InviteMemberDialog } from '#/components/tenants/dialogs/InviteMemberDialog';
import { RegisterAgentDialog } from '#/components/tenants/dialogs/RegisterAgentDialog';
import { fmtJoinedDate, fmtRel } from '#/components/tenants/lib/format';
import { Button } from '#/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '#/components/ui/tabs';
import { useDialogState } from '#/hooks/use-dialog-state';
import type { Member, Tenant } from '#/modules/tenants/types';
import { m } from '#/paraglide/messages.js';
import { registerAgentServerFn } from '#/server/agents/server-fns';
import { listAuditServerFn } from '#/server/audit/server-fns';
import {
  archiveTenantServerFn,
  inviteMemberServerFn,
  revokeMemberServerFn,
} from '#/server/tenants/server-fns';

import { Route as ConsoleRoute } from '../console';
import { Route as TenantLayoutRoute } from './$tenantSlug';

type TenantDialog =
  | { kind: 'register-agent' }
  | { kind: 'invite' }
  | { kind: 'archive' }
  | { kind: 'revoke'; member: Member };

type TenantTab = 'agents' | 'members' | 'audit';

function validateTenantSearch(search: Record<string, unknown>): { tab: TenantTab } {
  const raw = search.tab;
  const tab: TenantTab =
    raw === 'members' || raw === 'audit' || raw === 'agents' ? raw : 'agents';
  return { tab };
}

export const Route = createFileRoute('/_authed/console/$tenantSlug/')({
  validateSearch: validateTenantSearch,
  loader: async ({ params }) =>
    ({ audit: await listAuditServerFn({ data: { tenantSlug: params.tenantSlug } }) }),
  component: TenantDetailPage,
});

function TenantDetailPage() {
  const { tenant } = TenantLayoutRoute.useLoaderData();
  const { operator } = ConsoleRoute.useLoaderData();
  const { audit } = Route.useLoaderData();
  const tab = Route.useSearch({ select: (s) => s.tab as TenantTab });
  const navigate = useNavigate();
  const router = useRouter();
  const isAdmin = tenant.operatorRole === 'admin';
  const isSuperadmin = operator.tier === 'superadmin';

  const dialog = useDialogState<TenantDialog>();
  const revokeMember =
    dialog.current?.kind === 'revoke' ? dialog.current.member : null;

  async function doArchive() {
    dialog.setBusy(true);
    try {
      await archiveTenantServerFn({ data: { slug: tenant.slug } });
      dialog.close();
      await router.invalidate();
      await navigate({ to: '/console' });
    } finally {
      dialog.setBusy(false);
    }
  }

  async function doRegisterAgent(input: {
    name: string;
    slug: string;
    agentRuntimeArn: string;
    agentRuntimeUrl?: string;
    kbId: string;
    docsBucket: string;
  }) {
    dialog.setBusy(true);
    try {
      await registerAgentServerFn({ data: { tenantSlug: tenant.slug, ...input } });
      dialog.close();
      await router.invalidate();
      await navigate({
        to: '/console/$tenantSlug/$agentSlug',
        params: { tenantSlug: tenant.slug, agentSlug: input.slug },
        search: { view: 'overview' as const },
      });
    } finally {
      dialog.setBusy(false);
    }
  }

  async function doInvite(input: { email: string; role: 'admin' | 'uploader' }) {
    dialog.setBusy(true);
    try {
      await inviteMemberServerFn({ data: { tenantSlug: tenant.slug, ...input } });
      dialog.close();
      await router.invalidate();
    } finally {
      dialog.setBusy(false);
    }
  }

  async function doRevoke() {
    if (!revokeMember) {
      return;
    }
    dialog.setBusy(true);
    try {
      await revokeMemberServerFn({
        data: { tenantSlug: tenant.slug, memberId: revokeMember.id },
      });
      dialog.close();
      await router.invalidate();
    } finally {
      dialog.setBusy(false);
    }
  }

  return (
    <>
      <ContextBar tenant={tenant} />
      <main className="flex-1 px-8 py-6 pb-20">
        <div className="mx-auto w-full max-w-5xl">
          <PageHeader
            title={
              <>
                {tenant.name}
                <Slug>{tenant.slug}</Slug>
              </>
            }
            subtitle={m.console_tenant_subtitle()}
            actions={
              <>
                {tab === 'agents' && isSuperadmin && (
                  <Button size="sm" onClick={() => dialog.open({ kind: 'register-agent' })}>
                    <PlusIcon className="size-3.5" />
                    {m.console_tenant_register_agent()}
                  </Button>
                )}
                {tab === 'members' && isAdmin && (
                  <Button size="sm" onClick={() => dialog.open({ kind: 'invite' })}>
                    <PlusIcon className="size-3.5" />
                    {m.console_tenant_invite_member()}
                  </Button>
                )}
                {isSuperadmin && tenant.status === 'ACTIVE' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => dialog.open({ kind: 'archive' })}
                  >
                    <ArchiveIcon className="size-3.5" />
                    {m.console_tenant_archive()}
                  </Button>
                )}
              </>
            }
          />

          <Tabs
            value={tab}
            onValueChange={(next) =>
               
              navigate({
                to: '/console/$tenantSlug',
                params: { tenantSlug: tenant.slug },
                search: { tab: next as TenantTab },
              })
            }
          >
            <TabsList>
              <TabsTrigger value="agents">
                {m.console_tenant_tab_agents()}
                <TabCount n={tenant.agents.length} />
              </TabsTrigger>
              <TabsTrigger value="members">
                {m.console_tenant_tab_members()}
                <TabCount n={tenant.members.length} />
              </TabsTrigger>
              <TabsTrigger value="audit">{m.console_tenant_tab_audit()}</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="mt-6">
            {tab === 'agents' && (
              <AgentsTab
                tenant={tenant}
                canRegister={isSuperadmin}
                onRegister={() => dialog.open({ kind: 'register-agent' })}
              />
            )}
            {tab === 'members' && (
              <MembersTab
                tenant={tenant}
                canManage={isAdmin}
                onInvite={() => dialog.open({ kind: 'invite' })}
                onRevoke={(member) => dialog.open({ kind: 'revoke', member })}
              />
            )}
            {tab === 'audit' && <AuditLog rows={audit} />}
          </div>
        </div>
      </main>

      <ConfirmDialog
        open={dialog.isOpen('archive')}
        onOpenChange={(o) => !o && dialog.close()}
        title={m.console_archive_tenant_title({ name: tenant.name })}
        body={m.console_archive_tenant_body({
          name: tenant.name,
          slug: tenant.slug,
        })}
        contextLabel={m.console_archive_tenant_context()}
        contextValue={tenant.slug}
        whatHappens={m.console_archive_tenant_what_happens()}
        confirmLabel={m.console_archive_tenant_confirm({ slug: tenant.slug })}
        busy={dialog.busy}
        onConfirm={doArchive}
      />

      <RegisterAgentDialog
        open={dialog.isOpen('register-agent')}
        onOpenChange={(o) => !o && dialog.close()}
        tenant={tenant}
        onSubmit={doRegisterAgent}
      />

      <InviteMemberDialog
        open={dialog.isOpen('invite')}
        onOpenChange={(o) => !o && dialog.close()}
        tenant={tenant}
        onConfirm={doInvite}
      />

      <ConfirmDialog
        open={!!revokeMember}
        onOpenChange={(o) => !o && dialog.close()}
        title={
          revokeMember
            ? m.console_revoke_title({ email: revokeMember.email })
            : ''
        }
        body={
          revokeMember
            ? m.console_revoke_body({
              email: revokeMember.email,
              tenantName: tenant.name,
            })
            : ''
        }
        contextLabel="Tenant"
        contextValue={tenant.slug}
        whatHappens={m.console_revoke_what_happens()}
        confirmLabel={
          revokeMember
            ? m.console_revoke_confirm({ email: revokeMember.email })
            : ''
        }
        busy={dialog.busy}
        onConfirm={doRevoke}
      />
    </>
  );
}

function TabCount({ n }: { n: number }) {
  return (
    <span className="ml-1 inline-flex items-center rounded-full bg-muted px-1.5 py-px font-mono text-[11px] font-normal text-muted-foreground">
      {n}
    </span>
  );
}

function AgentsTab({
  tenant,
  canRegister,
  onRegister,
}: {
  tenant: Tenant;
  canRegister: boolean;
  onRegister: () => void;
}) {
  if (tenant.agents.length === 0) {
    return (
      <EmptyState
        icon={CpuIcon}
        title={m.console_tenant_agents_empty_title()}
        body={
          canRegister
            ? m.console_tenant_agents_empty_body_admin()
            : m.console_tenant_agents_empty_body_member()
        }
        action={
          canRegister ? (
            <Button onClick={onRegister}>
              <PlusIcon className="size-3.5" />
              {m.console_tenant_register_agent()}
            </Button>
          ) : null
        }
      />
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-[30%]">{m.console_tenant_agents_col_agent()}</TableHead>
          <TableHead>{m.console_tenant_agents_col_slug()}</TableHead>
          <TableHead>{m.console_tenant_agents_col_documents()}</TableHead>
          <TableHead>{m.console_tenant_agents_col_last_sync()}</TableHead>
          <TableHead>{m.console_tenant_agents_col_status()}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {tenant.agents.map((a) => (
          <TableRow key={a.slug} className="cursor-pointer">
            <TableCell>
              <Link
                to="/console/$tenantSlug/$agentSlug"
                params={{ tenantSlug: tenant.slug, agentSlug: a.slug }}
                search={{ view: 'overview' as const }}
                className="flex items-center gap-2.5 font-medium hover:underline"
              >
                <AgentDot slug={a.slug} />
                {a.name}
              </Link>
            </TableCell>
            <TableCell className="font-mono text-xs">{a.slug}</TableCell>
            <TableCell className="font-mono">{a.docCount}</TableCell>
            <TableCell>
              <div className="flex items-center gap-1.5">
                {a.lastSyncStatus && <StatusBadge status={a.lastSyncStatus} />}
                <span className="text-xs text-muted-foreground">
                  {fmtRel(a.lastSyncedAt)}
                </span>
              </div>
            </TableCell>
            <TableCell>
              <StatusBadge status={a.status} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function MembersTab({
  tenant,
  canManage,
  onInvite,
  onRevoke,
}: {
  tenant: Tenant;
  canManage: boolean;
  onInvite: () => void;
  onRevoke: (member: Member) => void;
}) {
  if (tenant.members.length === 0) {
    return (
      <EmptyState
        icon={UsersIcon}
        title={m.console_tenant_members_empty_title()}
        body={m.console_tenant_members_empty_body()}
        action={
          canManage ? (
            <Button onClick={onInvite}>
              <PlusIcon className="size-3.5" />
              {m.console_tenant_invite_member()}
            </Button>
          ) : null
        }
      />
    );
  }
  const adminCount = tenant.members.filter((mb) => mb.role === 'admin').length;

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-[40%]">{m.console_tenant_members_col_email()}</TableHead>
          <TableHead>{m.console_tenant_members_col_role()}</TableHead>
          <TableHead>{m.console_tenant_members_col_joined()}</TableHead>
          <TableHead className="text-right" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {tenant.members.map((member) => {
          const isLastAdmin = member.role === 'admin' && adminCount === 1;
          return (
            <TableRow key={member.id}>
              <TableCell>
                <div className="flex items-center gap-2">
                  <span className="grid size-6 place-items-center rounded-full bg-subtle text-[10px] font-semibold font-mono shrink-0">
                    {member.email.slice(0, 2).toUpperCase()}
                  </span>
                  <span>{member.email}</span>
                </div>
              </TableCell>
              <TableCell>
                <RoleBadge role={member.role} />
              </TableCell>
              <TableCell className="text-muted-foreground">
                {fmtJoinedDate(member.joinedAt)}
              </TableCell>
              <TableCell className="text-right">
                {canManage && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={isLastAdmin}
                    title={
                      isLastAdmin
                        ? m.console_tenant_members_last_admin_tooltip()
                        : undefined
                    }
                    onClick={() => onRevoke(member)}
                  >
                    {m.console_tenant_members_revoke()}
                  </Button>
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
