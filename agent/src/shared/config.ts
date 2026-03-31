import * as dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const configSchema = z.object({
  AWS_REGION: z.string(),
  AWS_ACCOUNT_ID: z.string(),
  AGENT_MODE: z.enum(['http', 'agui']).default('http'),
});

export const {
  AWS_REGION,
  AWS_ACCOUNT_ID,
  AGENT_MODE,
} = Object.freeze(configSchema.parse(process.env));
