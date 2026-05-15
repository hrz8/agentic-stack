import { Link } from '@tanstack/react-router';

import { LocaleSwitcher } from '#/components/LocaleSwitcher';
import { Logo } from '#/components/Logo';
import { Button } from '#/components/ui/button';
import { m } from '#/paraglide/messages.js';

const navItems = [
  { to: '/', label: () => m.nav_index() },
  { to: '/home', label: () => m.nav_home() },
  { to: '/playground', label: () => m.nav_playground() },
  { to: '/dashboard', label: () => m.nav_dashboard() },
  { to: '/about-us', label: () => m.nav_about_us() },
  { to: '/login', label: () => m.nav_login() },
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
