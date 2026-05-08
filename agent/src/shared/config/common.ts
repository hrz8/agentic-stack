import * as dotenv from 'dotenv';
import { z } from 'zod';

import { parseFlag } from '../helpers.js';

dotenv.config({ quiet: true });

applyCliOverride('--agent', 'AGENT_ID');
applyCliOverride('--port', 'PORT');

function applyCliOverride(flag: string, envKey: string): void {
  const value = parseFlag(process.argv.slice(2), flag);
  if (value) {
    process.env[envKey] = value;
  }
}

// AGENT_ID = "<tenant>/<agent>". Per-agent schemas live next to this file
// under <tenant>/<agent>.ts and gate their parse on the matching AGENT_ID.
const commonSchema = z.object({
  AGENT_ID: z.enum(['demo/weather', 'mab/booking']),
  PORT: z.coerce.number().int().positive().optional(),
  AWS_REGION: z.string(),
  AWS_ACCOUNT_ID: z.string().optional(),
  AGENT_MODE: z.enum(['http', 'agui']).default('http'),
  MEMORY_ID: z.string().optional(),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional(),
  OTEL_SERVICE_NAME: z.string().default('agent'),
});

const common = Object.freeze(commonSchema.parse(process.env));

export const {
  AGENT_ID,
  PORT,
  AWS_REGION,
  AWS_ACCOUNT_ID,
  AGENT_MODE,
  MEMORY_ID,
  OTEL_EXPORTER_OTLP_ENDPOINT,
  OTEL_SERVICE_NAME,
} = common;

export const HAS_OTLP_ENDPOINT = Boolean(OTEL_EXPORTER_OTLP_ENDPOINT);
