import * as React from 'react';

import { cn } from '#/components/_lib/utils';
import { agentColorFor } from '#/components/tenants/lib/colors';

interface AgentDotProps extends React.ComponentProps<'span'> {
  slug: string;
  size?: number;
}

export function AgentDot({ slug, size = 8, className, style, ...props }: AgentDotProps) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block shrink-0 rounded-full', className)}
      style={{ width: size, height: size, background: agentColorFor(slug), ...style }}
      {...props}
    />
  );
}
