import { InfoIcon, XIcon } from 'lucide-react';
import * as React from 'react';

import { m } from '#/paraglide/messages.js';

interface SystemBannerProps {
  message: string | null;
  onDismiss?: () => void;
}

export function SystemBanner({ message, onDismiss }: SystemBannerProps) {
  const [dismissed, setDismissed] = React.useState(false);
  if (!message || dismissed) {
    return null;
  }
  return (
    <div
      role="status"
      className="flex items-start gap-3 border-b border-accent/20 bg-accent-soft px-6 py-2.5 text-[13px] text-accent-soft-foreground"
    >
      <InfoIcon className="mt-px size-3.5 shrink-0" />
      <span className="flex-1">{message}</span>
      <button
        type="button"
        aria-label={m.console_banner_dismiss()}
        onClick={() => {
          setDismissed(true);
          onDismiss?.();
        }}
        className="-mr-1 rounded p-1 opacity-70 transition-opacity hover:opacity-100"
      >
        <XIcon className="size-3.5" />
      </button>
    </div>
  );
}
