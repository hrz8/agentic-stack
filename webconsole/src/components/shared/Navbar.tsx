import { Link } from '@tanstack/react-router';

import { LocaleSwitcher } from '#/components/shared/LocaleSwitcher';
import { Logo } from '#/components/shared/Logo';
import { Button } from '#/components/ui/button';
import { m } from '#/paraglide/messages.js';

// User-navigable routes only. `/login`, `/logout`, `/auth/callback` are
// SERVER-ONLY handlers (no `component` — they 302 to the auth provider)
// and must be reached via full-page navigation, not a TanStack <Link>.
const navItems = [
  { to: '/', label: () => m.nav_index() },
  { to: '/home', label: () => m.nav_home() },
  { to: '/playground', label: () => m.nav_playground() },
  { to: '/dashboard', label: () => m.nav_dashboard() },
  { to: '/console', label: () => m.nav_console() },
  { to: '/about-us', label: () => m.nav_about_us() },
  { to: '/sign-in', label: () => m.nav_sign_in() },
] as const;

export function Navbar() {
  return (
    <header className="border-b border-border bg-card">
      <nav className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3">
        <Link to="/" className="flex items-center" aria-label={m.app_brand()}>
          <Logo />
        </Link>
        <div className="flex items-center gap-3">
          <ul className="flex items-center gap-1">
            {navItems.map((item) => (
              <li key={item.to}>
                <Button asChild variant="ghost" size="sm">
                  <Link
                    to={item.to}
                    activeOptions={{ exact: true }}
                    activeProps={{ 'aria-current': 'page' }}
                    className="aria-[current=page]:bg-muted aria-[current=page]:text-foreground"
                  >
                    {item.label()}
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
          <div className="border-l border-border pl-3">
            <LocaleSwitcher />
          </div>
        </div>
      </nav>
    </header>
  );
}
