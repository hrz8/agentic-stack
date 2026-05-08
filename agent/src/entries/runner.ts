import type { BedrockAgentCoreApp } from 'bedrock-agentcore/runtime';

import { PORT } from '../shared/config/index.js';

interface FastifyLike {
  listen: (opts: { port?: number; host?: string }, cb?: (...args: unknown[]) => void) => unknown;
};

const AGENTCORE_DEFAULT_PORT = 8080;

export function runApp(app: BedrockAgentCoreApp): void {
  const port = PORT ?? AGENTCORE_DEFAULT_PORT;
  if (port !== AGENTCORE_DEFAULT_PORT) {
    const fastify = (app as unknown as { _app: FastifyLike })._app;
    const originalListen = fastify.listen.bind(fastify);
    fastify.listen = (...args: Parameters<FastifyLike['listen']>) => {
      const [opts, cb] = args;
      return originalListen({ ...opts, port }, cb);
    };
    console.info(`[runtime] overriding AgentCore default port 8080 → ${port}`);
  }
  app.run();
}
