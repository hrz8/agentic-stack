import type { BedrockAgentCoreApp } from 'bedrock-agentcore/runtime';

import { PORT } from '../shared/config.js';

// AgentCore's production contract is port 8080 (matches the Dockerfile
// EXPOSE). Locally we need distinct ports per agent so they can run side by
// side with `npm run dev:*` — passed via `--port <n>` on the command line
// and surfaced through the `PORT` export from shared/config.ts (which
// parses CLI flags once at module load).
//
// `BedrockAgentCoreApp.run()` hardcodes 8080 with no config hook, so we
// reach into the internal Fastify instance and wrap its `listen()` to
// rewrite the port. Remove this workaround when upstream accepts a port
// parameter on `.run()`.

type ListenArgs = Parameters<FastifyLike['listen']>;
type FastifyLike = {
  listen: (opts: { port?: number; host?: string }, cb?: (...args: unknown[]) => void) => unknown;
};

const AGENTCORE_DEFAULT_PORT = 8080;

export function runApp(app: BedrockAgentCoreApp): void {
  const port = PORT ?? AGENTCORE_DEFAULT_PORT;
  if (port !== AGENTCORE_DEFAULT_PORT) {
    const fastify = (app as unknown as { _app: FastifyLike })._app;
    const originalListen = fastify.listen.bind(fastify);
    fastify.listen = (...args: ListenArgs) => {
      const [opts, cb] = args;
      return originalListen({ ...opts, port }, cb);
    };
    console.info(`[runtime] overriding AgentCore default port 8080 → ${port}`);
  }
  app.run();
}
