import { describe, expect, it } from 'vitest';

import {
  MAX_SLUG_LENGTH,
  maxBucketNameLength,
  MIN_SLUG_LENGTH,
  RESERVED_SLUGS,
  validateSlug,
} from '../slug';

describe('validateSlug', () => {
  it('accepts canonical slugs', () => {
    for (const slug of ['mab', 'booking', 'support-eu', 'a1', 'harbor-hospitality']) {
      expect(validateSlug(slug)).toEqual({ ok: true });
    }
  });

  it('rejects too-short input', () => {
    const r = validateSlug('a');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe('too_short');
    }
  });

  it('rejects too-long input', () => {
    const r = validateSlug('a'.repeat(MAX_SLUG_LENGTH + 1));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe('too_long');
    }
  });

  it('rejects leading hyphen', () => {
    const r = validateSlug('-foo');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe('leading_hyphen');
    }
  });

  it('rejects trailing hyphen', () => {
    const r = validateSlug('foo-');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe('trailing_hyphen');
    }
  });

  it('rejects leading digit', () => {
    const r = validateSlug('1ab');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe('leading_digit');
    }
  });

  it('rejects double hyphens', () => {
    const r = validateSlug('foo--bar');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe('double_hyphen');
    }
  });

  it('rejects uppercase, underscores, and other characters', () => {
    for (const slug of ['Foo', 'foo_bar', 'foo bar', 'foo.bar', 'foo/bar']) {
      const r = validateSlug(slug);
      expect(r.ok).toBe(false);
    }
  });

  it('rejects reserved slugs', () => {
    for (const reserved of RESERVED_SLUGS) {
      const r = validateSlug(reserved);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.reason).toBe('reserved');
      }
    }
  });

  it('accepts boundary lengths', () => {
    expect(validateSlug('a'.repeat(MIN_SLUG_LENGTH))).toEqual({ ok: true });
    expect(validateSlug('a'.repeat(MAX_SLUG_LENGTH))).toEqual({ ok: true });
  });
});

describe('RESERVED_SLUGS', () => {
  it('contains words mandated by PRD-02', () => {
    for (const required of [
      'shared', 'auth', 'login', 'logout', 'callback', 'register',
      'api', 'health', 'admin', 'aws', 'amazon', 'bedrock', 'platform',
      'internal', 'system', 'default',
    ]) {
      expect(RESERVED_SLUGS.has(required)).toBe(true);
    }
  });

  it('contains route-collision additions', () => {
    for (const required of ['tenants', 'agents', 'documents', 'members', 'audit-log']) {
      expect(RESERVED_SLUGS.has(required)).toBe(true);
    }
  });

  it('does not include unreachable leading-underscore entries', () => {
    expect(RESERVED_SLUGS.has('_platform')).toBe(false);
    expect(RESERVED_SLUGS.has('_global')).toBe(false);
  });
});

describe('bucket-name budget', () => {
  it('fits in 63 chars at worst case', () => {
    expect(maxBucketNameLength()).toBeLessThanOrEqual(63);
  });
});
