export const ERROR_CODE = {
  // General
  UNKNOWN: 'TWWC_001',
  VALIDATION: 'TWWC_002',
  UNAUTHENTICATED: 'TWWC_003',
  FORBIDDEN: 'TWWC_004',
  NOT_FOUND: 'TWWC_005',

  // Auth
  LOGIN_INVALID_CREDENTIALS: 'TWWC_101',
  OAUTH_PROVIDER_ERROR: 'TWWC_102',
  OAUTH_MISSING_PARAMS: 'TWWC_103',
  OAUTH_STATE_MISMATCH: 'TWWC_104',
  OAUTH_TOKEN_INVALID: 'TWWC_105',

  // Users
  USER_NOT_FOUND: 'TWWC_150',
  USER_EMAIL_TAKEN: 'TWWC_151',
  USER_IDENTITY_LINKED: 'TWWC_152',

  // Tenants
  TENANT_NOT_FOUND: 'TWWC_201',
  TENANT_DUPLICATE: 'TWWC_202',
  TENANT_LAST_ADMIN: 'TWWC_203',
  AGENT_NOT_FOUND: 'TWWC_204',
  AGENT_DUPLICATE: 'TWWC_205',

  // Audit
  AUDIT_TENANT_NOT_FOUND: 'TWWC_301',
} as const;

export type ErrorCode = (typeof ERROR_CODE)[keyof typeof ERROR_CODE];

export function isErrorCode(value: unknown): value is ErrorCode {
  if (typeof value !== 'string') {
    return false;
  }
  return (Object.values(ERROR_CODE) as string[]).includes(value);
}
