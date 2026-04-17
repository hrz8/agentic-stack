import * as dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const configSchema = z.object({
  AWS_REGION: z.string(),
  AWS_ACCOUNT_ID: z.string(),
  WEATHER_AGENT_URL: z.string().optional(),
  WEATHER_AGENT_ARN: z.string().optional(),
  RUNNER_TYPE: z.enum(['sqlite', 'dynamodb']).default('sqlite'),
  THREAD_TABLE_NAME: z.string().optional(),
  SQLITE_DB_PATH: z.string().default('.data/copilot-threads.db'),
  ACTOR_RESOLVER: z.enum(['header', 'jwt', 'cognito']).default('header'),
  COGNITO_IDENTITY_POOL_ID: z.string().optional(),
}).refine(
  data => data.WEATHER_AGENT_URL || data.WEATHER_AGENT_ARN,
  { message: 'Either WEATHER_AGENT_URL or WEATHER_AGENT_ARN must be set' },
).refine(
  data => data.RUNNER_TYPE !== 'dynamodb' || data.THREAD_TABLE_NAME,
  { message: 'THREAD_TABLE_NAME is required when RUNNER_TYPE is dynamodb' },
).refine(
  data => data.ACTOR_RESOLVER !== 'cognito' || data.COGNITO_IDENTITY_POOL_ID,
  { message: 'COGNITO_IDENTITY_POOL_ID is required when ACTOR_RESOLVER is cognito' },
);

const config = configSchema.parse(process.env);

export const {
  AWS_REGION,
  AWS_ACCOUNT_ID,
  RUNNER_TYPE,
  THREAD_TABLE_NAME,
  SQLITE_DB_PATH,
  ACTOR_RESOLVER,
  COGNITO_IDENTITY_POOL_ID,
} = config;

export const WEATHER_AGENT_URL = resolveAgentUrl(config.WEATHER_AGENT_URL, config.WEATHER_AGENT_ARN);

export function resolveAgentUrl(url?: string, arn?: string): string {
  if (url) {
    return url;
  }

  return `https://bedrock-agentcore.${AWS_REGION}.amazonaws.com/runtimes/${encodeURIComponent(arn!)}/invocations?qualifier=DEFAULT`;
}
