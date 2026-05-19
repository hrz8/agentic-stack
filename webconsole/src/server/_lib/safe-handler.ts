import { randomUUID } from 'node:crypto';

import { isAppError, unknownAppError } from '#/shared/errors/app-error';

import { reportError } from './reporter';
import { runWithRequestContext } from './request-context';

/**
 * Wrap a server-fn handler so every invocation:
 *   1. has a stable requestId bound in AsyncLocalStorage,
 *   2. logs ALL exceptions through the pluggable error reporter,
 *   3. only ever surfaces AppError to the client — unknown errors are scrubbed
 *      to AppError(UNKNOWN, 500) so stack traces and message text never leak.
 *
 * `tag` identifies the call site in logs (e.g. 'tenants.list').
 *
 * Note: AppError that bubbles up gets its requestId stamped here if missing,
 * so nested service-layer throws don't need to thread requestId by hand.
 */
export function safe<TArgs extends unknown[], TResult>(
  tag: string,
  fn: (...args: TArgs) => Promise<TResult>,
): (...args: TArgs) => Promise<TResult> {
  return async (...args) => {
    const requestId = randomUUID();
    return runWithRequestContext({ requestId, tag }, async () => {
      try {
        return await fn(...args);
      } catch (err) {
        reportError({ tag, requestId, error: err });
        if (isAppError(err)) {
          if (err.requestId == null) {
            err.requestId = requestId;
          }
          throw err;
        }
        // Deliberately drop `cause` and stack from what we throw — TanStack
        // Start serialises thrown errors back to the client, and we never
        // want unexpected internals on the wire. The original was logged
        // above via `reportError`.
        throw unknownAppError(requestId);
      }
    });
  };
}
