import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import * as React from 'react';

import { cn } from '#/components/_lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide font-mono',
  {
    variants: {
      variant: {
        default: 'border-border bg-muted text-muted-foreground',
        active: 'border-success/30 bg-success-soft text-success',
        archived: 'border-border bg-muted text-muted-foreground',
        queued: 'border-border bg-muted text-muted-foreground',
        running: 'border-info/30 bg-info/10 text-info',
        complete: 'border-success/30 bg-success-soft text-success',
        failed: 'border-destructive/30 bg-destructive-soft text-destructive',
        accent:
          'border-accent/30 bg-accent-soft text-accent-soft-foreground normal-case tracking-normal font-sans',
        outline: 'border-border bg-transparent text-foreground normal-case tracking-normal',
        role:
          'border-border bg-subtle text-foreground normal-case tracking-normal font-sans',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<'span'> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'span';
  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
