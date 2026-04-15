import type { RunAgentInput } from '../shared/adapters/index.js';

import { SimpleSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { setupTracer } from '@strands-agents/sdk/telemetry';
import { BedrockAgentCoreApp } from 'bedrock-agentcore/runtime';

import { createWeatherAgent } from '../agents/weatherAgent.js';
import { ChatRequestSchema, CustomAdapter, RunAgentInputSchema, StrandsAguiAdapter } from '../shared/adapters/index.js';
import { AGENT_MODE, AWS_REGION, HAS_OTLP_ENDPOINT, MEMORY_ID } from '../shared/config.js';
import { AgentCoreMemorySessionManager } from '../shared/memory/index.js';
import { JsonSpanExporter } from '../shared/telemetry.js';

// Enable OpenTelemetry tracing.
// - OTLP endpoint set: sends to external collector (ADOT, Langfuse, etc.)
// - No endpoint: uses JsonSpanExporter → single-line JSON to stdout → CloudWatch Logs
//
// Query traces in CloudWatch Logs Insights:
//   fields @timestamp, name, durationMs, status
//   | filter otel = 1
//   | filter traceId = "abc123..."
//   | sort @timestamp asc
const tracerProvider = setupTracer({
  exporters: HAS_OTLP_ENDPOINT ? { otlp: true } : {},
});
if (!HAS_OTLP_ENDPOINT) {
  tracerProvider.addSpanProcessor(new SimpleSpanProcessor(new JsonSpanExporter()));
}

function createCustomApp(): BedrockAgentCoreApp {
  console.info('🚀 starting agent as Custom Simple SSE');

  const adapter = new CustomAdapter({
    createAgent: createWeatherAgent,
    memoryId: MEMORY_ID,
    memoryRegion: AWS_REGION,
  });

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
    // TODO: replace actorId with authenticated user identity (e.g. Cognito identityId)
    // when auth is implemented. Using threadId as actorId isolates LTM per-thread
    // to prevent cross-user memory leakage.
    pluginFactory: MEMORY_ID
      ? threadId => [new AgentCoreMemorySessionManager(
        {
          memoryId: MEMORY_ID,
          actorId: threadId,
          sessionId: threadId,
        },
        {
          region: AWS_REGION,
        },
      )]
      : undefined,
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
