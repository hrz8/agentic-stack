import type { AGUIEvent, RunAgentInput } from '@ag-ui/core';
import type { Router as ExpressRouter, Request, RequestHandler, Response } from 'express';

import type { StrandsAdapter } from '../types.js';

import { EventType } from '@ag-ui/core';
import { Router } from 'express';

import { AppError, ERROR_CODE, HTTP_STATUS } from '../../errors.js';
import { SSEWriter } from '../../sse/index.js';
import { RunAgentInputSchema } from './schema.js';

/**
 * Creates an Express request handler that streams AG-UI events from a
 * StrandsAguiAdapter over SSE.
 *
 * Expects `req.body` to be a valid `RunAgentInput` (JSON-parsed).
 */
export function createAgUiExpressHandler(adapter: StrandsAdapter<RunAgentInput, AGUIEvent>): RequestHandler {
  return async (req: Request, res: Response) => {
    const parsed = RunAgentInputSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        ERROR_CODE.VALIDATION_ERROR,
        parsed.error.issues.map(i => i.message).join('; '),
        HTTP_STATUS.BAD_REQUEST,
      );
    }
    const input = parsed.data as RunAgentInput;

    const writer = new SSEWriter<AGUIEvent>(res);
    writer.flush();

    try {
      for await (const event of adapter.run(input)) {
        if (writer.closed) {
          break;
        }
        writer.writeEvent(event);
      }
    } catch (err) {
      if (!writer.closed) {
        writer.writeEvent({
          type: EventType.RUN_ERROR,
          message: err instanceof Error ? err.message : String(err),
          code: 'STREAM_ERROR',
        });
      }
    } finally {
      writer.end();
    }
  };
}

/**
 * Creates an Express Router with:
 * - POST `path` — AG-UI SSE streaming endpoint
 * - GET `/ping` — health check
 */
export function createAgUiRouter(adapter: StrandsAdapter<RunAgentInput, AGUIEvent>, path = '/'): ExpressRouter {
  const router = Router();

  router.post(path, createAgUiExpressHandler(adapter));

  router.get('/ping', (_req: Request, res: Response) => {
    res.json({ status: 'healthy' });
  });

  return router;
}
