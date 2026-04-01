import type { RunAgentInput } from '@ag-ui/client';

import { randomUUID } from 'node:crypto';
import { HttpAgent } from '@ag-ui/client';
import { CopilotRuntime, InMemoryAgentRunner } from '@copilotkit/runtime/v2';
import { createCopilotEndpointSingleRouteExpress } from '@copilotkitnext/runtime/express';
import cors from 'cors';
import express from 'express';

import { AGUI_AGENT_URL } from '../../shared/config.js';
import { AppError, ERROR_CODE, HTTP_STATUS } from '../../shared/errors.js';

class AgentCoreHttpAgent extends HttpAgent {
  protected requestInit(input: RunAgentInput): RequestInit {
    const init = super.requestInit(input);
    const headers = new Headers(init.headers);
    // TODO: using threadId (AGUI) as runtimeSessionId (Agentcore) is current workaround now even is not enforce to do so
    //  later we will distinguish the userId and threadId where each user can have multiple threads
    headers.set('X-Amzn-Bedrock-AgentCore-Runtime-Session-Id', input.threadId || 'default');
    return { ...init, headers };
  }
}

const app = express();

app.use(express.json());
app.use(cors());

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
    weatherAgent: new AgentCoreHttpAgent({ url: AGUI_AGENT_URL }),
    // if deployed the agent in bedrock agentcore can use this url
    // `https://bedrock-agentcore.${region}.amazonaws.com/runtimes/${encodedArn}/invocations?qualifier=DEFAULT`,
  },
  runner: new InMemoryAgentRunner(),
});

app.post('/copilotkit', createCopilotEndpointSingleRouteExpress({
  runtime,
  basePath: '/copilotkit',
}));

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
