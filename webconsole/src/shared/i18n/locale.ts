import { baseLocale, isLocale, locales } from '../../paraglide/runtime.js';

export type Locale = (typeof locales)[number];

export { baseLocale, isLocale, locales };

const RTL_LOCALES = new Set<Locale>();

export function directionFor(locale: Locale): 'ltr' | 'rtl' {
  return RTL_LOCALES.has(locale) ? 'rtl' : 'ltr';
}

export const LOCALE_NAMES: Record<Locale, string> = {
  'en-GB': 'English (UK)',
  'id-ID': 'Bahasa Indonesia',
  'ms-MY': 'Bahasa Melayu',
};
