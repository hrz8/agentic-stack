import {
  createFileRoute,
  Outlet,
  useMatches,
} from '@tanstack/react-router';
import { useState } from 'react';

import { ConfirmDialog } from '#/components/shared/ConfirmDialog';
import { Sidebar } from '#/components/tenants/Sidebar';
import { SystemBanner } from '#/components/tenants/SystemBanner';
import { useTheme } from '#/hooks/use-theme';
import { m } from '#/paraglide/messages.js';
import {
  getOperatorServerFn,
  getSystemBannerServerFn,
  listTenantsServerFn,
} from '#/server/tenants/server-fns';
import { getThemeServerFn } from '#/server/theme/server-fns';

export const Route = createFileRoute('/_authed/console')({
  staticData: { layout: 'full-bleed' },
  loader: async () => {
    const [tenants, operator, banner, theme] = await Promise.all([
      listTenantsServerFn(),
      getOperatorServerFn(),
      getSystemBannerServerFn(),
      getThemeServerFn(),
    ]);
    return { tenants, operator, banner, theme };
  },
  component: ConsoleLayout,
});

function ConsoleLayout() {
  const { tenants, operator, banner, theme: initialTheme } = Route.useLoaderData();
  const [theme, toggleTheme] = useTheme(initialTheme);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signOutBusy, setSignOutBusy] = useState(false);

  function confirmSignOut() {
    setSignOutBusy(true);
    window.location.assign('/logout');
  }

  const matches = useMatches();
  const tenantMatch = matches.find((m) =>
    m.routeId === '/_authed/console/$tenantSlug' ||
    m.routeId.startsWith('/_authed/console/$tenantSlug/'),
  );
  const agentMatch = matches.find(
    (m) => m.routeId === '/_authed/console/$tenantSlug/$agentSlug',
  );
  const activeTenantSlug =
    (tenantMatch?.params as { tenantSlug?: string } | undefined)?.tenantSlug ?? null;
  const activeAgentSlug =
    (agentMatch?.params as { agentSlug?: string } | undefined)?.agentSlug ?? null;

  return (
    <div
      data-theme="twai-amber"
      className={`${theme === 'dark' ? 'dark' : ''} min-h-screen grid grid-cols-[248px_1fr] bg-background text-foreground`}
    >
      <Sidebar
        tenants={tenants}
        activeTenantSlug={activeTenantSlug}
        activeAgentSlug={activeAgentSlug}
        operator={operator}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSignOut={() => setSignOutOpen(true)}
      />
      <div className="flex min-w-0 min-h-screen flex-col">
        <SystemBanner message={banner} />
        <Outlet />
      </div>

      <ConfirmDialog
        open={signOutOpen}
        onOpenChange={setSignOutOpen}
        destructive={false}
        title={m.console_signout_title()}
        body={m.console_signout_body()}
        confirmLabel={m.console_signout_confirm()}
        busy={signOutBusy}
        onConfirm={confirmSignOut}
      />
    </div>
  );
}
