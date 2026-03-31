import type { Request, RequestHandler, Response } from 'express';

import type { ChatSSEEvent } from '../../sse/types.js';
import type { StrandsAdapter } from '../types.js';
import type { ChatRequest } from './schema.js';

import { AppError, ERROR_CODE, HTTP_STATUS } from '../../errors.js';
import { SSEWriter } from '../../sse/writer.js';
import { ChatRequestSchema } from './schema.js';

export function createChatExpressHandler(
  adapter: StrandsAdapter<ChatRequest, ChatSSEEvent>,
): RequestHandler {
  return async (req: Request, res: Response) => {
    const parsed = ChatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        ERROR_CODE.VALIDATION_ERROR,
        parsed.error.issues.map(i => i.message).join('; '),
        HTTP_STATUS.BAD_REQUEST,
      );
    }

    const writer = new SSEWriter<ChatSSEEvent>(res);
    writer.flush();

    try {
      for await (const event of adapter.run(parsed.data)) {
        if (writer.closed) {
          break;
        }
        writer.writeEvent(event);
      }
    } finally {
      writer.end('[DONE]');
    }
  };
}
