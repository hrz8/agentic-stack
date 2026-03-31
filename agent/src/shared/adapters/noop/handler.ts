import type { Request, RequestHandler, Response } from 'express';

import type { RawStreamEvent } from '../../sse/types.js';
import type { StrandsAdapter } from '../types.js';
import type { RawRequest } from './schema.js';

import { AppError, ERROR_CODE, HTTP_STATUS } from '../../errors.js';
import { SSEWriter } from '../../sse/writer.js';
import { RawRequestSchema } from './schema.js';

function circularSafeReplacer() {
  const seen = new WeakSet();
  return (_key: string, value: unknown) => {
    if (typeof value === 'object' && value !== null) {
      if (seen.has(value)) {
        return undefined;
      }
      seen.add(value);
    }
    return value;
  };
}

export function createRawExpressHandler(
  adapter: StrandsAdapter<RawRequest, RawStreamEvent>,
): RequestHandler {
  return async (req: Request, res: Response) => {
    const parsed = RawRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        ERROR_CODE.VALIDATION_ERROR,
        parsed.error.issues.map(i => i.message).join('; '),
        HTTP_STATUS.BAD_REQUEST,
      );
    }

    const writer = new SSEWriter(res);
    writer.flush();

    try {
      for await (const event of adapter.run(parsed.data)) {
        if (writer.closed) {
          break;
        }
        writer.writeString(JSON.stringify(event, circularSafeReplacer()));
      }
    } finally {
      writer.end('[DONE]');
    }
  };
}
