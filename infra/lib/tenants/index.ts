import type { TenantConfig } from '../types/tenant.js';
import type { MabTenantResources } from './mab.js';

import { ProtocolType } from '@aws-cdk/aws-bedrock-agentcore-alpha';

import { byStage, fromTenant } from '../helpers/agent-env.js';
import { mabTenantBootstrap } from './mab.js';

/**
 * Single source of truth for tenant + agent deployment topology. Consumed by:
 *   - stage.ts — instantiates one TwaiTenantStack per entry
 *   - twai-stack.ts — derives ChatFunction env-var bindings + IAM grants
 *
 * `TenantConfig<any>` widens the array element type so heterogeneous tenant
 * resource shapes can coexist (function-parameter contravariance otherwise
 * blocks assigning TenantConfig<MabTenantResources> to TenantConfig<unknown>).
 * Per-tenant `satisfies TenantConfig<TResources>` below enforces the real
 * type for each entry.
 */
export const TENANTS: TenantConfig<any>[] = [
  {
    slug: 'demo',
    agents: [
      {
        agentSlug: 'weather',
        dockerAssetPath: '../',
        dockerfile: 'agent/docker/demo-weather.Dockerfile',
        protocol: ProtocolType.HTTP,
        env: {
          AGENT_ID: 'demo/weather',
          AGENT_MODE: 'agui',
          OTEL_SERVICE_NAME: 'weatherAgent',
          WEATHER_GEOCODING_BASE_URL: 'https://geocoding-api.open-meteo.com/v1',
          WEATHER_FORECAST_BASE_URL: 'https://api.open-meteo.com/v1',
          WEATHER_ZIP_BASE_URL: 'https://api.zippopotam.us',
        },
      },
    ],
  },
  {
    slug: 'mab',
    agents: [
      {
        agentSlug: 'booking',
        dockerAssetPath: '../',
        dockerfile: 'agent/docker/mab-booking.Dockerfile',
        protocol: ProtocolType.HTTP,
        env: {
          AGENT_ID: 'mab/booking',
          AGENT_MODE: 'agui',
          OTEL_SERVICE_NAME: byStage({
            dev: 'mabbookingAgent-dev',
            prod: 'mabbookingAgent-prod',
          }),
          MAB_TOKEN_STORE: 'dynamodb',
          MAB_BOOKING_API_VERSION: 'v1',
          MAB_CHECKIN_API_VERSION: 'v1',
          MAB_BOOKING_BASE_URL: byStage({
            dev: 'https://sandbox-dsp.malaysiaairlines.com/booking',
            prod: 'https://dsp.malaysiaairlines.com/booking',
          }),
          MAB_CHECKIN_BASE_URL: byStage({
            dev: 'https://sandbox-dsp.malaysiaairlines.com/check-in',
            prod: 'https://dsp.malaysiaairlines.com/check-in',
          }),
          MAB_OAUTH_TOKEN_URL: byStage({
            dev: 'https://sandbox-dsp.malaysiaairlines.com/security/oauth2/token',
            prod: 'https://dsp.malaysiaairlines.com/security/oauth2/token',
          }),
          MAB_BOOKING_PAYMENT_URL: byStage({
            dev: 'https://uat-book.malaysiaairlines.com/booking/{orderId}/payment?lastName={lastName}',
            prod: 'https://book.malaysiaairlines.com/booking/{orderId}/payment?lastName={lastName}',
          }),
          MAB_OAUTH_TOKEN_TABLE: fromTenant(
            (r: MabTenantResources) => r.oauthTokenTable.table.tableName,
          ),
        },
        secretSources: [
          {
            secretPath: '/agent/{stage}/mabbooking',
            secretKeys: [
              'MAB_APIM_SUBSCRIPTION_KEY',
              'MAB_OAUTH_CLIENT_ID',
              'MAB_OAUTH_CLIENT_SECRET',
            ],
          },
        ],
      },
    ],
    bootstrap: mabTenantBootstrap,
  } satisfies TenantConfig<MabTenantResources>,
];
