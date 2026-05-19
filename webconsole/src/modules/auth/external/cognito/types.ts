export type CognitoIdTokenClaims = {
  sub: string;
  email: string;
  email_verified?: boolean;
  ['cognito:groups']?: string[];
  [key: string]: unknown;
};
