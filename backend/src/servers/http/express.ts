import type { ActorResolver } from '../../shared/actorResolver/index.js';

import { randomUUID } from 'node:crypto';
import { CopilotRuntime } from '@copilotkit/runtime/v2';
import { createCopilotEndpointSingleRouteExpress } from '@copilotkitnext/runtime/express';
import cors from 'cors';
import express from 'express';

import { CognitoActorResolver, createResolver } from '../../shared/actorResolver/index.js';
import { AgentCoreHttpAgent } from '../../shared/agent.js';
import { WEATHER_AGENT_URL } from '../../shared/config.js';
import { requestContext } from '../../shared/context.js';
import { AppError, ERROR_CODE, HTTP_STATUS } from '../../shared/errors.js';
import { createRunner } from '../../shared/runners/index.js';

const app = express();

app.use(express.json());
app.use(cors({ exposedHeaders: ['X-Identity-Id'] }));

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
  agents: {
    weatherAgent: new AgentCoreHttpAgent({ url: WEATHER_AGENT_URL }),
    // if deployed the agent in bedrock agentcore can use this url
    // `https://bedrock-agentcore.${region}.amazonaws.com/runtimes/${encodedArn}/invocations?qualifier=DEFAULT`,
  },
  runner: createRunner(),
});

const chatHandler = createCopilotEndpointSingleRouteExpress({
  runtime,
  basePath: '/chat',
});

function createChatRoute(resolver: ActorResolver | CognitoActorResolver) {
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

app.post('/chat', createChatRoute(createResolver()));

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

  // Headers already sent (SSE stream in progress) — can't send error response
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

export default app;
