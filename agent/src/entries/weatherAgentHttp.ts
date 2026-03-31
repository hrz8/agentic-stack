import type { RunAgentInput } from '../shared/adapters/index.js';

import { BedrockAgentCoreApp } from 'bedrock-agentcore/runtime';

import { createWeatherAgent } from '../agents/weatherAgent.js';
import { ChatRequestSchema, CustomAdapter, RunAgentInputSchema, StrandsAguiAdapter } from '../shared/adapters/index.js';
import { AGENT_MODE } from '../shared/config.js';

function createCustomApp(): BedrockAgentCoreApp {
  console.info('🚀 starting agent as Custom Simple SSE');

  const adapter = new CustomAdapter({ createAgent: createWeatherAgent });

  return new BedrockAgentCoreApp({
    invocationHandler: {
      requestSchema: ChatRequestSchema,
      async* process(request, context) {
        const { threadId } = request;

        context.log.info(
          {
            threadId,
            sessionId: context.sessionId,
          },
          'Invoking weather agent (http)',
        );

        for await (const event of adapter.run(request)) {
          yield { data: JSON.stringify(event) };
        }
      },
    },
  });
}

function createAguiApp(): BedrockAgentCoreApp {
  console.info('🚀 starting agent as AGUI Protocol');

  const adapter = new StrandsAguiAdapter({
    agent: createWeatherAgent(),
    name: 'weather_agent',
    description: 'Weather forecast agent with location and forecast tools',
  });

  return new BedrockAgentCoreApp({
    invocationHandler: {
      requestSchema: RunAgentInputSchema,
      async* process(request, context) {
        const { threadId, runId } = request;

        context.log.info(
          {
            threadId,
            runId,
            sessionId: context.sessionId,
          },
          'Invoking weather agent (agui)',
        );

        for await (const event of adapter.run(request as RunAgentInput)) {
          yield { data: event };
        }
      },
    },
  });
}

const app = AGENT_MODE === 'agui'
  ? createAguiApp()
  : createCustomApp();

app.run();
