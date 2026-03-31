import { z } from 'zod';

/**
 * Zod 4 schema for AG-UI RunAgentInput validation.
 *
 * Note: @ag-ui/core ships Zod 3 schemas which are incompatible with our Zod 4.
 * This local schema provides Zod 4 runtime validation while types come from @ag-ui/core.
 */
export const RunAgentInputSchema = z.looseObject({
  threadId: z.string(),
  runId: z.string(),
  messages: z.array(z.any()),
  tools: z.array(z.any()).optional(),
  state: z.record(z.string(), z.unknown()).optional(),
  context: z.array(z.any()).optional(),
  forwardedProps: z.record(z.string(), z.unknown()).optional(),
});
