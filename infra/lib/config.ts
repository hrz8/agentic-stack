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
