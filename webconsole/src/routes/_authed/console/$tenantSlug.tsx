import { createFileRoute, notFound, Outlet } from '@tanstack/react-router';

import { getTenantServerFn } from '#/server/tenants/server-fns';

export const Route = createFileRoute('/_authed/console/$tenantSlug')({
  loader: async ({ params }) => {
    const tenant = await getTenantServerFn({ data: { slug: params.tenantSlug } });
    if (!tenant) {
      throw notFound();
    }
    return { tenant };
  },
  component: TenantLayout,
});

function TenantLayout() {
  return <Outlet />;
}
