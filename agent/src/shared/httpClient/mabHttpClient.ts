import type { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';

import { AxiosError } from 'axios';

import { acquireOAuthToken } from '../../domains/mab/auth/oauth.js';
import { getAgentConfig } from '../config/index.js';
import { AppError, ERROR_CODE, HTTP_STATUS } from '../errors.js';
import { createApiClient, wrapAxiosError } from './httpClient.js';

const mabConfig = getAgentConfig('mab/booking');

export type MabRequestOptions = {
  /** Path-level session token (booking flow only). Sent as `session-token` header. */
  sessionToken?: string;
  /** Extra headers to merge into the request. */
  headers?: Record<string, string>;
};

export type MabDomain = 'booking' | 'checkin';

const clients: Partial<Record<MabDomain, AxiosInstance>> = {};

// MAB DSP APIs are slower than public open APIs; extend the shared default.
const MAB_TIMEOUT_MS = 30_000;

function baseUrlFor(domain: MabDomain): string {
  const url = domain === 'booking'
    ? mabConfig.MAB_BOOKING_BASE_URL
    : mabConfig.MAB_CHECKIN_BASE_URL;
  if (!url) {
    throw new AppError(
      ERROR_CODE.MAB_CONFIG_MISSING,
      `MAB ${domain} base URL is not configured`,
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
    );
  }
  return url;
}

function apiVersionFor(domain: MabDomain): string {
  return domain === 'booking'
    ? mabConfig.MAB_BOOKING_API_VERSION
    : mabConfig.MAB_CHECKIN_API_VERSION;
}

function errorCodeFor(domain: MabDomain) {
  return domain === 'booking'
    ? ERROR_CODE.MAB_BOOKING_API_FAILED
    : ERROR_CODE.MAB_CHECKIN_API_FAILED;
}

function getClient(domain: MabDomain): AxiosInstance {
  const existing = clients[domain];
  if (existing) {
    return existing;
  }
  const client = createApiClient({
    baseURL: baseUrlFor(domain),
    timeoutMs: MAB_TIMEOUT_MS,
  });
  clients[domain] = client;
  return client;
}

// Truncated JSON.stringify that won't throw on circulars / BigInt etc.
// PII-bearing fields (passport, name) flow through this on every DSP
// write; for prod we should add field redaction. For dev/sandbox the
// log lives in CloudWatch which is access-controlled.
function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function truncate(s: string, max = 1000): string {
  return s.length > max ? `${s.slice(0, max)}…(${s.length} chars total)` : s;
}

// MAB DSP returns a structured `{ errors: [{ code, message, debug, details }] }`
// envelope on failures. The top-level `message` is often generic ("Missing
// body field.", "Invalid body field.") so we also extract the deeper
// debug.cause.message and details.fields, which name the actual offender.
// Without this, the agent gets vague errors and burns turns guessing.
type MabApiError = {
  message?: string;
  debug?: Array<{ cause?: { message?: string; path?: string } }>;
  details?: { fields?: Array<string | Record<string, string>> };
};

function summariseMabApiError(err: MabApiError): string | undefined {
  const base = err.message;
  const cause = err.debug?.[0]?.cause?.message;
  const fields = err.details?.fields
    ?.map(f => (typeof f === 'string' ? f : Object.keys(f).join(',')))
    .join(', ');
  // Prefer the deeper cause when present — it's the OpenAPI-validator
  // message that names the field. Fall back to the top-level message,
  // optionally suffixed with field names from `details.fields`.
  if (cause) {
    return base ? `${base} ${cause}` : cause;
  }
  if (base && fields) {
    return `${base} [${fields}]`;
  }
  return base;
}

function wrapMabError(domain: MabDomain, context: string, err: unknown): AppError {
  if (err instanceof AppError) {
    return err;
  }
  if (err instanceof AxiosError) {
    const body = err.response?.data;
    console.error(
      `[mab][${domain}] ${context} failed: status=${err.response?.status} body=${truncate(safeStringify(body))}`,
    );
    const firstApiError = typeof body === 'object' && body !== null
      ? (body as { errors?: MabApiError[] }).errors?.[0]
      : undefined;
    const apiMessage = firstApiError ? summariseMabApiError(firstApiError) : undefined;
    if (apiMessage) {
      const status = err.response?.status;
      return new AppError(
        errorCodeFor(domain),
        `${context}: ${apiMessage}${status ? ` (HTTP ${status})` : ''}`,
        HTTP_STATUS.BAD_GATEWAY,
      );
    }
  }
  return wrapAxiosError(err, context, errorCodeFor(domain));
}

export async function mabRequest<T>(
  domain: MabDomain,
  config: AxiosRequestConfig & { context: string },
  options: MabRequestOptions = {},
): Promise<AxiosResponse<T>> {
  const { context, ...axiosConfig } = config;
  const apiVersion = apiVersionFor(domain);
  const token = await acquireOAuthToken(apiVersion);

  const headers: Record<string, string> = {
    'Api-Token': token,
    'Api-Version': apiVersion,
    ...(mabConfig.MAB_APIM_SUBSCRIPTION_KEY
      ? { 'Ocp-Apim-Subscription-Key': mabConfig.MAB_APIM_SUBSCRIPTION_KEY }
      : {}),
    ...(options.sessionToken ? { 'session-token': options.sessionToken } : {}),
    ...options.headers,
  };

  // Log outgoing request — captures the body the agent constructed, which
  // is critical when DSP rejects with vague messages like "Missing body
  // field". Method + URL identify the call; body shows what was sent.
  console.info(
    `[mab][${domain}] ${context} → ${(axiosConfig.method ?? 'GET').toUpperCase()} ${axiosConfig.url}${
      axiosConfig.data !== undefined ? ` body=${truncate(safeStringify(axiosConfig.data))}` : ''
    }`,
  );

  try {
    const client = getClient(domain);
    return await client.request<T>({
      ...axiosConfig,
      headers: {
        ...headers,
        ...(axiosConfig.headers as Record<string, string> | undefined),
      },
    });
  } catch (err) {
    throw wrapMabError(domain, context, err);
  }
}
