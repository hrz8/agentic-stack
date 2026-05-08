import { z } from 'zod';

import { AGENT_ID } from '../../../shared/config/common.js';

const mabBookingSchema = z.object({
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

export type MabBookingConfig = z.infer<typeof mabBookingSchema>;

export const mabBookingConfig: MabBookingConfig | null = AGENT_ID === 'mab/booking'
  ? Object.freeze(mabBookingSchema.parse(process.env))
  : null;
