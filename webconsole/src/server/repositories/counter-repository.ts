/**
 * Counter — minimal stand-in entity for the demo on `/playground`. 
 * Service-layer code (and TanStack Start server functions) call
 * this interface only, never the concrete implementation directly.
 */
export type CounterRepository = {
  /** Returns the current count for `id`, or 0 if the row doesn't exist. */
  get(id: string): Promise<number>;
  /** Atomically adds `delta` to the counter and returns the new value. */
  bump(id: string, delta: number): Promise<number>;
};
