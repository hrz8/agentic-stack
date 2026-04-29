import type { AxiosInstance, InternalAxiosRequestConfig } from 'axios';

import { AxiosError } from 'axios';
import { describe, expect, it } from 'vitest';

import { AppError, ERROR_CODE, HTTP_STATUS } from '../../errors.js';
import { createApiClient, formatAxiosError, wrapAxiosError } from '../httpClient.js';

// Issues a real request through the client, but stops it at the adapter
// boundary and returns the resolved config — that's what axios is about
// to send. More robust than poking `defaults.headers`, since axios v1's
// AxiosHeaders moves things between `.common` and per-method buckets.
async function captureRequestConfig(client: AxiosInstance): Promise<InternalAxiosRequestConfig> {
  let captured: InternalAxiosRequestConfig | undefined;
  client.defaults.adapter = async (config) => {
    captured = config;
    return {
      data: null,
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
      request: {},
    };
  };
  await client.request({ url: '/_test', method: 'GET' });
  if (!captured) {
    throw new Error('adapter was not invoked');
  }
  return captured;
}

describe('createApiClient', () => {
  it('uses a 10s timeout by default', async () => {
    const client = createApiClient();
    const config = await captureRequestConfig(client);
    expect(config.timeout).toBe(10_000);
  });

  it('honours an explicit baseURL', async () => {
    const client = createApiClient({ baseURL: 'https://example.com/v1' });
    expect(client.defaults.baseURL).toBe('https://example.com/v1');
    const config = await captureRequestConfig(client);
    expect(config.baseURL).toBe('https://example.com/v1');
  });

  it('omits baseURL when not provided', () => {
    const client = createApiClient();
    expect(client.defaults.baseURL ?? '').toBe('');
  });

  it('applies a custom timeout', async () => {
    const client = createApiClient({ timeoutMs: 1234 });
    const config = await captureRequestConfig(client);
    expect(config.timeout).toBe(1234);
  });

  it('sends `Accept: application/json` by default', async () => {
    const client = createApiClient();
    const config = await captureRequestConfig(client);
    expect(config.headers.get('Accept')).toBe('application/json');
  });

  it('merges extra headers on top of defaults', async () => {
    const client = createApiClient({ headers: { 'X-Foo': 'bar' } });
    const config = await captureRequestConfig(client);
    expect(config.headers.get('X-Foo')).toBe('bar');
    expect(config.headers.get('Accept')).toBe('application/json');
  });

  it('lets caller-provided Accept override the default', async () => {
    const client = createApiClient({ headers: { Accept: 'text/plain' } });
    const config = await captureRequestConfig(client);
    expect(config.headers.get('Accept')).toBe('text/plain');
  });
});

describe('formatAxiosError', () => {
  function makeAxiosError(opts: {
    code?: string;
    message?: string;
    status?: number;
    statusText?: string;
  }): AxiosError {
    const err = new AxiosError(opts.message ?? 'fail');
    err.code = opts.code;
    if (opts.status) {
      err.response = {
        status: opts.status,
        statusText: opts.statusText ?? '',
        headers: {},
        config: {} as never,
        data: null,
      };
    }
    return err;
  }

  it('formats responses with status + statusText', () => {
    const err = makeAxiosError({ status: 404, statusText: 'Not Found' });
    expect(formatAxiosError(err, 'Fetch user')).toBe('Fetch user: HTTP 404 Not Found');
  });

  it('formats responses with status but no statusText', () => {
    const err = makeAxiosError({ status: 500 });
    expect(formatAxiosError(err, 'Update')).toBe('Update: HTTP 500');
  });

  it('special-cases ECONNABORTED', () => {
    const err = makeAxiosError({ code: 'ECONNABORTED' });
    expect(formatAxiosError(err, 'Slow call')).toBe('Slow call: request timed out');
  });

  it('special-cases ERR_NETWORK', () => {
    const err = makeAxiosError({ code: 'ERR_NETWORK' });
    expect(formatAxiosError(err, 'DNS down')).toBe('DNS down: network error');
  });

  it('falls back to err.message for AxiosError without status or known code', () => {
    const err = makeAxiosError({ message: 'something else' });
    expect(formatAxiosError(err, 'Misc')).toBe('Misc: something else');
  });

  it('handles non-Axios Error instances', () => {
    expect(formatAxiosError(new Error('boom'), 'Wrap')).toBe('Wrap: boom');
  });

  it('handles non-Error throwables', () => {
    expect(formatAxiosError('plain string', 'Stringly')).toBe('Stringly: plain string');
    expect(formatAxiosError(42, 'Numeric')).toBe('Numeric: 42');
  });
});

describe('wrapAxiosError', () => {
  it('returns AppError instances unchanged', () => {
    const original = new AppError(ERROR_CODE.NOT_FOUND, 'gone', HTTP_STATUS.NOT_FOUND);
    expect(wrapAxiosError(original, 'ignored', ERROR_CODE.WEATHER_FORECAST_FETCH_FAILED)).toBe(original);
  });

  it('wraps a non-AppError into an AppError with the supplied code + BAD_GATEWAY', () => {
    const wrapped = wrapAxiosError(new Error('upstream'), 'Fetch', ERROR_CODE.WEATHER_FORECAST_FETCH_FAILED);
    expect(wrapped).toBeInstanceOf(AppError);
    expect(wrapped.code).toBe(ERROR_CODE.WEATHER_FORECAST_FETCH_FAILED);
    expect(wrapped.statusCode).toBe(HTTP_STATUS.BAD_GATEWAY);
    expect(wrapped.message).toBe('Fetch: upstream');
  });

  it('uses formatAxiosError for the message body', () => {
    const err = new AxiosError('fail');
    err.code = 'ECONNABORTED';
    const wrapped = wrapAxiosError(err, 'Geocode', ERROR_CODE.WEATHER_GEOCODING_FETCH_FAILED);
    expect(wrapped.message).toBe('Geocode: request timed out');
  });
});
