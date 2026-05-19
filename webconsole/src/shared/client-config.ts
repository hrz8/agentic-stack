import { z } from 'zod';

const configSchema = z.object({
  VITE_APP_NAME: z.string().default('TWAI Webconsole'),
  VITE_STAGE: z.enum(['dev', 'prod']).default('dev'),
  VITE_COMMIT_SHA: z.string().default('local'),
});

const config = configSchema.parse(import.meta.env);

export const {
  VITE_APP_NAME,
  VITE_STAGE,
  VITE_COMMIT_SHA,
} = config;
