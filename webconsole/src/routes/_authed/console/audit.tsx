import { createFileRoute } from '@tanstack/react-router';

import { AuditLog } from '#/components/audit/AuditLog';
import { PageHeader, Slug } from '#/components/shared/PageHeader';
import { ContextBar } from '#/components/tenants/ContextBar';
import { m } from '#/paraglide/messages.js';
import { listAuditServerFn } from '#/server/audit/server-fns';

export const Route = createFileRoute('/_authed/console/audit')({
  loader: async () => {
    const rows = await listAuditServerFn({ data: {} });
    return { rows };
  },
  component: GlobalAuditPage,
});

function GlobalAuditPage() {
  const { rows } = Route.useLoaderData();
  return (
    <>
      <ContextBar isGlobal />
      <main className="flex-1 px-8 py-6 pb-20">
        <div className="mx-auto w-full max-w-5xl">
          <PageHeader
            title={
              <>
                {m.console_audit_global_title()}
                <Slug>global</Slug>
              </>
            }
            subtitle={m.console_audit_global_subtitle()}
          />
          <AuditLog rows={rows} />
        </div>
      </main>
    </>
  );
}
