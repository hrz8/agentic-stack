import { Link } from '@tanstack/react-router';

import { Logo } from '#/components/Logo';
import { Button } from '#/components/ui/button';

const navItems = [
  { to: '/', label: 'Index' },
  { to: '/home', label: 'Home' },
  { to: '/playground', label: 'Playground' },
  { to: '/about-us', label: 'About Us' },
  { to: '/login', label: 'Login' },
] as const;

export function Navbar() {
  return (
    <header className="border-b border-border bg-card">
      <nav className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3">
        <Link to="/" className="flex items-center" aria-label="TWAI Webconsole">
          <Logo />
        </Link>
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
                  {item.label}
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
