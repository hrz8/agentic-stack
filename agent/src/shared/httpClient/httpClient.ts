import type { AxiosInstance } from 'axios';

import type { ErrorCode } from '../errors.js';

import axios, { AxiosError } from 'axios';

import { AppError, HTTP_STATUS } from '../errors.js';

// Shared HTTP building blocks. Every outbound API call in this codebase
// should go through an axios instance created by `createApiClient` so we
// have one place to adjust defaults (timeout, Accept header, interceptors).
//
// Domain-specific concerns (auth, per-request headers, body-level error
// extraction) live in the domain's own client module — they build on top of
// this factory rather than calling `axios.create` directly.

export type CreateApiClientOptions = {
  baseURL?: string;
  /** Request timeout in milliseconds. Default 10s. */
  timeoutMs?: number;
  /** Extra headers merged on top of the defaults. */
  headers?: Record<string, string>;
};

const DEFAULT_TIMEOUT_MS = 10_000;

export function createApiClient(options: CreateApiClientOptions = {}): AxiosInstance {
  return axios.create({
    ...(options.baseURL ? { baseURL: options.baseURL } : {}),
    timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    headers: {
      Accept: 'application/json',
      ...options.headers,
    },
  });
}

export function formatAxiosError(err: unknown, context: string): string {
  if (err instanceof AxiosError) {
    const status = err.response?.status;
    if (status) {
      const statusText = err.response?.statusText;
      return `${context}: HTTP ${status}${statusText ? ` ${statusText}` : ''}`;
    }
    if (err.code === 'ECONNABORTED') {
      return `${context}: request timed out`;
    }
    if (err.code === 'ERR_NETWORK') {
      return `${context}: network error`;
    }
    return `${context}: ${err.message}`;
  }
  return `${context}: ${err instanceof Error ? err.message : String(err)}`;
}

export function wrapAxiosError(
  err: unknown,
  context: string,
  errorCode: ErrorCode,
): AppError {
  if (err instanceof AppError) {
    return err;
  }
  return new AppError(errorCode, formatAxiosError(err, context), HTTP_STATUS.BAD_GATEWAY);
}
