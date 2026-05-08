import { describe, expect, it } from 'vitest';

import { pascal } from '../pascal.js';

describe('pascal', () => {
  it('converts a single lowercase token to PascalCase', () => {
    expect(pascal('weather')).toBe('Weather');
  });

  it('joins multiple kebab segments and capitalizes each', () => {
    expect(pascal('mab-booking')).toBe('MabBooking');
  });

  it('preserves the casing of characters after the first in each segment', () => {
    expect(pascal('mab-API-version')).toBe('MabAPIVersion');
  });

  it('returns an empty string for an empty input', () => {
    expect(pascal('')).toBe('');
  });

  it('drops empty segments from leading/trailing/consecutive dashes', () => {
    expect(pascal('-mab-booking-')).toBe('MabBooking');
    expect(pascal('mab--booking')).toBe('MabBooking');
    expect(pascal('---')).toBe('');
  });

  it('passes already-PascalCase tokens through unchanged', () => {
    expect(pascal('Booking')).toBe('Booking');
  });

  it('does not split on non-dash separators (only kebab is honoured)', () => {
    expect(pascal('mab_booking')).toBe('Mab_booking');
    expect(pascal('mab booking')).toBe('Mab booking');
  });

  it('handles single-char segments', () => {
    expect(pascal('a-b-c')).toBe('ABC');
  });

  it('uppercases digit segments without crashing', () => {
    // Digit-led segments have no upper-case form so the first char passes through.
    expect(pascal('v1-api')).toBe('V1Api');
    expect(pascal('1-2-3')).toBe('123');
  });
});
