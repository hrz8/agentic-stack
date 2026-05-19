export type OperatorTier = 'superadmin' | 'member';

export type Session = {
  userId: string;
  email: string;
  roleTier: OperatorTier;
};

export type OperatorProfile = {
  email: string;
  tier: OperatorTier;
};
