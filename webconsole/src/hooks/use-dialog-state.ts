import { useCallback, useState } from 'react';

/**
 * Discriminated-union dialog state machine.
 *
 * At most one dialog is open at a time, so a single `current` field
 * replaces N booleans. The `kind` discriminator carries any per-dialog
 * payload (e.g. `{ kind: 'revoke', member: Member }`).
 *
 * `busy` is a transient flag for the in-flight mutation tied to the
 * open dialog — kept here so individual dialog components don't each
 * own one.
 *
 * Usage:
 * ```ts
 * type Dialog =
 *   | { kind: 'register-agent' }
 *   | { kind: 'archive' }
 *   | { kind: 'revoke'; member: Member };
 *
 * const dialog = useDialogState<Dialog>();
 * dialog.open({ kind: 'revoke', member });
 * dialog.close();
 * <ConfirmDialog open={dialog.current?.kind === 'archive'} ... />
 * ```
 */
export interface UseDialogStateResult<D extends { kind: string }> {
  current: D | null;
  busy: boolean;
  open: (dialog: D) => void;
  close: () => void;
  setBusy: (busy: boolean) => void;
  /** Convenience: returns true iff `current?.kind === kind`. */
  isOpen: <K extends D['kind']>(kind: K) => boolean;
}

export function useDialogState<D extends { kind: string }>(): UseDialogStateResult<D> {
  const [current, setCurrent] = useState<D | null>(null);
  const [busy, setBusy] = useState(false);

  const open = useCallback((dialog: D) => {
    setCurrent(dialog);
  }, []);

  const close = useCallback(() => {
    setCurrent(null);
    setBusy(false);
  }, []);

  const isOpen = useCallback(
    <K extends D['kind']>(kind: K): boolean => current?.kind === kind,
    [current],
  );

  return { current, busy, open, close, setBusy, isOpen };
}
