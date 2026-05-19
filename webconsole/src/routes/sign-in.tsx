import { createFileRoute, Outlet } from '@tanstack/react-router';

// Thin layout. The actual sign-in form lives at `sign-in/index.tsx`; the
// post-redirect verification animation lives at `sign-in/callback.tsx`.
export const Route = createFileRoute('/sign-in')({
  staticData: { layout: 'full-bleed' },
  component: SignInLayout,
});

function SignInLayout() {
  return <Outlet />;
}
