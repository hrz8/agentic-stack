import { m } from '../../paraglide/messages.js';
import { ERROR_CODE, type ErrorCode, isErrorCode } from '../errors/error-codes';

const MESSAGES: Record<ErrorCode, () => string> = {
  [ERROR_CODE.UNKNOWN]: () => m.error_TWWC_001(),
  [ERROR_CODE.VALIDATION]: () => m.error_TWWC_002(),
  [ERROR_CODE.UNAUTHENTICATED]: () => m.error_TWWC_003(),
  [ERROR_CODE.FORBIDDEN]: () => m.error_TWWC_004(),
  [ERROR_CODE.NOT_FOUND]: () => m.error_TWWC_005(),

  [ERROR_CODE.LOGIN_INVALID_CREDENTIALS]: () => m.error_TWWC_101(),
  [ERROR_CODE.OAUTH_PROVIDER_ERROR]: () => m.error_TWWC_102(),
  [ERROR_CODE.OAUTH_MISSING_PARAMS]: () => m.error_TWWC_103(),
  [ERROR_CODE.OAUTH_STATE_MISMATCH]: () => m.error_TWWC_104(),
  [ERROR_CODE.OAUTH_TOKEN_INVALID]: () => m.error_TWWC_105(),

  [ERROR_CODE.USER_NOT_FOUND]: () => m.error_TWWC_150(),
  [ERROR_CODE.USER_EMAIL_TAKEN]: () => m.error_TWWC_151(),
  [ERROR_CODE.USER_IDENTITY_LINKED]: () => m.error_TWWC_152(),

  [ERROR_CODE.TENANT_NOT_FOUND]: () => m.error_TWWC_201(),
  [ERROR_CODE.TENANT_DUPLICATE]: () => m.error_TWWC_202(),
  [ERROR_CODE.TENANT_LAST_ADMIN]: () => m.error_TWWC_203(),
  [ERROR_CODE.AGENT_NOT_FOUND]: () => m.error_TWWC_204(),
  [ERROR_CODE.AGENT_DUPLICATE]: () => m.error_TWWC_205(),

  [ERROR_CODE.AUDIT_TENANT_NOT_FOUND]: () => m.error_TWWC_301(),
};

export function translateError(code: ErrorCode): string {
  return MESSAGES[code]();
}

export type ErrorInfo = {
  code: ErrorCode;
  message: string;
  requestId?: string;
  httpStatus?: number;
};

export function extractErrorInfo(thrown: unknown): ErrorInfo {
  if (thrown != null && typeof thrown === 'object') {
    const record = thrown as Record<string, unknown>;
    const code = record['code'];
    if (isErrorCode(code)) {
      const requestId
        = typeof record['requestId'] === 'string' ? record['requestId'] : undefined;
      const httpStatus
        = typeof record['httpStatus'] === 'number' ? record['httpStatus'] : undefined;
      return {
        code,
        message: translateError(code),
        ...(requestId != null ? { requestId } : {}),
        ...(httpStatus != null ? { httpStatus } : {}),
      };
    }
  }
  return {
    code: ERROR_CODE.UNKNOWN,
    message: translateError(ERROR_CODE.UNKNOWN),
  };
}
