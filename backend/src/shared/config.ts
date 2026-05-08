import * as dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const configSchema = z.object({
  AWS_REGION: z.string(),
  AWS_ACCOUNT_ID: z.string().optional(),
  DEMO_WEATHER_AGENT_URL: z.string().optional(),
  DEMO_WEATHER_AGENT_ARN: z.string().optional(),
  MAB_BOOKING_AGENT_URL: z.string().optional(),
  MAB_BOOKING_AGENT_ARN: z.string().optional(),
  RUN_IN_LAMBDA: z.string().default('false').transform(v => v === 'true'),
  RUNNER_TYPE: z.enum(['sqlite', 'dynamodb']).default('sqlite'),
  THREAD_TABLE_NAME: z.string().optional(),
  SQLITE_DB_PATH: z.string().default('.data/copilot-threads.db'),
  ACTOR_RESOLVER: z.enum(['header', 'jwt', 'cognito']).default('header'),
  COGNITO_IDENTITY_POOL_ID: z.string().optional(),
}).refine(
  data => hasAgent(data.DEMO_WEATHER_AGENT_URL, data.DEMO_WEATHER_AGENT_ARN)
    || hasAgent(data.MAB_BOOKING_AGENT_URL, data.MAB_BOOKING_AGENT_ARN),
  { message: 'At least one agent (DEMO_WEATHER_* or MAB_BOOKING_*) must have URL or ARN configured' },
).refine(
  data => !(data.RUN_IN_LAMBDA || data.RUNNER_TYPE === 'dynamodb') || data.THREAD_TABLE_NAME,
  { message: 'THREAD_TABLE_NAME is required when RUN_IN_LAMBDA is true or RUNNER_TYPE is dynamodb' },
).refine(
  data => data.ACTOR_RESOLVER !== 'cognito' || data.COGNITO_IDENTITY_POOL_ID,
  { message: 'COGNITO_IDENTITY_POOL_ID is required when ACTOR_RESOLVER is cognito' },
);

function hasAgent(url: string | undefined, arn: string | undefined): boolean {
  return Boolean(url || arn);
}

const config = configSchema.parse(process.env);

export const {
  AWS_REGION,
  AWS_ACCOUNT_ID,
  RUN_IN_LAMBDA,
  RUNNER_TYPE,
  THREAD_TABLE_NAME,
  SQLITE_DB_PATH,
  ACTOR_RESOLVER,
  COGNITO_IDENTITY_POOL_ID,
} = config;

export const AGENT_URLS: Record<string, string> = {};
if (hasAgent(config.DEMO_WEATHER_AGENT_URL, config.DEMO_WEATHER_AGENT_ARN)) {
  AGENT_URLS.demoWeatherAgent = resolveAgentUrl(config.DEMO_WEATHER_AGENT_URL, config.DEMO_WEATHER_AGENT_ARN);
}
if (hasAgent(config.MAB_BOOKING_AGENT_URL, config.MAB_BOOKING_AGENT_ARN)) {
  AGENT_URLS.mabBookingAgent = resolveAgentUrl(config.MAB_BOOKING_AGENT_URL, config.MAB_BOOKING_AGENT_ARN);
}

export function resolveAgentUrl(url?: string, arn?: string): string {
  if (url) {
    return url;
  }

  return `https://bedrock-agentcore.${AWS_REGION}.amazonaws.com/runtimes/${encodeURIComponent(arn!)}/invocations?qualifier=DEFAULT`;
}
