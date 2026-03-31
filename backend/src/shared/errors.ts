export const HTTP_STATUS = {
  OK: 200,
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
  INTERNAL_SERVER_ERROR: 500,
  BAD_GATEWAY: 502,
} as const;

export const ERROR_CODE = {
  // General
  NOT_FOUND: 'TWAI_001',
  INTERNAL_SERVER_ERROR: 'TWAI_002',
  VALIDATION_ERROR: 'TWAI_007',
} as const;

export type ErrorCode = typeof ERROR_CODE[keyof typeof ERROR_CODE];
export type HttpStatus = typeof HTTP_STATUS[keyof typeof HTTP_STATUS];

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: HttpStatus;

  constructor(code: ErrorCode, message: string, statusCode: HttpStatus = HTTP_STATUS.INTERNAL_SERVER_ERROR) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
  }
}
