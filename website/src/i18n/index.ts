import { messages as enGB } from './en-gb.js';
import { messages as msMY } from './ms-my.js';
import type { Locale, MessageKey, Messages } from './types.js';
import { DEFAULT_LOCALE, LOCALE_LABELS, LOCALE_PATHS, LOCALES } from './types.js';

export type { Locale, MessageKey };
export { DEFAULT_LOCALE, LOCALE_LABELS, LOCALE_PATHS, LOCALES };

const dictionaries: Record<Locale, Messages> = {
  'en-GB': enGB,
  'ms-MY': msMY,
};

export function t(key: MessageKey, locale: Locale, vars?: Record<string, string | number>): string {
  const value = dictionaries[locale][key] ?? enGB[key];
  if (!vars) {
    return value;
  }
  return value.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

export function resolveLocale(currentLocale: string | undefined): Locale {
  if (isLocale(currentLocale)) {
    return currentLocale;
  }
  return DEFAULT_LOCALE;
}
