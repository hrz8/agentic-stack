import * as dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const configSchema = z.object({
  AWS_REGION: z.string(),
  AWS_ACCOUNT_ID: z.string(),
});

export const {
  AWS_REGION,
  AWS_ACCOUNT_ID,
} = Object.freeze(configSchema.parse(process.env));

export type Config = z.infer<typeof configSchema>;

export const Stages = {
  Dev: 'Dev',
  Prod: 'Prod',
};

export type Stage = typeof Stages[keyof typeof Stages];

export type AgentId = 'weatherAgent' | 'mabbookingAgent';

export type SecretRef = {
  secretName: string;
  jsonField: string;
};

export type AgentEnvConfig = {
  plaintext: Record<string, string>;
  secrets?: Record<string, SecretRef>;
};

export const AGENT_ENV: Record<Stage, Record<AgentId, AgentEnvConfig>> = {
  [Stages.Dev]: {
    weatherAgent: {
      plaintext: {
        AGENT_ID: 'weather',
        AGENT_MODE: 'agui',
        OTEL_SERVICE_NAME: 'weatherAgent',
        WEATHER_GEOCODING_BASE_URL: 'https://geocoding-api.open-meteo.com/v1',
        WEATHER_FORECAST_BASE_URL: 'https://api.open-meteo.com/v1',
        WEATHER_ZIP_BASE_URL: 'https://api.zippopotam.us',
      },
    },
    mabbookingAgent: {
      plaintext: {
        AGENT_ID: 'mabbooking',
        AGENT_MODE: 'agui',
        OTEL_SERVICE_NAME: 'mabbookingAgent-dev',
        MAB_BOOKING_BASE_URL: 'https://sandbox-dsp.malaysiaairlines.com/booking',
        MAB_CHECKIN_BASE_URL: 'https://sandbox-dsp.malaysiaairlines.com/check-in',
        MAB_BOOKING_API_VERSION: 'v1',
        MAB_CHECKIN_API_VERSION: 'v1',
        MAB_OAUTH_TOKEN_URL: 'https://sandbox-dsp.malaysiaairlines.com/security/oauth2/token',
        MAB_BOOKING_PAYMENT_URL: 'https://uat-book.malaysiaairlines.com/booking/{orderId}/payment?lastName={lastName}',
      },
      secrets: {
        MAB_APIM_SUBSCRIPTION_KEY: { secretName: '/agent/dev/mabbooking', jsonField: 'MAB_APIM_SUBSCRIPTION_KEY' },
        MAB_OAUTH_CLIENT_ID: { secretName: '/agent/dev/mabbooking', jsonField: 'MAB_OAUTH_CLIENT_ID' },
        MAB_OAUTH_CLIENT_SECRET: { secretName: '/agent/dev/mabbooking', jsonField: 'MAB_OAUTH_CLIENT_SECRET' },
      },
    },
  },
  [Stages.Prod]: {
    weatherAgent: {
      plaintext: {
        AGENT_ID: 'weather',
        AGENT_MODE: 'agui',
        OTEL_SERVICE_NAME: 'weatherAgent',
        WEATHER_GEOCODING_BASE_URL: 'https://geocoding-api.open-meteo.com/v1',
        WEATHER_FORECAST_BASE_URL: 'https://api.open-meteo.com/v1',
        WEATHER_ZIP_BASE_URL: 'https://api.zippopotam.us',
      },
    },
    mabbookingAgent: {
      plaintext: {
        AGENT_ID: 'mabbooking',
        AGENT_MODE: 'agui',
        OTEL_SERVICE_NAME: 'mabbookingAgent-prod',
        MAB_BOOKING_BASE_URL: 'https://dsp.malaysiaairlines.com/booking',
        MAB_CHECKIN_BASE_URL: 'https://dsp.malaysiaairlines.com/check-in',
        MAB_BOOKING_API_VERSION: 'v1',
        MAB_CHECKIN_API_VERSION: 'v1',
        MAB_OAUTH_TOKEN_URL: 'https://dsp.malaysiaairlines.com/security/oauth2/token',
        MAB_BOOKING_PAYMENT_URL: 'https://book.malaysiaairlines.com/booking/{orderId}/payment?lastName={lastName}',
      },
      secrets: {
        MAB_APIM_SUBSCRIPTION_KEY: { secretName: '/agent/prod/mabbooking', jsonField: 'MAB_APIM_SUBSCRIPTION_KEY' },
        MAB_OAUTH_CLIENT_ID: { secretName: '/agent/prod/mabbooking', jsonField: 'MAB_OAUTH_CLIENT_ID' },
        MAB_OAUTH_CLIENT_SECRET: { secretName: '/agent/prod/mabbooking', jsonField: 'MAB_OAUTH_CLIENT_SECRET' },
      },
    },
  },
};
