import { AlertCircleIcon } from 'lucide-react';

import { m } from '#/paraglide/messages.js';
import { extractErrorInfo } from '#/shared/i18n/errors';

interface ErrorAlertProps {
  error: unknown;
  className?: string;
}

export function ErrorAlert({ error, className }: ErrorAlertProps) {
  const info = extractErrorInfo(error);
  return (
    <div
      role="alert"
      className={
        'flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive '
        + (className ?? '')
      }
    >
      <AlertCircleIcon className="mt-0.5 size-3.5 shrink-0" />
      <div className="flex flex-col gap-0.5">
        <span>
          {info.message} <span className="font-mono opacity-80">({info.code})</span>
        </span>
        {info.requestId != null && (
          <span className="font-mono text-[11px] opacity-70">
            {m.error_reference_label()}: {info.requestId}
          </span>
        )}
      </div>
    </div>
  );
}
