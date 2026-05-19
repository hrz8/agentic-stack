import { createFileRoute, Outlet } from '@tanstack/react-router';

import { requireSessionServerFn } from '#/server/auth/server-fns';

export const Route = createFileRoute('/_authed')({
  beforeLoad: async ({ location }) => {
    const session = await requireSessionServerFn({
      data: { pathname: location.pathname },
    });
    return { session };
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  return <Outlet />;
}
