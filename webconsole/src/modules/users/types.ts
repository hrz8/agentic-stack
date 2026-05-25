import type { OperatorTier } from '#/modules/auth/types';

export type UserStatus = 'ACTIVE' | 'ARCHIVED';

export type UserRecord = {
  userId: string;
  email: string;
  displayName: string | null;
  roleTier: OperatorTier;
  status: UserStatus;
  createdAt: string;
};

export type CreateUserInput = {
  email: string;
  displayName?: string | null;
  roleTier: OperatorTier;
};

export type UpdateUserPatch = {
  email?: string;
  displayName?: string | null;
  roleTier?: OperatorTier;
};

export type ListUsersOptions = {
  cursor?: string;
  limit?: number;
};

export type ListUsersPage = {
  items: UserRecord[];
  nextCursor: string | null;
};
