import type { ErrorCode } from './error-codes';
import { ERROR_CODE } from './error-codes';

export type AppErrorOptions = {
  cause?: unknown;
  requestId?: string;
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly httpStatus: number;
  requestId?: string;

  constructor(
    code: ErrorCode,
    message: string,
    httpStatus = 500,
    options: AppErrorOptions = {},
  ) {
    super(message, options.cause != null ? { cause: options.cause } : undefined);
    this.name = 'AppError';
    this.code = code;
    this.httpStatus = httpStatus;
    if (options.requestId != null) {
      this.requestId = options.requestId;
    }
  }

  toJSON(): AppErrorWire {
    return {
      name: 'AppError',
      code: this.code,
      message: this.message,
      httpStatus: this.httpStatus,
      ...(this.requestId != null ? { requestId: this.requestId } : {}),
    };
  }
}

export type AppErrorWire = {
  name: 'AppError';
  code: ErrorCode;
  message: string;
  httpStatus: number;
  requestId?: string;
};

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

export function isAppErrorWire(value: unknown): value is AppErrorWire {
  if (value == null || typeof value !== 'object') {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    record['name'] === 'AppError'
    && typeof record['code'] === 'string'
    && typeof record['message'] === 'string'
    && typeof record['httpStatus'] === 'number'
  );
}

export function unknownAppError(requestId?: string): AppError {
  return new AppError(
    ERROR_CODE.UNKNOWN,
    'Server error',
    500,
    requestId != null ? { requestId } : {},
  );
}
