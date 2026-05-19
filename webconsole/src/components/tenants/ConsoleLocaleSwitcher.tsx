import { LanguagesIcon } from 'lucide-react';
import { useTransition } from 'react';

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

export function ConsoleLocaleSwitcher() {
  const { locale: currentLocale } = RootRoute.useRouteContext();
  const [pending, startTransition] = useTransition();

  function selectLocale(next: string) {
    if (next === currentLocale || pending) {
      return;
    }
    startTransition(async () => {
      await setLocaleServerFn({ data: next as Locale });
      window.location.reload();
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={pending}
          aria-label={`Language: ${LOCALE_NAMES[currentLocale]}`}
          title={LOCALE_NAMES[currentLocale]}
          className="grid shrink-0 place-items-start rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
        >
          <span className="grid h-[15.625px] place-items-center">
            <LanguagesIcon className="size-3.5" />
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" className="min-w-44">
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
