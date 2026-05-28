import { createFileRoute, notFound, useNavigate, useRouter } from '@tanstack/react-router';
import {
  ArchiveIcon,
  FileIcon,
  InfoIcon,
  RefreshCwIcon,
  TrashIcon,
  UploadIcon,
} from 'lucide-react';
import { useState } from 'react';

import { cn } from '#/components/_lib/utils';
import { AuditLog } from '#/components/audit/AuditLog';
import { ConfirmDialog } from '#/components/shared/ConfirmDialog';
import { EmptyState } from '#/components/shared/EmptyState';
import { PageHeader, Slug } from '#/components/shared/PageHeader';
import { StatCard } from '#/components/shared/StatCard';
import { AgentDot } from '#/components/tenants/badges/AgentDot';
import { StatusBadge } from '#/components/tenants/badges/StatusBadge';
import { ContextBar } from '#/components/tenants/ContextBar';
import { CopyableProperty, PropertyGroup } from '#/components/tenants/CopyableProperty';
import { agentColorFor } from '#/components/tenants/lib/colors';
import { fmtRel } from '#/components/tenants/lib/format';
import { SyncPanel } from '#/components/tenants/SyncPanel';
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
import type { AgentSummary, Document, Tenant } from '#/modules/tenants/types';
import { m } from '#/paraglide/messages.js';
import {
  archiveAgentServerFn,
  getAgentServerFn,
} from '#/server/agents/server-fns';
import { listAuditServerFn } from '#/server/audit/server-fns';
import { listDocumentsServerFn } from '#/server/tenants/server-fns';

import { Route as ConsoleRoute } from '../console';
import { Route as TenantLayoutRoute } from './$tenantSlug';

type AgentTab = 'overview' | 'documents' | 'audit';

function validateAgentSearch(search: Record<string, unknown>): { view: AgentTab } {
  const raw = search.view;
  const view: AgentTab =
    raw === 'documents' || raw === 'audit' || raw === 'overview' ? raw : 'overview';
  return { view };
}

export const Route = createFileRoute('/_authed/console/$tenantSlug/$agentSlug')({
  validateSearch: validateAgentSearch,
  loader: async ({ params }) => {
    const result = await getAgentServerFn({
      data: { tenantSlug: params.tenantSlug, agentSlug: params.agentSlug },
    });
    if (!result) {
      throw notFound();
    }
    const [documents, audit] = await Promise.all([
      listDocumentsServerFn({
        data: { tenantSlug: params.tenantSlug, agentSlug: params.agentSlug },
      }),
      listAuditServerFn({
        data: { tenantSlug: params.tenantSlug, agentSlug: params.agentSlug },
      }),
    ]);
    return { agent: result.agent, documents, audit };
  },
  component: AgentDetailPage,
});

function AgentDetailPage() {
  const { tenant } = TenantLayoutRoute.useLoaderData();
  const { operator } = ConsoleRoute.useLoaderData();
  const { agent, documents, audit } = Route.useLoaderData();
  // TanStack's inference of validateSearch's return type narrows oddly through
  // the route registration. Read the raw search and re-narrow ourselves.
  const tab = Route.useSearch({ select: (s) => s.view as AgentTab });
  const navigate = useNavigate();
  const router = useRouter();
  const isAdmin = tenant.operatorRole === 'admin';
  const isSuperadmin = operator.tier === 'superadmin';
  const canUpload = isAdmin || tenant.operatorRole === 'uploader';
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState(false);

  async function doArchive() {
    setArchiveBusy(true);
    try {
      await archiveAgentServerFn({
        data: { tenantSlug: tenant.slug, agentSlug: agent.slug },
      });
      setArchiveOpen(false);
      await router.invalidate();
      await navigate({
        to: '/console/$tenantSlug',
        params: { tenantSlug: tenant.slug },
        search: { tab: 'agents' as const },
      });
    } finally {
      setArchiveBusy(false);
    }
  }

  return (
    <>
      <ContextBar tenant={tenant} agent={agent} />
      <main className="flex-1 px-8 py-6 pb-20">
        <div className="mx-auto w-full max-w-5xl">
          <PageHeader
            title={
              <>
                <AgentDot slug={agent.slug} size={12} />
                {agent.name}
                <Slug>{agent.slug}</Slug>
              </>
            }
            subtitle={
              <>
                {m.console_agent_subtitle_prefix()}{' '}
                <strong className="font-medium text-foreground">{tenant.name}</strong>
                {'. '}
                {m.console_agent_subtitle_suffix()}
              </>
            }
            actions={
              isSuperadmin && agent.status === 'ACTIVE' ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setArchiveOpen(true)}
                >
                  <ArchiveIcon className="size-3.5" />
                  {m.console_agent_archive()}
                </Button>
              ) : null
            }
          />

          <Tabs
            value={tab}
            onValueChange={(next) =>
               
              navigate({
                to: '/console/$tenantSlug/$agentSlug',
                params: { tenantSlug: tenant.slug, agentSlug: agent.slug },
                search: { view: next as AgentTab },
              })
            }
          >
            <TabsList>
              <TabsTrigger value="overview">
                {m.console_agent_tab_overview()}
              </TabsTrigger>
              <TabsTrigger value="documents">
                {m.console_agent_tab_documents()}
                <TabCount n={agent.docCount} />
              </TabsTrigger>
              <TabsTrigger value="audit">{m.console_agent_tab_audit()}</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="mt-6">
            {tab === 'overview' && <Overview agent={agent} />}
            {tab === 'documents' && (
              <Documents
                tenant={tenant}
                agent={agent}
                docs={documents}
                canUpload={canUpload}
              />
            )}
            {tab === 'audit' && <AuditLog rows={audit} />}
          </div>
        </div>
      </main>

      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title={m.console_archive_agent_title({ name: agent.name })}
        body={m.console_archive_agent_body({
          name: agent.name,
          tenantName: tenant.name,
        })}
        contextLabel={m.console_archive_agent_context()}
        contextValue={`${tenant.slug} / ${agent.slug}`}
        agentDot={agentColorFor(agent.slug)}
        whatHappens={m.console_archive_agent_what_happens()}
        confirmLabel={m.console_archive_agent_confirm({ slug: agent.slug })}
        busy={archiveBusy}
        onConfirm={doArchive}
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

