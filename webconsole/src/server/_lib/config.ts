import { z } from 'zod';

const configSchema = z.object({
  NODE_ENV: z.string().default('development'),
  AWS_REGION: z.string().default('us-east-1'),

  AUTH_PROVIDER: z.enum(['cognito']).default('cognito'),
  COGNITO_USER_POOL_ID: z.string().optional(),
  COGNITO_USER_POOL_CLIENT_ID: z.string().optional(),
  COGNITO_USER_POOL_DOMAIN: z.string().optional(),
  COGNITO_CALLBACK_URL: z.url().optional(),
  COGNITO_LOGOUT_URL: z.url().optional(),
  SESSION_COOKIE_SECRET: z.string().optional(),

  DB_DIALECT: z.enum(['dynamodb', 'postgres']).default('dynamodb'),
  DYNAMODB_USERS_TABLE: z.string().optional(),
  DYNAMODB_USER_IDENTITIES_TABLE: z.string().optional(),
  DYNAMODB_TENANTS_TABLE: z.string().optional(),
  DYNAMODB_AGENTS_TABLE: z.string().optional(),
  DYNAMODB_DEMO_TABLE: z.string(),
}).refine(
  (data) => data.AUTH_PROVIDER !== 'cognito'
    || allDefined(
      data.COGNITO_USER_POOL_ID,
      data.COGNITO_USER_POOL_CLIENT_ID,
      data.COGNITO_USER_POOL_DOMAIN,
      data.COGNITO_CALLBACK_URL,
      data.COGNITO_LOGOUT_URL,
      data.SESSION_COOKIE_SECRET,
    )
    || data.NODE_ENV !== 'production',
  { message: 'AUTH_PROVIDER=cognito requires COGNITO_* and SESSION_COOKIE_SECRET in production' },
);

function allDefined(...values: Array<string | undefined>): boolean {
  return values.every((v) => typeof v === 'string' && v.length > 0);
}

const config = configSchema.parse(process.env);

export const {
  NODE_ENV,
  AWS_REGION,
  AUTH_PROVIDER,
  COGNITO_USER_POOL_ID,
  COGNITO_USER_POOL_CLIENT_ID,
  COGNITO_USER_POOL_DOMAIN,
  COGNITO_CALLBACK_URL,
  COGNITO_LOGOUT_URL,
  SESSION_COOKIE_SECRET,
  DB_DIALECT,
  DYNAMODB_USERS_TABLE,
  DYNAMODB_USER_IDENTITIES_TABLE,
  DYNAMODB_TENANTS_TABLE,
  DYNAMODB_AGENTS_TABLE,
  DYNAMODB_DEMO_TABLE,
} = config;
