import * as dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const configSchema = z.object({
  AWS_REGION: z.string(),
  AWS_ACCOUNT_ID: z.string().optional(),
  AGENT_MODE: z.enum(['http', 'agui']).default('http'),
  MEMORY_ID: z.string().optional(),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional(),
  OTEL_SERVICE_NAME: z.string().default('weatherAgent'),
});

export const {
  AWS_REGION,
  AWS_ACCOUNT_ID,
  AGENT_MODE,
  MEMORY_ID,
  OTEL_EXPORTER_OTLP_ENDPOINT,
  OTEL_SERVICE_NAME,
} = Object.freeze(configSchema.parse(process.env));

export const HAS_OTLP_ENDPOINT = Boolean(OTEL_EXPORTER_OTLP_ENDPOINT);
