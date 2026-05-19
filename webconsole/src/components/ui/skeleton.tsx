import * as React from 'react';

import { cn } from '#/components/_lib/utils';

function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      className={cn('console-skeleton', className)}
      {...props}
    />
  );
}

export { Skeleton };
