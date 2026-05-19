import logoUrl from '#/assets/logo.png?url';
import { cn } from '#/components/_lib/utils';

export interface LogoProps {
  className?: string;
  imgClassName?: string;
}

export function Logo({ className, imgClassName }: LogoProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md bg-slate-900 px-3 py-1.5',
        className,
      )}
    >
      <img
        src={logoUrl}
        alt="TWAI Webconsole"
        className={cn('h-5 w-auto', imgClassName)}
      />
    </span>
  );
}
