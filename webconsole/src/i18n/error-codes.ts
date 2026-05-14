export const ERROR_CODES = {
  loginInvalidCredentials: 'login.invalid_credentials',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export function isErrorCode(value: unknown): value is ErrorCode {
  if (typeof value !== 'string') {return false;}
  return (Object.values(ERROR_CODES) as string[]).includes(value);
}
