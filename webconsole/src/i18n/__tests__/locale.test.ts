import { describe, expect, it } from 'vitest';

import { directionFor, LOCALE_NAMES, locales } from '../locale';

describe('locale', () => {
  it('exposes the three configured locales', () => {
    expect(locales).toEqual(['en-GB', 'id-ID', 'ms-MY']);
  });

  it('returns ltr for every locale (no RTL locales configured yet)', () => {
    for (const locale of locales) {
      expect(directionFor(locale)).toBe('ltr');
    }
  });

  it('has a display name for every locale', () => {
    for (const locale of locales) {
      expect(LOCALE_NAMES[locale]).toBeTruthy();
    }
  });
});
