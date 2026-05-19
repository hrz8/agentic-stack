import { ScrollArea as RadixScrollArea } from 'radix-ui';
import * as React from 'react';

import { cn } from '#/components/_lib/utils';

function ScrollArea({
  className,
  children,
  ...props
}: React.ComponentProps<typeof RadixScrollArea.Root>) {
  return (
    <RadixScrollArea.Root
      data-slot="scroll-area"
      className={cn('relative overflow-hidden', className)}
      {...props}
    >
      <RadixScrollArea.Viewport className="h-full w-full rounded-[inherit]">
        {children}
      </RadixScrollArea.Viewport>
      <ScrollBar />
      <RadixScrollArea.Corner />
    </RadixScrollArea.Root>
  );
}

function ScrollBar({
  className,
  orientation = 'vertical',
  ...props
}: React.ComponentProps<typeof RadixScrollArea.ScrollAreaScrollbar>) {
  return (
    <RadixScrollArea.ScrollAreaScrollbar
      data-slot="scroll-area-scrollbar"
      orientation={orientation}
      className={cn(
        'flex touch-none select-none transition-colors',
        orientation === 'vertical' &&
          'h-full w-2 border-l border-l-transparent p-px',
        orientation === 'horizontal' &&
          'h-2 flex-col border-t border-t-transparent p-px',
        className,
      )}
      {...props}
    >
      <RadixScrollArea.ScrollAreaThumb className="relative flex-1 rounded-full bg-border" />
    </RadixScrollArea.ScrollAreaScrollbar>
  );
}

export { ScrollArea, ScrollBar };
