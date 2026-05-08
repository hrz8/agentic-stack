import type { RunAgentInput } from '../shared/adapters/index.js';
import type { StrategyInfo } from '../shared/memory/index.js';

import { BasicTracerProvider, SimpleSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { setupTracer } from '@strands-agents/sdk/telemetry';
import { BedrockAgentCoreApp } from 'bedrock-agentcore/runtime';

import { createWeatherAgent } from '../agents/demo/weather.js';
import { ChatRequestSchema, CustomAdapter, RunAgentInputSchema, StrandsAguiAdapter } from '../shared/adapters/index.js';
import { AGENT_MODE, AWS_REGION, HAS_OTLP_ENDPOINT, MEMORY_ID } from '../shared/config/index.js';
import { AgentCoreMemorySessionManager, buildRetrievalConfig, discoverMemoryStrategies } from '../shared/memory/index.js';
import { JsonSpanExporter } from '../shared/telemetry.js';
import { runApp } from './runner.js';

// Enable OpenTelemetry tracing.
// - OTLP endpoint set: sends to external collector (ADOT, Langfuse, etc.)
// - No endpoint: uses JsonSpanExporter → single-line JSON to stdout → CloudWatch Logs
//
// Query traces in CloudWatch Logs Insights:
//   fields @timestamp, name, durationMs, status
//   | filter otel = 1
//   | filter traceId = "abc123..."
//   | sort @timestamp asc
if (HAS_OTLP_ENDPOINT) {
  setupTracer({ exporters: { otlp: true } });
} else {
  setupTracer({
    provider: new BasicTracerProvider({
      spanProcessors: [new SimpleSpanProcessor(new JsonSpanExporter())],
    }),
  });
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

function createAguiApp(memoryStrategies: StrategyInfo[]): BedrockAgentCoreApp {
  console.info('🚀 starting agent as AGUI Protocol');

  const adapter = new StrandsAguiAdapter({
    agent: createWeatherAgent(),
    name: 'weather_agent',
    description: 'Weather forecast agent with location and forecast tools',
    pluginFactory: MEMORY_ID
      ? (threadId, forwardedProps) => {
          // actorId from backend auth (via forwardedProps) or fallback to threadId
          const actorId = (forwardedProps?.actorId as string) || threadId;
          return [new AgentCoreMemorySessionManager(
            {
              memoryId: MEMORY_ID,
              actorId,
              sessionId: threadId,
              retrievalConfig: buildRetrievalConfig(memoryStrategies, actorId, threadId),
            },
            {
              region: AWS_REGION,
            },
          )];
        }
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

async function main(): Promise<void> {
  // Pre-fetch LTM strategies once at cold start. Namespace templates still contain
  // `{actorId}` / `{sessionId}` placeholders — substituted per request in the plugin
  // factory. Discovery failure is non-fatal: the agent continues with STM only.
  let memoryStrategies: StrategyInfo[] = [];
  if (MEMORY_ID) {
    try {
      memoryStrategies = await discoverMemoryStrategies(MEMORY_ID, AWS_REGION);
      console.info(`[Memory] Discovered ${memoryStrategies.length} LTM strategies`);
    } catch (err) {
      console.error('[Memory] Strategy discovery failed; LTM retrieval disabled:', err);
    }
  }

  const app = AGENT_MODE === 'agui'
    ? createAguiApp(memoryStrategies)
    : createCustomApp();

  runApp(app);
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
