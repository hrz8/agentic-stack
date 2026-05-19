import { useCallback, useState } from 'react';

import type { Theme } from '#/modules/theme/types';
import { setThemeServerFn } from '#/server/theme/server-fns';

/**
 * Console theme state. SSR seeds the initial value from the cookie via
 * the route loader; the hook keeps it in component state and persists
 * toggles back through `setThemeServerFn` (fire-and-forget — UI is
 * authoritative for the current tab, the cookie is just durability).
 */
export function useTheme(initial: Theme): readonly [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(initial);

  const toggle = useCallback(() => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    void setThemeServerFn({ data: { theme: next } });
  }, [theme]);

  return [theme, toggle] as const;
}
