import { PublicError } from './errors';

export function safe<TArgs extends unknown[], TResult>(
  tag: string,
  fn: (...args: TArgs) => Promise<TResult>,
): (...args: TArgs) => Promise<TResult> {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (err) {
      console.error(`[${tag}]`, err);
      if (err instanceof PublicError) {
        throw err;
      }
      // eslint-disable-next-line preserve-caught-error -- the original error is logged via console.error above; we deliberately do NOT attach it as `cause` because TanStack Start may serialize the cause chain back to the client, which would defeat the whole point of this wrapper.
      throw new Error('Server error');
    }
  };
}
