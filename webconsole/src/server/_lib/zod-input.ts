import type { ZodType } from 'zod';

import { AppError } from '#/shared/errors/app-error';
import { ERROR_CODE } from '#/shared/errors/error-codes';

export function zodInput<S extends ZodType>(
  schema: S,
): (raw: unknown) => S['_output'] {
  return (raw) => {
    const result = schema.safeParse(raw);
    if (!result.success) {
      console.error('[validation] zod issues:', result.error.issues);
      throw new AppError(ERROR_CODE.VALIDATION, 'Invalid input', 400);
    }
    return result.data;
  };
}
