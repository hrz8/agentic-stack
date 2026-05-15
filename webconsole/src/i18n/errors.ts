import { m } from '../paraglide/messages.js';
import { ERROR_CODES, type ErrorCode } from './error-codes';

const MESSAGES: Record<ErrorCode, () => string> = {
  [ERROR_CODES.loginInvalidCredentials]: () => m.login_error_invalid_credentials(),
};

export function translateError(code: string): string {
  return (MESSAGES as Record<string, () => string>)[code]?.() ?? code;
}
