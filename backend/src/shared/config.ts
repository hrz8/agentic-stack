import * as dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const configSchema = z.object({
  AWS_REGION: z.string(),
  AWS_ACCOUNT_ID: z.string().optional(),
  WEATHER_AGENT_URL: z.string().optional(),
  WEATHER_AGENT_ARN: z.string().optional(),
  MABBOOKING_AGENT_URL: z.string().optional(),
  MABBOOKING_AGENT_ARN: z.string().optional(),
  // When true, the runner factory forces DynamoDB regardless of RUNNER_TYPE.
  // Set by CDK on the Lambda environment; never parsed from a truthy heuristic —
  // only the literal string 'true' flips this on.
  RUN_IN_LAMBDA: z.string().default('false').transform(v => v === 'true'),
  RUNNER_TYPE: z.enum(['sqlite', 'dynamodb']).default('sqlite'),
  THREAD_TABLE_NAME: z.string().optional(),
  SQLITE_DB_PATH: z.string().default('.data/copilot-threads.db'),
  ACTOR_RESOLVER: z.enum(['header', 'jwt', 'cognito']).default('header'),
  COGNITO_IDENTITY_POOL_ID: z.string().optional(),
}).refine(
  data => hasAgent(data.WEATHER_AGENT_URL, data.WEATHER_AGENT_ARN)
    || hasAgent(data.MABBOOKING_AGENT_URL, data.MABBOOKING_AGENT_ARN),
  { message: 'At least one agent (WEATHER_* or MABBOOKING_*) must have URL or ARN configured' },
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
if (hasAgent(config.WEATHER_AGENT_URL, config.WEATHER_AGENT_ARN)) {
  AGENT_URLS.weatherAgent = resolveAgentUrl(config.WEATHER_AGENT_URL, config.WEATHER_AGENT_ARN);
}
if (hasAgent(config.MABBOOKING_AGENT_URL, config.MABBOOKING_AGENT_ARN)) {
  AGENT_URLS.mabbookingAgent = resolveAgentUrl(config.MABBOOKING_AGENT_URL, config.MABBOOKING_AGENT_ARN);
}

export function resolveAgentUrl(url?: string, arn?: string): string {
  if (url) {
    return url;
  }

  return `https://bedrock-agentcore.${AWS_REGION}.amazonaws.com/runtimes/${encodeURIComponent(arn!)}/invocations?qualifier=DEFAULT`;
}
