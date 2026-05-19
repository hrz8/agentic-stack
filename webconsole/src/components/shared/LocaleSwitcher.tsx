import { ChevronDownIcon } from 'lucide-react';
import { useTransition } from 'react';

import { Button } from '#/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu';
import { Route as RootRoute } from '#/routes/__root';
import { type Locale, LOCALE_NAMES, locales } from '#/shared/i18n/locale';
import { setLocaleServerFn } from '#/shared/i18n/set-locale';

export function LocaleSwitcher() {
  const { locale: currentLocale } = RootRoute.useRouteContext();
  const [pending, startTransition] = useTransition();

  function selectLocale(next: string) {
    if (next === currentLocale || pending) {return;}
    startTransition(async () => {
      await setLocaleServerFn({ data: next as Locale });
      window.location.reload();
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          aria-label={`Language: ${LOCALE_NAMES[currentLocale]}`}
        >
          {LOCALE_NAMES[currentLocale]}
          <ChevronDownIcon aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuRadioGroup
          value={currentLocale}
          onValueChange={selectLocale}
        >
          {locales.map((loc: Locale) => (
            <DropdownMenuRadioItem key={loc} value={loc}>
              {LOCALE_NAMES[loc]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
