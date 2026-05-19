import * as React from 'react';

import { cn } from '#/components/_lib/utils';

function Avatar({
  className,
  ...props
}: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="avatar"
      className={cn(
        'inline-grid size-6 place-items-center rounded-full bg-subtle text-[10px] font-semibold font-mono text-foreground shrink-0',
        className,
      )}
      {...props}
    />
  );
}

function AvatarSquare({
  className,
  style,
  ...props
}: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="avatar-square"
      className={cn(
        'inline-grid size-6 place-items-center rounded-md text-[10.5px] font-semibold font-mono tracking-wide text-white shrink-0',
        className,
      )}
      style={style}
      {...props}
    />
  );
}

export { Avatar, AvatarSquare };
