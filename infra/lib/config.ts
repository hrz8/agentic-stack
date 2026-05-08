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

// `as const` is load-bearing: without it `Stage` resolves to `string`, which
// collapses any mapped type keyed on `Lowercase<Stage>` (see helpers/agent-env)
// into an index signature and disables excess-property checks.
export const Stages = {
  Dev: 'Dev',
  Prod: 'Prod',
} as const;

export type Stage = typeof Stages[keyof typeof Stages];
