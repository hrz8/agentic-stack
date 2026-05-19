import type { Session } from '#/modules/auth/types';
import { AppError } from '#/shared/errors/app-error';
import { ERROR_CODE } from '#/shared/errors/error-codes';

export async function requireSession(): Promise<Session> {
  const { readSession } = await import('./read-session.server');
  const session = await readSession();
  if (!session) {
    throw new AppError(ERROR_CODE.UNAUTHENTICATED, 'Unauthenticated', 401);
  }
  return session;
}
