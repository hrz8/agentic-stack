import { describe, expect, it } from 'vitest';

import { ThemeService } from '../service';

describe('ThemeService.parse', () => {
  const service = new ThemeService();

  it('returns dark when the cookie value is "dark"', () => {
    expect(service.parse('dark')).toBe('dark');
  });

  it('returns light for an explicit "light" cookie', () => {
    expect(service.parse('light')).toBe('light');
  });

  it('defaults to light for null/undefined (no cookie set)', () => {
    expect(service.parse(null)).toBe('light');
    expect(service.parse(undefined)).toBe('light');
  });

  it('defaults to light for unknown values', () => {
    expect(service.parse('cyberpunk')).toBe('light');
    expect(service.parse('')).toBe('light');
  });
});
