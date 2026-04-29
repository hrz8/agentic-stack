import * as dotenv from 'dotenv';
import { z } from 'zod';

import { parseFlag } from './helpers.js';

dotenv.config({ quiet: true });

applyCliOverride('--agent', 'AGENT_ID');
applyCliOverride('--port', 'PORT');

function applyCliOverride(flag: string, envKey: string): void {
  const value = parseFlag(process.argv.slice(2), flag);
  if (value) {
    process.env[envKey] = value;
  }
}

const commonSchema = z.object({
  AGENT_ID: z.enum(['weather', 'mabbooking']),
  PORT: z.coerce.number().int().positive().optional(),
  AWS_REGION: z.string(),
  AWS_ACCOUNT_ID: z.string().optional(),
  AGENT_MODE: z.enum(['http', 'agui']).default('http'),
  MEMORY_ID: z.string().optional(),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional(),
  OTEL_SERVICE_NAME: z.string().default('agent'),
});

const weatherSchema = z.object({
  WEATHER_GEOCODING_BASE_URL: z.url().default('https://geocoding-api.open-meteo.com/v1'),
  WEATHER_FORECAST_BASE_URL: z.url().default('https://api.open-meteo.com/v1'),
  WEATHER_ZIP_BASE_URL: z.url().default('https://api.zippopotam.us'),
});

const mabSchema = z.object({
  MAB_BOOKING_BASE_URL: z.url(),
  MAB_CHECKIN_BASE_URL: z.url(),
  MAB_BOOKING_API_VERSION: z.string().default('v1'),
  MAB_CHECKIN_API_VERSION: z.string().default('v1'),
  MAB_APIM_SUBSCRIPTION_KEY: z.string().min(1),
  MAB_OAUTH_CLIENT_ID: z.string().min(1),
  MAB_OAUTH_CLIENT_SECRET: z.string().min(1),
  MAB_OAUTH_TOKEN_URL: z.url(),
  MAB_TOKEN_STORE: z.enum(['memory', 'dynamodb']).default('memory'),
  MAB_OAUTH_TOKEN_TABLE: z.string().optional(),
  MAB_BOOKING_PAYMENT_URL: z.string().optional(),
}).refine(
  data => data.MAB_TOKEN_STORE !== 'dynamodb' || !!data.MAB_OAUTH_TOKEN_TABLE,
  { message: 'MAB_OAUTH_TOKEN_TABLE is required when MAB_TOKEN_STORE=dynamodb' },
);

export type WeatherConfig = z.infer<typeof weatherSchema>;
export type MabConfig = z.infer<typeof mabSchema>;

const common = Object.freeze(commonSchema.parse(process.env));

const weatherConfigInternal: WeatherConfig | null = common.AGENT_ID === 'weather'
  ? Object.freeze(weatherSchema.parse(process.env))
  : null;

const mabConfigInternal: MabConfig | null = common.AGENT_ID === 'mabbooking'
  ? Object.freeze(mabSchema.parse(process.env))
  : null;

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

export function getWeatherConfig(): WeatherConfig {
  if (!weatherConfigInternal) {
    throw new Error(
      `Weather config accessed but AGENT_ID='${common.AGENT_ID}' — expected 'weather'`,
    );
  }
  return weatherConfigInternal;
}

export function getMabConfig(): MabConfig {
  if (!mabConfigInternal) {
    throw new Error(
      `MAB config accessed but AGENT_ID='${common.AGENT_ID}' — expected 'mabbooking'`,
    );
  }
  return mabConfigInternal;
}
