import { z } from 'zod';

import { ChatMessageSchema } from '../schema.js';

export const ChatRequestSchema = z.object({
  threadId: z.string().optional(),
  actorId: z.string().optional(),
  messages: z
    .array(ChatMessageSchema)
    .min(1, 'messages[] must contain at least one message')
    .refine(
      msgs => msgs.some(m => m.role === 'user'),
      'messages[] must contain at least one user message',
    ),
});

export type ChatRequest = z.infer<typeof ChatRequestSchema>;
