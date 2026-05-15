import { describe, expect, it, vi } from 'vitest';

import { readSession } from '../session.server';

vi.mock('@tanstack/react-start/server', () => ({
  getCookie: vi.fn(),
  setCookie: vi.fn(),
  deleteCookie: vi.fn(),
}));

describe('readSession', () => {
  it('returns null when the cookie is missing', async () => {
    const { getCookie } = await import('@tanstack/react-start/server');
    vi.mocked(getCookie).mockReturnValue(undefined);
    expect(readSession()).toBeNull();
  });

  it('returns null when the cookie payload is malformed', async () => {
    const { getCookie } = await import('@tanstack/react-start/server');
    vi.mocked(getCookie).mockReturnValue('not-json');
    expect(readSession()).toBeNull();
  });

  it('returns null when email is missing from the payload', async () => {
    const { getCookie } = await import('@tanstack/react-start/server');
    vi.mocked(getCookie).mockReturnValue(encodeURIComponent('{}'));
    expect(readSession()).toBeNull();
  });

  it('decodes a valid session payload', async () => {
    const { getCookie } = await import('@tanstack/react-start/server');
    vi.mocked(getCookie).mockReturnValue(
      encodeURIComponent(JSON.stringify({ email: 'op@example.com' })),
    );
    expect(readSession()).toEqual({ email: 'op@example.com' });
  });
});
