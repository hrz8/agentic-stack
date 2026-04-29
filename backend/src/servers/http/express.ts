import type { AgentRunner } from '@copilotkit/runtime/v2';
import type { ActorResolver } from '../../shared/actorResolver/index.js';

import { randomUUID } from 'node:crypto';
import { CopilotRuntime } from '@copilotkit/runtime/v2';
import { createCopilotEndpointSingleRouteExpress } from '@copilotkitnext/runtime/express';
import cors from 'cors';
import express from 'express';

import { CognitoActorResolver, createResolver } from '../../shared/actorResolver/index.js';
import { AgentCoreHttpAgent } from '../../shared/agent.js';
import { AGENT_URLS, RUN_IN_LAMBDA } from '../../shared/config.js';
import { requestContext } from '../../shared/context.js';
import { AppError, ERROR_CODE, HTTP_STATUS } from '../../shared/errors.js';

export function createApp(runner: AgentRunner): express.Express {
  const app = express();

  app.use(express.json());

  // CORS authority by environment: in Lambda the Function URL handles it at
  // the edge (preflight never invokes this function). Locally Express owns it
  // because the frontend runs on a different origin. Enabling both produces
  // duplicate Access-Control-* headers and the browser rejects the response.
  if (RUN_IN_LAMBDA) {
    // @copilotkitnext/runtime/express bakes cors({ origin: '*' }) into its
    // single-route router (node_modules/@copilotkitnext/runtime/dist/endpoints/
    // express-single.mjs) and there is no option to disable it. Without this
    // guard the Lambda response ends up with two Access-Control-Allow-Origin
    // headers — the platform CORS value and CopilotKit's '*' — and the
    // browser rejects the response. Strip any app-emitted ACAO in Lambda and
    // let the Function URL be the sole source.
    app.use((_req, res, next) => {
      const originalSetHeader = res.setHeader.bind(res);
      res.setHeader = function setHeader(name, value) {
        if (typeof name === 'string' && name.toLowerCase() === 'access-control-allow-origin') {
          return res;
        }
        return originalSetHeader(name, value);
      };
      next();
    });
  } else {
    app.use(cors({ exposedHeaders: ['X-Identity-Id'] }));
  }

  app.get('/', (_req, res) => {
    res.status(HTTP_STATUS.OK).send(`${Date.now()}_${randomUUID()}`);
  });

  app.get('/healthz', (_req, res) => {
    res.status(HTTP_STATUS.OK).json({
      status: 'Ok',
    });
  });

  app.get('/ping', (_req, res) => {
    res.json({
      status: 'Healthy',
      time_of_last_update: Math.floor(Date.now() / 1000),
    });
  });

  const runtime = new CopilotRuntime({
    agents: Object.fromEntries(
      Object.entries(AGENT_URLS).map(([name, url]) => [name, new AgentCoreHttpAgent({ url })]),
    ),
    runner,
  });

  const chatHandler = createCopilotEndpointSingleRouteExpress({
    runtime,
    basePath: '/chat',
  });

  const chatRoute = createChatRoute(createResolver(), chatHandler);
  app.post('/chat', chatRoute);

  app.use((_req, res) => {
    res.status(HTTP_STATUS.NOT_FOUND).json({
      code: ERROR_CODE.NOT_FOUND,
      error: 'Resource not found',
    });
  });

  app.use((
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    // SSE premature close — expected when CopilotKit disconnects after connect()
    const code = (err as { code?: string })?.code;
    if (code === 'ERR_STREAM_PREMATURE_CLOSE') {
      return;
    }

    if (res.headersSent) {
      return;
    }

    if (err instanceof AppError) {
      return res.status(err.statusCode).json({
        code: err.code,
        message: err.message,
      });
    }

    console.error('Unhandled error:', err);
    return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json({
      code: ERROR_CODE.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
    });
  });

  return app;
}

function createChatRoute(
  resolver: ActorResolver | CognitoActorResolver,
  chatHandler: ReturnType<typeof createCopilotEndpointSingleRouteExpress>,
) {
  return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    try {
      const { actorId, identityId, isNewIdentity } = resolver instanceof CognitoActorResolver
        ? await resolver.resolve(req)
        : { actorId: resolver.resolve(req), identityId: undefined, isNewIdentity: false };

      if (isNewIdentity && identityId) {
        res.setHeader('X-Identity-Id', identityId);
      }

      requestContext.run({ actorId }, () => {
        chatHandler(req, res, next);
      });
    } catch (err) {
      next(err);
    }
  };
}