function Overview({ agent }: { agent: AgentSummary }) {
  return (
    <div className="grid gap-5">
      <div>
        <h3 className="mb-2.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {m.console_agent_resource_bindings()}
        </h3>
        <PropertyGroup>
          <CopyableProperty label="agentId" value={agent.agentId} />
          <CopyableProperty label="runtimeArn" value={agent.runtimeArn} />
          <CopyableProperty label="runtimeUrl" value={agent.runtimeUrl} />
          <CopyableProperty label="kbId" value={agent.kbId} />
          <CopyableProperty label="docsBucket" value={agent.docsBucket} />
        </PropertyGroup>
        <p className="mt-2.5 text-xs text-muted-foreground">
          {m.console_agent_resource_hint()}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <StatCard
          label={m.console_agent_stat_documents()}
          value={agent.docCount}
          icon={FileIcon}
        />
        <StatCard
          label={m.console_agent_stat_last_sync()}
          value={fmtRel(agent.lastSyncedAt)}
          icon={RefreshCwIcon}
          mono={false}
        />
        <StatCard
          label={m.console_agent_stat_sync_status()}
          value={<StatusBadge status={agent.lastSyncStatus ?? 'QUEUED'} />}
          icon={InfoIcon}
          mono={false}
        />
      </div>
    </div>
  );
}

interface DocumentsProps {
  tenant: Tenant;
  agent: AgentSummary;
  docs: Document[];
  canUpload: boolean;
}

function Documents({ agent, docs, canUpload }: DocumentsProps) {
  return (
    <div className="grid gap-5">
      <SyncPanel agent={agent} canSync={canUpload} />

      {canUpload && (
        <div
          className={cn(
            'rounded-xl border-2 border-dashed border-border bg-muted/20 px-5 py-8 text-center transition-colors',
            'hover:border-accent hover:bg-accent-soft/40',
          )}
        >
          <div className="mx-auto mb-3 grid size-9 place-items-center rounded-md bg-muted text-muted-foreground">
            <UploadIcon className="size-4" />
          </div>
          <p className="mb-1 text-sm font-medium">
            {m.console_agent_dropzone_title()}{' '}
            <strong className="font-semibold">{agent.name}</strong>
          </p>
          <p className="mb-4 text-xs text-muted-foreground">
            {m.console_agent_dropzone_subtitle()}
          </p>
          <Button size="sm">
            <UploadIcon className="size-3.5" />
            {m.console_agent_dropzone_choose_files()}
          </Button>
        </div>
      )}

      {docs.length === 0 ? (
        <EmptyState
          icon={FileIcon}
          title={m.console_agent_docs_empty_title()}
          body={
            canUpload
              ? m.console_agent_docs_empty_body_uploader()
              : m.console_agent_docs_empty_body_viewer()
          }
          action={
            canUpload ? (
              <Button>
                <UploadIcon className="size-3.5" />
                {m.console_agent_dropzone_choose_files()}
              </Button>
            ) : null
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[40%]">{m.console_agent_docs_col_filename()}</TableHead>
              <TableHead>{m.console_agent_docs_col_size()}</TableHead>
              <TableHead>{m.console_agent_docs_col_uploaded_by()}</TableHead>
              <TableHead>{m.console_agent_docs_col_last_ingested()}</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {docs.map((doc) => (
              <TableRow key={doc.id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <FileIcon className="size-3.5 text-muted-foreground" />
                    <span className="font-mono text-[13px]">{doc.filename}</span>
                  </div>
                </TableCell>
                <TableCell className="font-mono text-muted-foreground">
                  {doc.size}
                </TableCell>
                <TableCell className="text-muted-foreground">{doc.uploader}</TableCell>
                <TableCell>{fmtRel(doc.lastIngestedAt)}</TableCell>
                <TableCell>
                  {canUpload && (
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Delete ${doc.filename}`}
                      title={`Delete ${doc.filename}`}
                    >
                      <TrashIcon className="size-3.5" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
