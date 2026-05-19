import { useDebounceFn } from '@reactuses/core';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseDebouncedDeltaSyncOptions {
  /** The authoritative initial value (from a loader). */
  initial: number;
  /**
   * Send the accumulated delta to the server. Returns the new
   * authoritative value. Errors roll the local delta back.
   */
  sync: (delta: number) => Promise<number>;
  /** Idle window before flushing accumulated bumps. Defaults to 400 ms. */
  debounceMs?: number;
}

export interface UseDebouncedDeltaSyncResult {
  /** What the UI displays — updates instantly on `bump`. */
  value: number;
  /** Accumulate an additive change. Schedules a flush. */
  bump: (delta: number) => void;
  /** `true` while local state is ahead of the server. */
  syncing: boolean;
  /** Last sync error (cleared on next bump). Render via ErrorAlert. */
  error: unknown;
}

/**
 * Optimistic numeric counter with debounced server sync.
 *
 * Pattern:
 *   - Click bumps local state instantly.
 *   - Bumps accumulate into a delta vs. last-confirmed-server value.
 *   - After `debounceMs` of idle, the delta is flushed in one call.
 *   - If a flush is in flight, additional clicks accumulate; a follow-up
 *     flush is scheduled when the in-flight one returns and locals
 *     have diverged from the new server value.
 *   - On error the failed delta is rolled back; any clicks that
 *     happened *during* the failed flight are preserved (they re-flush).
 *     The error is exposed via `error` so the caller can surface it.
 *
 * Used by `/playground` against `playgroundService.bumpCount`. Reusable
 * for any "tap-tap-tap" optimistic numeric flow.
 */
export function useDebouncedDeltaSync({
  initial,
  sync,
  debounceMs = 400,
}: UseDebouncedDeltaSyncOptions): UseDebouncedDeltaSyncResult {
  // displayed = what the UI sees.
  const [displayed, setDisplayed] = useState(initial);
  // displayedRef mirrors `displayed` for synchronous reads inside flush().
  const displayedRef = useRef(initial);
  // serverRef = last authoritative value confirmed by the server.
  const serverRef = useRef(initial);
  // inFlight ref prevents overlapping requests so responses can't arrive
  // out of order.
  const inFlight = useRef(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<unknown>(null);

  // Ref dance: `flush` needs to call `run`, but `run` is returned by
  // `useDebounceFn(flush, …)` — a circular dep. We resolve it by indirecting
  // through a ref that's reassigned after `useDebounceFn` runs each render.
  const runRef = useRef<() => void>(() => {});

  const flush = useCallback(async () => {
    if (inFlight.current) {
      return;
    }
    const delta = displayedRef.current - serverRef.current;
    if (delta === 0) {
      return;
    }
    inFlight.current = true;
    setSyncing(true);
    try {
      const next = await sync(delta);
      serverRef.current = next;
      setError(null);
      if (displayedRef.current !== next) {
        // Locals moved during the flight; schedule another flush.
        runRef.current();
      }
    } catch (err) {
      // Roll back the delta we tried to send. Any clicks made *during*
      // the flight stay intact — they will be sent on the next flush.
      displayedRef.current -= delta;
      setDisplayed(displayedRef.current);
      setError(err);
    } finally {
      inFlight.current = false;
      setSyncing(displayedRef.current !== serverRef.current);
    }
  }, [sync]);

  const { run, cancel } = useDebounceFn(flush, debounceMs);
  runRef.current = run;

  // Cancel pending flush on unmount only. Reading `cancel` via a ref avoids
  // re-cancelling whenever its identity changes mid-mount.
  const cancelRef = useRef(cancel);
  cancelRef.current = cancel;
  useEffect(() => () => cancelRef.current(), []);

  const bump = useCallback(
    (delta: number) => {
      displayedRef.current += delta;
      setDisplayed(displayedRef.current);
      setSyncing(true);
      setError(null);
      runRef.current();
    },
    [],
  );

  return { value: displayed, bump, syncing, error };
}
