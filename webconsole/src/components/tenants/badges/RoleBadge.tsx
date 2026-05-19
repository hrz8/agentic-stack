import { ShieldIcon } from 'lucide-react';

import { Badge } from '#/components/ui/badge';
import type { OperatorTier } from '#/modules/auth/types';
import type { TenantRole } from '#/modules/tenants/types';
import { m } from '#/paraglide/messages.js';

interface RoleBadgeProps {
  role: TenantRole | OperatorTier;
  kind?: 'tenant' | 'tier';
}

export function RoleBadge({ role, kind = 'tenant' }: RoleBadgeProps) {
  if (!role) {
    return null;
  }
  const label = (() => {
    switch (role) {
      case 'admin':
        return m.console_role_admin();
      case 'uploader':
        return m.console_role_uploader();
      case 'superadmin':
        return m.console_role_superadmin();
      case 'member':
        return m.console_role_member();
    }
  })();
  const variant: React.ComponentProps<typeof Badge>['variant'] =
    role === 'superadmin' ? 'accent' : 'role';
  return (
    <Badge variant={variant} title={`Operator ${kind}: ${role}`}>
      {kind === 'tier' && role === 'superadmin' && (
        <ShieldIcon className="size-3 opacity-85" />
      )}
      {label}
    </Badge>
  );
}
