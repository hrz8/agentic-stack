import * as dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const configSchema = z.object({
  AWS_REGION: z.string(),
  AWS_ACCOUNT_ID: z.string(),
  AGUI_AGENT_URL: z.string(),
});

export const {
  AWS_REGION,
  AWS_ACCOUNT_ID,
  AGUI_AGENT_URL,
} = Object.freeze(configSchema.parse(process.env));
