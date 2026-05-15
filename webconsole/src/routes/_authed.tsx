import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';

import { getSessionServerFn } from '#/server/session';

export const Route = createFileRoute('/_authed')({
  beforeLoad: async () => {
    const session = await getSessionServerFn();
    if (!session) {
      throw redirect({ to: '/login' });
    }
    return { session };
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  return <Outlet />;
}
